/**
 * Helpers da IA Geral para clonar / preencher modelos pessoais no chat.
 * Reutiliza lib/modelos-pessoais/* e storage de anexos.
 */

import { randomUUID } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { BUCKET_ANEXOS } from '@/lib/anexos/types'
import { CLIENTS_SELECT_SAFE } from '@/lib/clients-schema'
import { AVISO_PDF_FIDELIDADE, previewComValores as previewComValoresClient } from '@/lib/modelos-pessoais/client'
import { clonarModeloArquivo } from '@/lib/modelos-pessoais/clonar'
import {
  montarDadosModeloPessoal,
  normalizeModeloPessoal,
  uploadArquivoModelo,
} from '@/lib/modelos-pessoais/repositorio'
import type { ModeloPessoal, VariavelModeloPessoal } from '@/lib/modelos-pessoais/tipos'
import { montarMapaVariaveis } from '@/lib/modelos/substituir'

export type AnexoMemoria = {
  id?: string
  name: string
  mime?: string | null
  path: string
  kind?: string | null
}

export type CampoModeloCard = {
  chave: string
  rotulo: string
  origem?: string | null
  valorExemplo?: string | null
}

export type PreencherModeloPayload = {
  ui: 'preencher_modelo_pessoal'
  modelo_id: string
  modelo: {
    id: string
    nome: string
    autorNome?: string | null
    avisoPdf: boolean
    previewClone: string | null
    versao: number
  }
  variaveis: CampoModeloCard[]
  valores: Record<string, string>
  cliente_id: string | null
  cliente_nome: string | null
  aviso_pdf: boolean
  aviso: string | null
  prompt: string
}

export function promptCamposModelo(variaveis: VariavelModeloPessoal[]): string {
  const rotulos = variaveis
    .filter((v) => v.variavel !== false)
    .map((v) => (v.rotulo || v.chave || '').trim())
    .filter(Boolean)
  if (!rotulos.length) {
    return 'Para fazer para outro cliente, preciso dos dados variáveis do modelo.'
  }
  return `Para fazer para outro cliente preciso de: ${rotulos.join(', ')}.`
}

export function camposDeVariaveis(variaveis: VariavelModeloPessoal[]): CampoModeloCard[] {
  return (variaveis || [])
    .filter((v) => v.variavel !== false)
    .map((v) => ({
      chave: v.chave,
      rotulo: v.rotulo || v.chave,
      origem: v.origem || null,
      valorExemplo: v.valor_exemplo || null,
    }))
}

export function valoresDeClienteParaVariaveis(
  cliente: Record<string, unknown> | null | undefined,
  variaveis: VariavelModeloPessoal[],
  extras?: Record<string, string> | null,
): Record<string, string> {
  if (!cliente && !extras) {
    const vazio: Record<string, string> = {}
    for (const v of variaveis) vazio[v.chave] = ''
    return vazio
  }

  const birth =
    (cliente?.data_nascimento as string) || (cliente?.birth_date as string) || null
  const mapa = montarMapaVariaveis({
    cliente: cliente
      ? {
          name: String(cliente.name || ''),
          cpf: String(cliente.cpf || ''),
          rg: cliente.rg ? String(cliente.rg) : null,
          birth_date: birth,
          address: cliente.address ? String(cliente.address) : null,
          rua: cliente.rua ? String(cliente.rua) : null,
          numero: cliente.numero ? String(cliente.numero) : null,
          bairro: cliente.bairro ? String(cliente.bairro) : null,
          city: cliente.city ? String(cliente.city) : null,
          state: cliente.state ? String(cliente.state) : null,
          cep: cliente.cep ? String(cliente.cep) : null,
          phone: cliente.phone ? String(cliente.phone) : null,
          whatsapp: cliente.whatsapp ? String(cliente.whatsapp) : null,
          email: cliente.email ? String(cliente.email) : null,
          profession: cliente.profession ? String(cliente.profession) : null,
          sexo: cliente.sexo ? String(cliente.sexo) : null,
        }
      : null,
    extras: extras || null,
  })

  // Aliases comuns usados em modelos pessoais
  if (mapa.nome_cliente && !mapa.cliente_nome) mapa.cliente_nome = mapa.nome_cliente
  if (mapa.cpf_cliente && !mapa.cliente_cpf) mapa.cliente_cpf = mapa.cpf_cliente
  if (mapa.endereco_cliente && !mapa.cliente_endereco) {
    mapa.cliente_endereco = mapa.endereco_cliente
  }

  return montarDadosModeloPessoal({
    variaveis,
    extras: extras || {},
    mapaClienteAdvogado: mapa,
  })
}

export function montarPayloadPreencher(opts: {
  modelo: ModeloPessoal
  valores?: Record<string, string> | null
  clienteId?: string | null
  clienteNome?: string | null
}): PreencherModeloPayload {
  const vars = opts.modelo.variaveis || []
  const valores = { ...(opts.valores || {}) }
  for (const v of vars) {
    if (valores[v.chave] == null) valores[v.chave] = ''
  }
  return {
    ui: 'preencher_modelo_pessoal',
    modelo_id: opts.modelo.id,
    modelo: {
      id: opts.modelo.id,
      nome: opts.modelo.nome,
      autorNome: opts.modelo.autor_nome,
      avisoPdf: Boolean(opts.modelo.aviso_pdf),
      previewClone: opts.modelo.preview_clone,
      versao: opts.modelo.versao,
    },
    variaveis: camposDeVariaveis(vars),
    valores,
    cliente_id: opts.clienteId || null,
    cliente_nome: opts.clienteNome || null,
    aviso_pdf: Boolean(opts.modelo.aviso_pdf),
    aviso: opts.modelo.aviso_pdf ? AVISO_PDF_FIDELIDADE : null,
    prompt: promptCamposModelo(vars),
  }
}

export async function carregarClienteEscritorio(
  supabase: SupabaseClient,
  clienteId: string,
  memberLawyerIds: string[],
): Promise<Record<string, unknown> | null> {
  if (!clienteId) return null
  const { data } = await supabase
    .from('clients')
    .select(CLIENTS_SELECT_SAFE)
    .eq('id', clienteId)
    .in('lawyer_id', memberLawyerIds)
    .maybeSingle()
  return (data as Record<string, unknown>) || null
}

export async function buscarModeloPessoalPorNome(
  supabase: SupabaseClient,
  opts: { lawyerId: string; officeId?: string | null; nome: string },
): Promise<ModeloPessoal[]> {
  const { listarModelosPessoais } = await import('@/lib/modelos-pessoais/repositorio')
  const { data } = await listarModelosPessoais(supabase, {
    lawyerId: opts.lawyerId,
    officeId: opts.officeId,
    incluirEscritorio: true,
  })
  const q = opts.nome.trim().toLowerCase()
  if (!q) {
    return (data || []).filter((m) => m.status === 'aprovado')
  }
  return (data || []).filter((m) => {
    if (m.status !== 'aprovado') return false
    const blob = `${m.nome} ${m.titulo || ''} ${m.tipo || ''} ${m.categoria || ''}`.toLowerCase()
    return blob.includes(q) || q.split(/\s+/).every((p) => blob.includes(p))
  })
}

/** Clona anexo do chat (conversation-attachments) e salva em Meus modelos (privado + aprovado). */
export async function clonarAnexoComoModeloPessoal(opts: {
  supabase: SupabaseClient
  userId: string
  officeId: string | null
  anexo: AnexoMemoria
  nomeModelo?: string | null
  autorNome?: string | null
}): Promise<
  | { ok: true; modelo: ModeloPessoal; avisoPdf: boolean; aviso: string | null }
  | { ok: false; error: string; avisoPdf?: boolean; aviso?: string | null }
> {
  const path = String(opts.anexo.path || '').trim()
  const nomeArquivo = String(opts.anexo.name || 'modelo.docx')
  if (!path) return { ok: false, error: 'Anexo sem path — envie o arquivo novamente.' }

  const lower = nomeArquivo.toLowerCase()
  const mime = String(opts.anexo.mime || '')
  const isPdf = lower.endsWith('.pdf') || mime.includes('pdf') || opts.anexo.kind === 'pdf'
  const isDocx =
    lower.endsWith('.docx') ||
    mime.includes('wordprocessingml') ||
    opts.anexo.kind === 'docx'

  if (!isPdf && !isDocx) {
    return {
      ok: false,
      error: 'Só é possível clonar Word (.docx) ou PDF. Envie o modelo nesse formato.',
    }
  }

  const { data: blob, error: dlErr } = await opts.supabase.storage
    .from(BUCKET_ANEXOS)
    .download(path)
  if (dlErr || !blob) {
    return { ok: false, error: dlErr?.message || 'Não foi possível baixar o anexo.' }
  }

  const buffer = Buffer.from(await blob.arrayBuffer())
  const resultado = await clonarModeloArquivo({
    buffer,
    nomeArquivo,
    mime: opts.anexo.mime,
  })

  const modeloId = randomUUID()
  const basePath = `${opts.userId}/${modeloId}`
  const originalPath = `${basePath}/original${isPdf ? '.pdf' : '.docx'}`
  const templatePath = `${basePath}/v1-template.docx`
  const nomeModelo =
    String(opts.nomeModelo || '').trim() ||
    nomeArquivo.replace(/\.(docx|pdf)$/i, '') ||
    'Modelo pessoal'

  const upOrig = await uploadArquivoModelo(
    opts.supabase,
    originalPath,
    buffer,
    mime || (isPdf ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
  )
  if (upOrig.error) {
    return { ok: false, error: `Storage original: ${upOrig.error}` }
  }

  if (resultado.templateBuffer) {
    const upTpl = await uploadArquivoModelo(
      opts.supabase,
      templatePath,
      resultado.templateBuffer,
      resultado.mimeTemplate,
    )
    if (upTpl.error) {
      return { ok: false, error: `Storage template: ${upTpl.error}` }
    }
  }

  const row = {
    id: modeloId,
    lawyer_id: opts.userId,
    autor_id: opts.userId,
    office_id: opts.officeId,
    nome: nomeModelo,
    titulo: nomeModelo,
    tipo: 'peticao',
    conteudo: resultado.previewClone || '',
    compartilhado: false,
    visibilidade: 'privado' as const,
    arquivo_original_path: originalPath,
    arquivo_original_nome: nomeArquivo,
    arquivo_mime:
      mime ||
      (isPdf
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
    arquivo_template_path: resultado.templateBuffer ? templatePath : null,
    preview_original: resultado.previewOriginal,
    preview_clone: resultado.previewClone,
    variaveis: resultado.variaveis,
    versao: 1,
    status: 'aprovado',
    aviso_pdf: resultado.avisoPdf,
    origem_arquivo: resultado.origemArquivo || (isPdf ? 'pdf' : 'docx'),
    pdf_escaneado: Boolean(resultado.pdfEscaneado),
    // Chat: já avisamos no card; não bloqueia geração
    revisao_visual_confirmada: true,
  }

  const { data, error } = await opts.supabase
    .from('modelos_pessoais')
    .insert(row)
    .select('*')
    .single()

  if (error || !data) {
    return { ok: false, error: error?.message || 'Falha ao salvar modelo pessoal.' }
  }

  const modelo = normalizeModeloPessoal(
    data as Record<string, unknown>,
    opts.autorNome || null,
  )
  if (!modelo) {
    return { ok: false, error: 'Modelo salvo, mas falhou ao normalizar.' }
  }

  return {
    ok: true,
    modelo,
    avisoPdf: resultado.avisoPdf,
    aviso: resultado.avisoPdf ? AVISO_PDF_FIDELIDADE : null,
  }
}

export function escolherAnexoParaClonar(
  anexos: AnexoMemoria[] | undefined | null,
  anexoPath?: string | null,
  nomeArquivo?: string | null,
): AnexoMemoria | null {
  const lista = anexos || []
  if (anexoPath) {
    const hit = lista.find((a) => a.path === anexoPath)
    if (hit) return hit
    return {
      path: anexoPath,
      name: nomeArquivo || 'modelo.docx',
      mime: null,
      kind: null,
    }
  }
  if (nomeArquivo) {
    const byName = lista.find((a) => a.name === nomeArquivo)
    if (byName) return byName
  }
  const docx = lista.find(
    (a) =>
      a.kind === 'docx' ||
      (a.name || '').toLowerCase().endsWith('.docx') ||
      String(a.mime || '').includes('wordprocessingml'),
  )
  if (docx) return docx
  const pdf = lista.find(
    (a) =>
      a.kind === 'pdf' ||
      (a.name || '').toLowerCase().endsWith('.pdf') ||
      String(a.mime || '').includes('pdf'),
  )
  return pdf || lista[0] || null
}

export const previewComValores = previewComValoresClient

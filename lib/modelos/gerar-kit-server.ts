import 'server-only'

/**
 * Gera documentos preenchidos a partir dos modelos base e abre no editor.
 * Não consome cota de IA.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { montarLogoCabecalho } from '@/lib/documento-logo-server'
import { docxParaHtml } from '@/lib/editor/docx-io'
import {
  baixarBytesTemplate,
  obterModeloPorChaveFamilia,
  obterModeloPronto,
} from '@/lib/conteudo/modelos-prontos'
import { ehEscritorioCustodio, type ChaveModelo } from '@/lib/modelos/constantes'
import { preencherModeloBase } from '@/lib/modelos/preencher-server'
import {
  listarCamposFaltantes,
  montarDadosPreenchimento,
} from '@/lib/modelos/montar-dados'
import {
  calcularIdade,
  escolherProcuracao,
  type InputEscolhaProcuracao,
} from '@/lib/modelos/escolher-procuracao'
import type { DadosDocumentosEscritorio } from '@/lib/modelos/tipos-base'
import type { Database, Json } from '@/lib/supabase/database.types'
import { asRows } from '@/lib/supabase/as-db-patch'

type Client = SupabaseClient<Database>

export async function resolverFamiliaEscritorio(
  supabase: Client,
  officeId: string | null,
): Promise<'custodio' | 'generico' | null> {
  if (!officeId) return 'generico'
  const { data } = await supabase
    .from('offices')
    .select('id, nome, cnpj')
    .eq('id', officeId)
    .maybeSingle()
  const row = data as { nome?: string | null; cnpj?: string | null } | null
  if (row && ehEscritorioCustodio({ nome: row.nome, cnpj: row.cnpj })) {
    return 'custodio'
  }
  // Genérico só se aprovado (publicado)
  const { data: gen } = await supabase
    .from('conteudo_modelos_prontos')
    .select('id')
    .eq('familia', 'generico')
    .eq('publicado', true)
    .limit(1)
    .maybeSingle()
  if (gen) return 'generico'
  return null
}

async function carregarCliente(
  supabase: Client,
  clientId: string,
): Promise<Record<string, unknown> | null> {
  const { data, error } = await supabase
    .from('clients')
    .select('*')
    .eq('id', clientId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (data as Record<string, unknown> | null) ?? null
}

async function carregarOffice(
  supabase: Client,
  officeId: string | null,
): Promise<Record<string, unknown> | null> {
  if (!officeId) return null
  const { data, error } = await supabase
    .from('offices')
    .select('*')
    .eq('id', officeId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (data as Record<string, unknown> | null) ?? null
}

function parseDadosDocumentos(office: Record<string, unknown> | null): DadosDocumentosEscritorio {
  const raw = office?.dados_documentos
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as DadosDocumentosEscritorio
  }
  return {}
}

export async function criarDocumentoPreenchido(opts: {
  supabase: Client
  userId: string
  officeId: string | null
  modeloId: string
  clientId: string
  beneficio?: string
  objetoProcuracao?: string
  permitirVazios?: boolean
}): Promise<{
  documentId: string
  titulo: string
  faltando: string[]
}> {
  const modelo = await obterModeloPronto(opts.supabase, opts.modeloId)
  if (!modelo) throw new Error('Modelo não encontrado')

  if (modelo.modo_preenchimento === 'so_imprimir') {
    throw new Error(
      'Este modelo não tem campos marcados. Para preencher automaticamente, marque os campos {{…}}.',
    )
  }

  const cliente = await carregarCliente(opts.supabase, opts.clientId)
  if (!cliente) throw new Error('Cliente não encontrado')

  const office = await carregarOffice(opts.supabase, opts.officeId)
  const dadosDocs = parseDadosDocumentos(office)

  const dados = montarDadosPreenchimento({
    cliente,
    office,
    dadosDocumentos: dadosDocs,
    overrides: {
      beneficio: opts.beneficio,
      objetoProcuracao: opts.objetoProcuracao,
    },
  })

  const familia =
    modelo.familia === 'custodio' || modelo.familia === 'generico'
      ? modelo.familia
      : 'generico'
  const chave = modelo.chave_modelo || 'contrato-honorarios'
  const faltando = listarCamposFaltantes(dados, {
    chaveProcuracao: chave,
    familia,
  })

  const template = await baixarBytesTemplate(opts.supabase, modelo)
  if (!template) {
    throw new Error(
      'O arquivo deste modelo não foi encontrado. Envie o modelo novamente.',
    )
  }

  const logo = await montarLogoCabecalho({
    supabase: opts.supabase,
    userId: opts.userId,
    officeId: opts.officeId,
    body: { incluir_logo: familia === 'generico', logo_align: 'left' },
  })

  const { buffer } = await preencherModeloBase({
    templateBuffer: template,
    dados,
    logoDataUrl: logo.logo_data_url,
    logoAlign: logo.logo_align,
    injetarLogo: familia === 'generico',
  })

  const u8 = new Uint8Array(buffer)
  const ab = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer
  const { html } = await docxParaHtml(ab)

  const titulo = `${modelo.titulo} — ${String(cliente.name || cliente.nome || 'Cliente')}`

  const { data, error } = await opts.supabase
    .from('documents')
    .insert({
      lawyer_id: opts.userId,
      office_id: opts.officeId || null,
      client_id: opts.clientId,
      title: titulo,
      content: html,
      status: 'draft',
      agent_type:
        chave.startsWith('procuracao')
          ? 'procuracao'
          : chave === 'contrato-honorarios'
            ? 'contrato'
            : 'modelo_pronto',
      form_data: {
        _modelo_pronto_id: modelo.id,
        _familia: familia,
        _chave_modelo: chave,
        _preenchido_sem_ia: true,
      } satisfies Record<string, unknown> as Json,
    })
    .select('id')
    .single()

  if (error || !data?.id) {
    throw new Error(error?.message || 'Falha ao criar documento')
  }

  return {
    documentId: String(data.id),
    titulo,
    faltando: opts.permitirVazios ? faltando : faltando,
  }
}

export async function gerarKitCliente(opts: {
  supabase: Client
  userId: string
  officeId: string | null
  clientId: string
  beneficio?: string
  forcarProcuracao?: InputEscolhaProcuracao['forcar']
  permitirVazios?: boolean
  confirmarCamposFaltantes?: boolean
}): Promise<
  | {
      ok: true
      documentos: Array<{ documentId: string; titulo: string; chave: string; href: string }>
      faltando: string[]
      procuracao: { chave: string; motivo: string; assistido?: boolean }
      mensagem: string
    }
  | {
      ok: false
      codigo: 'validacao' | 'ambiguo' | 'sem_modelo' | 'campos' | 'erro'
      mensagem: string
      opcoes?: string[]
      faltando?: string[]
    }
> {
  const cliente = await carregarCliente(opts.supabase, opts.clientId)
  if (!cliente) {
    return { ok: false, codigo: 'validacao', mensagem: 'Cliente não encontrado.' }
  }

  const familia = await resolverFamiliaEscritorio(opts.supabase, opts.officeId)
  if (!familia) {
    return {
      ok: false,
      codigo: 'sem_modelo',
      mensagem:
        'Não há modelo genérico aprovado nem modelo próprio do escritório. Avise o administrador ou envie seu modelo na aba Modelos Prontos.',
    }
  }

  const idade = calcularIdade(
    String(cliente.data_nascimento || cliente.birth_date || '') || null,
  )
  const escolha = escolherProcuracao({
    idade,
    curatela: cliente.curatela === true,
    sabeAssinar:
      cliente.sabe_assinar === false
        ? false
        : cliente.sabe_assinar === true
          ? true
          : null,
    forcar: opts.forcarProcuracao,
  })

  if (!escolha.ok) {
    if ('ambiguo' in escolha && escolha.ambiguo) {
      return {
        ok: false,
        codigo: 'ambiguo',
        mensagem: escolha.mensagem,
        opcoes: escolha.opcoes,
      }
    }
    return { ok: false, codigo: 'validacao', mensagem: escolha.mensagem }
  }

  const office = await carregarOffice(opts.supabase, opts.officeId)
  const dados = montarDadosPreenchimento({
    cliente,
    office,
    dadosDocumentos: parseDadosDocumentos(office),
    overrides: { beneficio: opts.beneficio },
  })
  const faltando = listarCamposFaltantes(dados, {
    chaveProcuracao: escolha.chave,
    familia,
  })

  if (faltando.length && !opts.permitirVazios && !opts.confirmarCamposFaltantes) {
    return {
      ok: false,
      codigo: 'campos',
      mensagem: `Faltam ${faltando.join(', ')}. Quer preencher agora ou gerar com espaço em branco?`,
      faltando,
    }
  }

  const chaves: ChaveModelo[] = ['contrato-honorarios', escolha.chave]
  const documentos: Array<{
    documentId: string
    titulo: string
    chave: string
    href: string
  }> = []

  for (const chave of chaves) {
    const modelo = await obterModeloPorChaveFamilia(opts.supabase, chave, familia)
    if (!modelo) {
      return {
        ok: false,
        codigo: 'sem_modelo',
        mensagem: `Modelo ${chave} (${familia}) não encontrado ou não publicado.`,
      }
    }
    const doc = await criarDocumentoPreenchido({
      supabase: opts.supabase,
      userId: opts.userId,
      officeId: opts.officeId,
      modeloId: modelo.id,
      clientId: opts.clientId,
      beneficio: opts.beneficio,
      permitirVazios: true,
    })
    documentos.push({
      documentId: doc.documentId,
      titulo: doc.titulo,
      chave,
      href: `/editor?id=${encodeURIComponent(doc.documentId)}`,
    })
  }

  const nome = String(cliente.name || 'cliente')
  return {
    ok: true,
    documentos,
    faltando,
    procuracao: {
      chave: escolha.chave,
      motivo: escolha.motivo,
      assistido: escolha.assistido,
    },
    mensagem: `Kit gerado para ${nome}: contrato + ${escolha.chave.replace(/-/g, ' ')} (${escolha.motivo}).${
      faltando.length
        ? ` Campos em branco: ${faltando.length}.`
        : ''
    }`,
  }
}

/** Lista modelos do escritório (próprios) — soft. */
export async function listarModelosProprios(
  supabase: Client,
  officeId: string,
) {
  const { data, error } = await supabase
    .from('conteudo_modelos_prontos')
    .select('*')
    .eq('familia', 'proprio')
    .eq('office_id', officeId)
    .order('ordem', { ascending: true })
  if (error) throw new Error(error.message)
  return asRows<Record<string, unknown>[]>(data)
}

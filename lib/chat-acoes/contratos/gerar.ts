import 'server-only'

/**
 * Gera contrato de honorários pelo mesmo fluxo de /contratos (modelo + save).
 */

import { agentTypeContratoHonorarios } from '@/lib/contrato-honorarios'
import {
  gerarContratoPorModelo,
  variaveisParaModeloPessoal,
  type DadosGeracaoContrato,
} from '@/lib/contratos/gerar-modelo'
import {
  honorariosParaMeta,
  type HonorariosFormState,
} from '@/lib/contratos/honorarios-form'
import { rowParaOabTabela } from '@/lib/contratos/oab-tabelas'
import { syncFinanceiroHonorariosContrato } from '@/lib/contratos/sync-financeiro-honorarios'
import { validarTipoAcaoContrato } from '@/lib/contratos/tipos-acao'
import {
  escolherOabParaPeticao,
  type LawyerOab,
} from '@/lib/lawyer-oabs'
import { checarEConsumirCota } from '@/lib/planos/cota'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'
import type { Json } from '@/lib/supabase/database.types'
import {
  honorariosDeInputChat,
  slotsFaltandoHonorarios,
  ufOabValida,
  type InputHonorariosChat,
} from '@/lib/chat-acoes/contratos/honorarios-input'

export type InputGerarContratoChat = InputHonorariosChat & {
  cliente_id?: string | null
  cliente_nome?: string | null
  cliente_cpf?: string | null
  estado_civil?: string | null
  profissao?: string | null
  endereco?: string | null
  cidade?: string | null
  uf?: string | null
  cep?: string | null
  tipo_acao?: string | null
  /** Gera também procuração independente (só sinaliza; contrato é o foco). */
  procuracao_independente?: boolean | null
  /** Personalização com IA (consome cota contrato_ia). */
  personalizar_ia?: boolean | null
  instrucoes_ia?: string | null
}

export type ResultadoGerarContrato =
  | {
      ok: true
      documentId: string
      titulo: string
      revisaoStatus: string
      mensagem: string
      href: string
      consumiuCota: boolean
    }
  | {
      ok: false
      codigo: 'validacao' | 'cota' | 'erro' | 'nao_encontrado'
      mensagem: string
      faltando?: string[]
    }

function enderecoEscritorio(office: Record<string, unknown> | null): string {
  if (!office) return ''
  const partes = [
    [office.logradouro, office.numero].filter(Boolean).join(', '),
    office.complemento,
    office.bairro,
    [office.cidade, office.uf].filter(Boolean).join('/'),
    office.cep ? `CEP ${office.cep}` : '',
  ].filter((p) => String(p || '').trim())
  return partes.join(' — ')
}

async function carregarCliente(
  supabase: ChatAcoesSupabase,
  id: string,
): Promise<Record<string, unknown> | null> {
  const { data, error } = await supabase
    .from('clients')
    .select(
      'id, name, cpf, phone, email, profession, address, rua, numero, bairro, city, state, cep',
    )
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (data as Record<string, unknown> | null) ?? null
}

async function carregarLawyer(
  supabase: ChatAcoesSupabase,
  userId: string,
): Promise<Record<string, unknown> | null> {
  const { data, error } = await supabase
    .from('lawyers')
    .select(
      'id, name, cpf, oab_number, oab_uf, office_id, office_name, cidade, estado, city, cep, endereco',
    )
    .eq('id', userId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (data as Record<string, unknown> | null) ?? null
}

async function carregarOffice(
  supabase: ChatAcoesSupabase,
  officeId: string | null,
): Promise<Record<string, unknown> | null> {
  if (!officeId) return null
  const { data, error } = await supabase
    .from('offices')
    .select(
      'id, nome, cep, logradouro, numero, complemento, bairro, cidade, uf',
    )
    .eq('id', officeId)
    .maybeSingle()
  if (error) return null
  return (data as Record<string, unknown> | null) ?? null
}

async function carregarOabs(
  supabase: ChatAcoesSupabase,
  userId: string,
): Promise<LawyerOab[]> {
  const { data, error } = await supabase
    .from('lawyer_oabs')
    .select('id, lawyer_id, numero, uf, tipo, is_principal, created_at')
    .eq('lawyer_id', userId)
  if (error || !data) return []
  const out: LawyerOab[] = []
  for (const row of data) {
    const r = row as Record<string, unknown>
    const id = String(r.id || '')
    const numero = String(r.numero || '').trim()
    if (!id || !numero) continue
    const tipoRaw = String(r.tipo || 'principal')
    out.push({
      id,
      lawyer_id: String(r.lawyer_id || userId),
      numero,
      uf: String(r.uf || '').toUpperCase(),
      tipo: tipoRaw === 'suplementar' ? 'suplementar' : 'principal',
      is_principal: Boolean(r.is_principal) || tipoRaw === 'principal',
      created_at: r.created_at != null ? String(r.created_at) : undefined,
    })
  }
  return out
}

async function carregarTabelaOab(
  supabase: ChatAcoesSupabase,
  uf: string,
): Promise<{ ano: number | null; nome: string | null } | null> {
  const { data, error } = await supabase
    .from('oab_tabelas')
    .select('*')
    .eq('uf', uf.toUpperCase())
    .maybeSingle()
  if (error || !data) return null
  const t = rowParaOabTabela(data as Record<string, unknown>)
  return { ano: t.ano, nome: t.nome }
}

function juntarEnderecoCliente(c: Record<string, unknown>): string {
  const partes = [c.rua, c.numero, c.bairro].filter((p) => String(p || '').trim())
  if (partes.length) return partes.join(', ')
  return String(c.address || '').trim()
}

export function slotsFaltandoContrato(
  input: InputGerarContratoChat,
  honorarios: HonorariosFormState,
  clienteNome: string,
): string[] {
  const faltam: string[] = []
  if (!clienteNome.trim()) faltam.push('cliente (id ou nome)')
  if (!(input.estado_civil || '').trim()) {
    faltam.push('estado civil do cliente')
  }
  const erroTipo = validarTipoAcaoContrato(String(input.tipo_acao || ''))
  if (erroTipo) faltam.push(erroTipo)
  if (!ufOabValida(honorarios.oabUfTabela)) {
    faltam.push('UF da tabela OAB (oab_uf)')
  }
  if (!(input.tipo_honorario || '').trim()) {
    faltam.push('tipo de honorário (êxito/fixo/misto)')
  }
  faltam.push(...slotsFaltandoHonorarios(honorarios))
  return faltam
}

export async function gerarContratoChat(
  supabase: ChatAcoesSupabase,
  opts: {
    userId: string
    officeId: string | null
    input: InputGerarContratoChat
  },
): Promise<ResultadoGerarContrato> {
  const input = opts.input
  let cliente: Record<string, unknown> | null = null
  const clienteId = String(input.cliente_id || '').trim()

  if (clienteId) {
    cliente = await carregarCliente(supabase, clienteId)
    if (!cliente) {
      return {
        ok: false,
        codigo: 'nao_encontrado',
        mensagem: 'Cliente não encontrado com este id.',
      }
    }
  }

  const clienteNome =
    String(cliente?.name || input.cliente_nome || '').trim()
  const clienteCpf =
    String(cliente?.cpf || input.cliente_cpf || '').trim()
  // estado_civil não é coluna tipada em clients — só vem do slot do chat.
  const estadoCivil = String(input.estado_civil || '').trim()
  const profissao =
    String(input.profissao || cliente?.profession || '').trim()
  const cidade = String(input.cidade || cliente?.city || '').trim()
  const uf = String(input.uf || cliente?.state || '')
    .toUpperCase()
    .trim()
  const cep = String(input.cep || cliente?.cep || '').trim()
  const endereco =
    String(input.endereco || '').trim() ||
    (cliente ? juntarEnderecoCliente(cliente) : '')

  const oabUf =
    String(input.oab_uf || uf || '')
      .toUpperCase()
      .trim()

  const honorarios = honorariosDeInputChat(input, oabUf)

  // Completa estado civil no input efetivo para validação
  const inputEfetivo: InputGerarContratoChat = {
    ...input,
    estado_civil: estadoCivil,
    tipo_acao: String(input.tipo_acao || '').trim(),
    oab_uf: oabUf,
  }

  const faltando = slotsFaltandoContrato(
    inputEfetivo,
    honorarios,
    clienteNome,
  )
  if (faltando.length) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem: `Faltam dados para o contrato: ${faltando.slice(0, 4).join('; ')}${faltando.length > 4 ? '…' : ''}. Pergunte só o que faltar.`,
      faltando,
    }
  }

  const lawyer = await carregarLawyer(supabase, opts.userId)
  if (!lawyer) {
    return {
      ok: false,
      codigo: 'erro',
      mensagem: 'Perfil do advogado indisponível.',
    }
  }

  const officeId =
    opts.officeId ||
    (lawyer.office_id != null ? String(lawyer.office_id) : null)
  const office = await carregarOffice(supabase, officeId)
  const oabs = await carregarOabs(supabase, opts.userId)
  const oabEscolhida = escolherOabParaPeticao(oabs, uf, {
    oab_number: lawyer.oab_number != null ? String(lawyer.oab_number) : null,
    oab_uf: lawyer.oab_uf != null ? String(lawyer.oab_uf) : null,
  })

  if (!oabEscolhida?.numero) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem:
        'Cadastre sua OAB no perfil antes de gerar o contrato (número e UF).',
      faltando: ['OAB do advogado'],
    }
  }

  const tabela = await carregarTabelaOab(supabase, honorarios.oabUfTabela)

  const dados: DadosGeracaoContrato = {
    nomeCliente: clienteNome,
    cpfCliente: clienteCpf || undefined,
    estadoCivil,
    profissao: profissao || undefined,
    enderecoCliente: endereco || undefined,
    cidadeCliente: cidade || undefined,
    ufCliente: uf || undefined,
    cepCliente: cep || undefined,
    nomeAdvogado: String(lawyer.name || 'Advogado(a)'),
    cpfAdvogado: lawyer.cpf != null ? String(lawyer.cpf) : undefined,
    oabNumero: oabEscolhida.numero,
    oabUf: oabEscolhida.uf,
    nomeEscritorio: String(
      office?.nome || lawyer.office_name || lawyer.name || 'Escritório',
    ),
    enderecoEscritorio: enderecoEscritorio(office),
    cidadeEscritorio:
      office?.cidade != null
        ? String(office.cidade)
        : cidade || undefined,
    ufEscritorio:
      office?.uf != null ? String(office.uf) : uf || oabEscolhida.uf,
    tipoAcao: String(input.tipo_acao || '').trim(),
    descricaoServicos: honorarios.descricaoServico || undefined,
    tipoHonorario: honorarios.tipoHonorario,
    honorarios,
    oabTabelaAno: tabela?.ano ?? null,
    oabTabelaNome: tabela?.nome ?? null,
  }

  // Cota alinhada à definição da ação (confirmação já mostra contrato_ia).
  const cota = await checarEConsumirCota({
    userId: opts.userId,
    officeId,
    tipo: 'contrato_ia',
    origem: 'chat',
  })
  if (!cota.ok) {
    return {
      ok: false,
      codigo: 'cota',
      mensagem:
        cota.message ||
        'Cota de contratos IA esgotada. Compre um pacote em Assinatura ou aguarde a renovação.',
    }
  }
  const consumiuCota = true

  let texto = gerarContratoPorModelo(dados)

  // Modelo pessoal: preenche preview_clone se existir.
  if (honorarios.usarModeloPessoal && honorarios.modeloPessoalId) {
    const { data: modelo } = await supabase
      .from('modelos_pessoais')
      .select('preview_clone, nome')
      .eq('id', honorarios.modeloPessoalId)
      .maybeSingle()
    const preview = String(modelo?.preview_clone || '').trim()
    if (preview) {
      const vars = variaveisParaModeloPessoal(dados)
      let preenchido = preview
      for (const [k, v] of Object.entries(vars)) {
        preenchido = preenchido.replace(
          new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, 'gi'),
          v || '',
        )
      }
      texto = preenchido
    }
  }

  const querIa =
    Boolean(input.personalizar_ia) ||
    Boolean(String(input.instrucoes_ia || '').trim())
  // Personalização Anthropic completa vive em /api/personalizar-documento.
  // Aqui gravamos o modelo + instruções no form_data para revisão no editor.

  const agentType = agentTypeContratoHonorarios(honorarios.tipoHonorario)
  const titulo = `Contrato de Honorários — ${clienteNome}`
  const formData = {
    clienteId: clienteId || null,
    clienteNome,
    clienteCPF: clienteCpf,
    estadoCivil,
    profissao,
    endereco,
    cidade,
    estado: uf,
    cep,
    tipoAcao: String(input.tipo_acao || '').trim(),
    honorarios: honorariosParaMeta(honorarios),
    origem: 'chat',
    geracao_modo: querIa ? 'ia_solicitada_modelo' : 'modelo',
    procuracao_independente: Boolean(input.procuracao_independente),
    oab_tabela: tabela
      ? { uf: honorarios.oabUfTabela, ano: tabela.ano, nome: tabela.nome }
      : null,
    instrucoes_ia: String(input.instrucoes_ia || '').trim() || null,
  }

  const { data: doc, error: errDoc } = await supabase
    .from('documents')
    .insert({
      lawyer_id: opts.userId,
      office_id: officeId,
      client_id: clienteId || null,
      client_name: clienteNome,
      agent_type: agentType,
      title: titulo,
      content: texto,
      form_data: formData as unknown as Json,
      status: 'generated',
      revisao_status: 'em_revisao',
      geracao_modo: querIa ? 'ia_personalizada' : 'modelo',
    })
    .select('id, revisao_status')
    .maybeSingle()

  if (errDoc || !doc?.id) {
    return {
      ok: false,
      codigo: 'erro',
      mensagem: `Contrato gerado na memória, mas falhou ao salvar: ${errDoc?.message || 'sem id'}`,
    }
  }

  await syncFinanceiroHonorariosContrato({
    supabase,
    officeId,
    clientId: clienteId || null,
    lawyerId: opts.userId,
    documentId: doc.id,
    honorarios,
    clienteNome,
  })

  const revisao = String(doc.revisao_status || 'em_revisao')
  const href = `/editor?id=${encodeURIComponent(doc.id)}`
  const extras: string[] = []
  if (input.procuracao_independente) {
    extras.push(
      'Procuração independente: abra /contratos na aba Procuração para gerar em arquivo separado.',
    )
  }
  if (querIa && String(input.instrucoes_ia || '').trim()) {
    extras.push(
      'Instruções de personalização foram registradas; o texto base do modelo está em revisão no editor (refine lá se precisar).',
    )
  }

  try {
    const { trackServerEvent } = await import('@/lib/analytics/server')
    trackServerEvent(opts.userId, 'contrato_gerado', {
      origem: 'chat',
      modo: querIa ? 'ia_personalizada' : 'modelo',
    })
  } catch {
    /* analytics opcional */
  }

  return {
    ok: true,
    documentId: doc.id,
    titulo,
    revisaoStatus: revisao,
    href,
    consumiuCota,
    mensagem: [
      `Contrato gerado ✓ (${revisao.replace(/_/g, ' ')})`,
      extras.join(' '),
    ]
      .filter(Boolean)
      .join(' — '),
  }
}

export async function excluirDocumentoContrato(
  supabase: ChatAcoesSupabase,
  documentId: string,
): Promise<{ ok: true } | { ok: false; mensagem: string }> {
  const { error } = await supabase.from('documents').delete().eq('id', documentId)
  if (error) return { ok: false, mensagem: error.message }
  return { ok: true }
}

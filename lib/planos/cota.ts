/**
 * Função única de servidor: checa e consome cota ANTES de qualquer chamada à IA
 * (ou geração de petição por modelo pessoal).
 *
 * Escopo por plano (lib/planos/limites.ts → escopoCota):
 * - office (Médio/Enterprise): cota compartilhada pela assinatura (office_id raiz)
 * - user (demais): cota individual
 *
 * ## O QUE CONTA (regra única — F1-05)
 * | Ação                                              | Consome        |
 * |---------------------------------------------------|----------------|
 * | Gerar petição (app ou chat)                       | 1 petição      |
 * | Clonar petição em modelo                          | 1 petição      |
 * | Editar documento à mão                            | nada           |
 * | Chat editando documento                           | 1 mensagem     |
 * | Criar modelo à mão                                | nada           |
 * | Criar modelo pelo chat                            | msgs da conversa |
 * | Revisão automática / refação por erro             | nada           |
 * | Resposta da FAQ                                   | 1 mensagem     |
 * | Anexo                                             | limite anexos + armazenamento |
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { tryCreateAdminClient, normalizeAdminSupabaseError } from '@/lib/supabase/admin'
import {
  LIMITES_POR_PLANO,
  TIPO_COTA_COLUNA,
  TIPO_COTA_LABEL,
  docsLimitDoPlano,
  espacoBytesDoPlano,
  limitesAnexoPorTipo,
  limitesDoPlano,
  memoriaItensDoPlano,
  normalizarPlano,
  ehAcessoBloqueadoPorTrial,
  obterPlanoEfetivoDoUsuario,
  periodoAtualYm,
  type EscopoCota,
  type PlanoEfetivo,
  type TipoCota,
} from '@/lib/planos/limites'
import {
  emailConfirmado,
  ehEmailDescartavel,
  registrarOuChecarTrialIp,
} from '@/lib/planos/anti-abuso'
import { obterPerfilAdvogado } from '@/lib/perfil/obterPerfilAdvogado'
import { resolverPacote, type PacoteTipo } from '@/lib/planos/pacotes'

export type { TipoCota }

/** Origem do consumo para histórico (app UI vs chat). */
export type OrigemConsumo = 'app' | 'chat'

export type BarraRecurso = {
  usado: number
  limite: number | null
  pacoteExtra: number
  pct: number
  aviso80: boolean
  aviso100: boolean
  /** Texto curto do que acontece ao atingir o limite. */
  aoAtingir: string
}

export type CotaEventoHistorico = {
  id: string
  tipo: string
  quantidade: number
  origem: OrigemConsumo | null
  referencia: string | null
  created_at: string
  periodo: string
}

export type CotaCodigoErro =
  | 'cota_esgotada'
  | 'trial_expirado'
  | 'email_nao_confirmado'
  | 'email_descartavel'
  | 'trial_ip_limite'
  | 'usuario_suspenso'
  | 'config_ausente'
  | 'cota_indisponivel'

export type CotaConsumoResumo = {
  peticoes: { usado: number; limite: number; pacoteExtra: number }
  mensagens: { usado: number; limite: number; pacoteExtra: number }
  anexos: { usado: number; limite: number; pacoteExtra: number }
  contratos_ia: { usado: number; limite: number; pacoteExtra: number }
  /** Barras extras (Meu plano / sidebar) — leem limites de limites.ts + uso real. */
  pdfs: BarraRecurso
  imagens: BarraRecurso
  leitura: BarraRecurso
  armazenamento: BarraRecurso
  memoriaIa: BarraRecurso
  plan: string
  planNome: string
  escopoCota: EscopoCota
  officeIdCota: string | null
  trialExpiresAt: string | null
  trialDiasRestantes: number | null
  trialExpirado: boolean
  pctPeticoes: number
  pctMensagens: number
  aviso80: TipoCota[]
  aviso100: TipoCota[]
  /** Recursos não-TipoCota em 80%/100% (pdfs, espaço…). */
  avisoRecursos80: string[]
  avisoRecursos100: string[]
}

export type CotaOk = {
  ok: true
  tipo: TipoCota
  usado: number
  limite: number
  restante: number
  consumo: CotaConsumoResumo
}

export type CotaErro = {
  ok: false
  codigo: CotaCodigoErro
  tipo: TipoCota
  message: string
  usado?: number
  limite?: number
  consumo?: CotaConsumoResumo
}

export type CotaResultado = CotaOk | CotaErro

function adminClient(): SupabaseClient | null {
  return tryCreateAdminClient()
}

function diasRestantes(iso: string | null): number | null {
  if (!iso) return null
  const diff = new Date(iso).getTime() - Date.now()
  return Math.max(0, Math.ceil(diff / (24 * 60 * 60 * 1000)))
}

function pct(usado: number, limite: number): number {
  if (limite <= 0) return 100
  return Math.min(100, Math.round((usado / limite) * 100))
}

type LawyerRow = {
  id: string
  plan: string | null
  status: string | null
  email: string | null
  office_id: string | null
  trial_expires_at: string | null
  docs_trial_used: number | null
  docs_used: number | null
  docs_used_total?: number | null
  docs_limit: number | null
  is_super_admin?: boolean | null
}

type UsoRow = {
  peticoes: number
  mensagens: number
  anexos: number
  contratos_ia: number
}

type ContextoCota = {
  plan: string
  planId: ReturnType<typeof normalizarPlano>
  escopo: EscopoCota
  officeIdCota: string | null
  officeIdAtual: string | null
  /** Trial do titular do plano efetivo (dono do escritório ou o próprio). */
  trialExpiresAt: string | null
  trialExpirado: boolean
  origemPlano: PlanoEfetivo['origem']
  isSuperAdmin: boolean
}

function lawyerRowDoPerfil(lawyer: {
  id: string
  plan?: string | null
  status?: string | null
  email?: string | null
  office_id?: string | null
  trial_expires_at?: string | null
  docs_trial_used?: number | null
  docs_used?: number | null
  docs_used_total?: number | null
  docs_limit?: number | null
  is_super_admin?: boolean | null
}): LawyerRow {
  const total = lawyer.docs_used_total ?? lawyer.docs_used ?? null
  return {
    id: lawyer.id,
    plan: lawyer.plan ?? null,
    status: lawyer.status ?? null,
    email: lawyer.email ?? null,
    office_id: lawyer.office_id ?? null,
    trial_expires_at: lawyer.trial_expires_at ?? null,
    docs_trial_used: lawyer.docs_trial_used ?? null,
    docs_used: total,
    docs_used_total: total,
    docs_limit: lawyer.docs_limit ?? null,
    is_super_admin: lawyer.is_super_admin ?? null,
  }
}

/** Carrega (e se preciso cria) o perfil via obterPerfilAdvogado. */
async function carregarLawyer(
  supabase: SupabaseClient,
  userId: string,
  officeIdPreferido?: string | null,
): Promise<LawyerRow | null> {
  try {
    const perfil = await obterPerfilAdvogado(userId, {
      supabase,
      officeIdPreferido,
    })
    return lawyerRowDoPerfil({
      ...perfil.lawyer,
      office_id: perfil.officeId ?? perfil.lawyer.office_id,
    })
  } catch (e) {
    const err = e as Error & { codigo?: string; code?: string }
    console.error(
      '[cota] perfil:',
      err.codigo || err.code || err.message,
    )
    return null
  }
}

/** Como carregarLawyer, mas propaga erro (para /api/consumo). */
async function carregarLawyerOuErro(
  supabase: SupabaseClient,
  userId: string,
  officeIdPreferido?: string | null,
): Promise<LawyerRow> {
  try {
    const perfil = await obterPerfilAdvogado(userId, {
      supabase,
      officeIdPreferido,
    })
    return lawyerRowDoPerfil({
      ...perfil.lawyer,
      office_id: perfil.officeId ?? perfil.lawyer.office_id,
    })
  } catch (e) {
    const err = e as Error & { codigo?: string; code?: string }
    console.error(
      '[cota] perfil (throw):',
      err.codigo || err.code || err.message,
    )
    throw Object.assign(
      new Error(
        err.message || 'Não foi possível carregar o consumo agora.',
      ),
      {
        code: err.code || 'perfil_indisponivel',
        codigo: err.codigo || 'consumo_indisponivel',
      },
    )
  }
}

/** Resolve office_id da assinatura (matriz): filial → parent_office_id. */
export async function resolverOfficeAssinatura(
  supabase: SupabaseClient,
  officeId: string | null | undefined,
): Promise<string | null> {
  if (!officeId) return null
  const { data } = await supabase
    .from('offices')
    .select('id, parent_office_id')
    .eq('id', officeId)
    .maybeSingle()
  if (!data) return officeId
  return (data.parent_office_id as string) || (data.id as string)
}

/**
 * Plano efetivo + escopo via regra única `obterPlanoEfetivoDoUsuario`
 * (super admin → assinatura → plan pago → trial). Membro herda o do escritório.
 */
async function resolverContextoCota(
  supabase: SupabaseClient,
  lawyer: LawyerRow,
  officeIdOpt?: string | null,
): Promise<ContextoCota> {
  const officeIdAtual = officeIdOpt ?? lawyer.office_id
  const efetivo = await obterPlanoEfetivoDoUsuario({
    userId: lawyer.id,
    officeId: officeIdAtual,
    isSuperAdmin: Boolean(lawyer.is_super_admin),
    plan: lawyer.plan,
    trialExpiresAt: lawyer.trial_expires_at,
    adminClient: supabase,
  })

  let escopo: EscopoCota = LIMITES_POR_PLANO[efetivo.planId].escopoCota
  if (escopo === 'office' && !efetivo.officeIdRaiz) {
    escopo = 'user'
  }

  return {
    plan: efetivo.planId,
    planId: efetivo.planId,
    escopo,
    officeIdCota:
      escopo === 'office' ? efetivo.officeIdRaiz : officeIdAtual,
    officeIdAtual,
    trialExpiresAt: efetivo.trialExpiresAt,
    trialExpirado: efetivo.trialExpirado,
    origemPlano: efetivo.origem,
    isSuperAdmin: efetivo.isSuperAdmin,
  }
}

function logCotaUsoErro(
  etapa: string,
  error: { message?: string; code?: string; details?: string; hint?: string } | null,
  meta?: Record<string, unknown>,
) {
  if (!error) return
  console.error('[cota] cota_uso erro:', {
    etapa,
    message: error.message,
    code: error.code,
    details: error.details,
    hint: error.hint,
    ...meta,
  })
}

async function garantirUsoMensal(
  supabase: SupabaseClient,
  ctx: ContextoCota,
  periodo: string,
  userId: string,
  throwOnError = false,
): Promise<UsoRow> {
  const zero: UsoRow = {
    peticoes: 0,
    mensagens: 0,
    anexos: 0,
    contratos_ia: 0,
  }

  const colunasUso = 'peticoes, mensagens, anexos, contratos_ia' as const

  if (ctx.escopo === 'office') {
    if (!ctx.officeIdCota) return zero

    const { data: existing, error: selErr } = await supabase
      .from('cota_uso')
      .select(colunasUso)
      .eq('periodo', periodo)
      .eq('escopo', 'office')
      .eq('office_id', ctx.officeIdCota)
      .maybeSingle()

    if (selErr) {
      logCotaUsoErro('select office', selErr, {
        periodo,
        officeIdCota: ctx.officeIdCota,
      })
      // Continua tentando criar a linha zerada; só propaga se for erro estrutural após insert
    }

    if (existing) {
      return {
        peticoes: Number(existing.peticoes) || 0,
        mensagens: Number(existing.mensagens) || 0,
        anexos: Number(existing.anexos) || 0,
        contratos_ia: Number(existing.contratos_ia) || 0,
      }
    }

    const { data: inserted, error } = await supabase
      .from('cota_uso')
      .insert({
        user_id: null,
        office_id: ctx.officeIdCota,
        periodo,
        escopo: 'office',
        peticoes: 0,
        mensagens: 0,
        anexos: 0,
        contratos_ia: 0,
      })
      .select(colunasUso)
      .maybeSingle()

    if (error) {
      logCotaUsoErro('insert office', error, {
        periodo,
        officeIdCota: ctx.officeIdCota,
      })
      const { data: again, error: againErr } = await supabase
        .from('cota_uso')
        .select(colunasUso)
        .eq('periodo', periodo)
        .eq('escopo', 'office')
        .eq('office_id', ctx.officeIdCota)
        .maybeSingle()
      if (againErr) {
        logCotaUsoErro('reselect office', againErr, {
          periodo,
          officeIdCota: ctx.officeIdCota,
        })
      }
      if (again) {
        return {
          peticoes: Number(again.peticoes) || 0,
          mensagens: Number(again.mensagens) || 0,
          anexos: Number(again.anexos) || 0,
          contratos_ia: Number(again.contratos_ia) || 0,
        }
      }
      // Sem linha e insert falhou: devolve zero (não 503) — consumo do mês ainda não gravado
      console.error('[cota] cota_uso office ausente; usando zero', {
        periodo,
        officeIdCota: ctx.officeIdCota,
        error: error.message,
        code: error.code,
      })
      return zero
    }

    return {
      peticoes: Number(inserted?.peticoes) || 0,
      mensagens: Number(inserted?.mensagens) || 0,
      anexos: Number(inserted?.anexos) || 0,
      contratos_ia: Number(inserted?.contratos_ia) || 0,
    }
  }

  const { data: existing, error: selUserErr } = await supabase
    .from('cota_uso')
    .select(colunasUso)
    .eq('periodo', periodo)
    .eq('escopo', 'user')
    .eq('user_id', userId)
    .maybeSingle()

  if (selUserErr) {
    logCotaUsoErro('select user', selUserErr, { periodo, userId })
    if (throwOnError) {
      throw Object.assign(new Error(selUserErr.message || 'Falha ao ler cota_uso'), {
        code: selUserErr.code || 'cota_indisponivel',
        codigo: 'consumo_indisponivel',
        details: selUserErr.details,
        hint: selUserErr.hint,
      })
    }
  }

  if (existing) {
    return {
      peticoes: Number(existing.peticoes) || 0,
      mensagens: Number(existing.mensagens) || 0,
      anexos: Number(existing.anexos) || 0,
      contratos_ia: Number(existing.contratos_ia) || 0,
    }
  }

  const { data: inserted, error } = await supabase
    .from('cota_uso')
    .insert({
      user_id: userId,
      office_id: ctx.officeIdAtual,
      periodo,
      escopo: 'user',
      peticoes: 0,
      mensagens: 0,
      anexos: 0,
      contratos_ia: 0,
    })
    .select(colunasUso)
    .maybeSingle()

  if (error) {
    logCotaUsoErro('insert user', error, { periodo, userId })
    const { data: again, error: againErr } = await supabase
      .from('cota_uso')
      .select(colunasUso)
      .eq('periodo', periodo)
      .eq('escopo', 'user')
      .eq('user_id', userId)
      .maybeSingle()
    if (againErr) {
      logCotaUsoErro('reselect user', againErr, { periodo, userId })
    }
    if (again) {
      return {
        peticoes: Number(again.peticoes) || 0,
        mensagens: Number(again.mensagens) || 0,
        anexos: Number(again.anexos) || 0,
        contratos_ia: Number(again.contratos_ia) || 0,
      }
    }
    console.error('[cota] cota_uso user ausente; usando zero', {
      periodo,
      userId,
      error: error.message,
      code: error.code,
    })
    return zero
  }

  return {
    peticoes: Number(inserted?.peticoes) || 0,
    mensagens: Number(inserted?.mensagens) || 0,
    anexos: Number(inserted?.anexos) || 0,
    contratos_ia: Number(inserted?.contratos_ia) || 0,
  }
}

async function pacotesRestantes(
  supabase: SupabaseClient,
  opts: {
    userId: string
    escopo: EscopoCota
    officeIdCota: string | null
    tipo: TipoCota
  },
): Promise<number> {
  let q = supabase
    .from('cota_pacotes')
    .select('quantidade_restante')
    .eq('tipo', opts.tipo)
    .gt('quantidade_restante', 0)

  if (opts.escopo === 'office' && opts.officeIdCota) {
    q = q.eq('escopo', 'office').eq('office_id', opts.officeIdCota)
  } else {
    q = q.eq('user_id', opts.userId)
  }

  const { data } = await q
  return (data || []).reduce(
    (acc, row) => acc + (Number(row.quantidade_restante) || 0),
    0,
  )
}

async function consumirPacote(
  supabase: SupabaseClient,
  opts: {
    userId: string
    escopo: EscopoCota
    officeIdCota: string | null
    tipo: TipoCota
    qtd?: number
  },
): Promise<boolean> {
  const qtd = opts.qtd ?? 1
  let q = supabase
    .from('cota_pacotes')
    .select('id, quantidade_restante')
    .eq('tipo', opts.tipo)
    .gt('quantidade_restante', 0)
    .order('created_at', { ascending: true })
    .limit(1)

  if (opts.escopo === 'office' && opts.officeIdCota) {
    q = q.eq('escopo', 'office').eq('office_id', opts.officeIdCota)
  } else {
    q = q.eq('user_id', opts.userId)
  }

  const { data: rows } = await q
  const row = rows?.[0]
  if (!row) return false

  const nova = Math.max(0, (Number(row.quantidade_restante) || 0) - qtd)
  const { error } = await supabase
    .from('cota_pacotes')
    .update({ quantidade_restante: nova })
    .eq('id', row.id)
    .eq('quantidade_restante', row.quantidade_restante)

  return !error
}

function barraDe(
  usado: number,
  limite: number | null,
  pacoteExtra: number,
  aoAtingir: string,
): BarraRecurso {
  const limEfetivo =
    limite == null ? null : Math.max(0, limite + pacoteExtra)
  const p =
    limEfetivo == null || limEfetivo <= 0
      ? 0
      : pct(usado, limEfetivo)
  return {
    usado,
    limite: limEfetivo,
    pacoteExtra,
    pct: p,
    aviso80: limEfetivo != null && limEfetivo > 0 && p >= 80 && p < 100,
    aviso100: limEfetivo != null && limEfetivo > 0 && p >= 100,
    aoAtingir,
  }
}

type UsoArmazenamentoSoft = {
  bytesUsados: number
  pdfCount: number
  imagemCount: number
  paginasLeitura: number
  gbExtraPacote: number
  memoriaItens: number
}

async function carregarUsoArmazenamentoSoft(
  supabase: SupabaseClient,
  opts: {
    userId: string
    escopo: EscopoCota
    officeIdCota: string | null
    periodo: string
  },
): Promise<UsoArmazenamentoSoft> {
  const zero: UsoArmazenamentoSoft = {
    bytesUsados: 0,
    pdfCount: 0,
    imagemCount: 0,
    paginasLeitura: 0,
    gbExtraPacote: 0,
    memoriaItens: 0,
  }

  try {
    // Pacotes de armazenamento (+10 GB cada, quantidade = GB)
    let qPkg = supabase
      .from('cota_pacotes')
      .select('quantidade_restante')
      .eq('tipo', 'armazenamento')
      .gt('quantidade_restante', 0)
    if (opts.escopo === 'office' && opts.officeIdCota) {
      qPkg = qPkg.eq('escopo', 'office').eq('office_id', opts.officeIdCota)
    } else {
      qPkg = qPkg.eq('user_id', opts.userId)
    }
    const { data: pkgs } = await qPkg
    zero.gbExtraPacote = (pkgs || []).reduce(
      (acc, row) => acc + (Number(row.quantidade_restante) || 0),
      0,
    )
  } catch {
    /* tabela/tipo pode ainda não existir */
  }

  try {
    let qUso = supabase
      .from('armazenamento_uso')
      .select('bytes_usados')
      .limit(1)
    if (opts.escopo === 'office' && opts.officeIdCota) {
      qUso = qUso.eq('escopo', 'office').eq('office_id', opts.officeIdCota)
    } else {
      qUso = qUso.eq('escopo', 'user').eq('user_id', opts.userId)
    }
    const { data: uso } = await qUso.maybeSingle()
    if (uso) zero.bytesUsados = Number(uso.bytes_usados) || 0
  } catch {
    /* TODO-INTEGRACAO: Agent B / migration B */
  }

  try {
    let qMes = supabase
      .from('armazenamento_cota_mensal')
      .select('pdf_count, imagem_count, paginas_leitura')
      .eq('periodo', opts.periodo)
      .limit(1)
    if (opts.escopo === 'office' && opts.officeIdCota) {
      qMes = qMes.eq('escopo', 'office').eq('office_id', opts.officeIdCota)
    } else {
      qMes = qMes.eq('escopo', 'user').eq('user_id', opts.userId)
    }
    const { data: mes } = await qMes.maybeSingle()
    if (mes) {
      zero.pdfCount = Number(mes.pdf_count) || 0
      zero.imagemCount = Number(mes.imagem_count) || 0
      zero.paginasLeitura = Number(mes.paginas_leitura) || 0
    }
  } catch {
    /* TODO-INTEGRACAO */
  }

  try {
    const { count } = await supabase
      .from('ia_memoria')
      .select('id', { count: 'exact', head: true })
      .eq('lawyer_id', opts.userId)
    zero.memoriaItens = count ?? 0
  } catch {
    /* memória opcional */
  }

  return zero
}

const GB = 1024 * 1024 * 1024

function montarResumo(opts: {
  plan: string
  escopo: EscopoCota
  officeIdCota: string | null
  trialExpiresAt: string | null
  uso: UsoRow
  peticoesUsadoEfetivo: number
  pacotes: Record<TipoCota, number>
  armazenamento?: UsoArmazenamentoSoft
}): CotaConsumoResumo {
  const limites = limitesDoPlano(opts.plan)
  const planId = normalizarPlano(opts.plan)
  // Mesma regra de montarPlanoEfetivo: só trial + prazo vencido.
  const trialExpirado = ehAcessoBloqueadoPorTrial({
    planId,
    trialExpirado:
      planId === 'trial' &&
      opts.trialExpiresAt != null &&
      new Date(opts.trialExpiresAt).getTime() <= Date.now(),
  })

  const peticoes = {
    usado: opts.peticoesUsadoEfetivo,
    limite: limites.peticoes + opts.pacotes.peticao,
    pacoteExtra: opts.pacotes.peticao,
  }
  const mensagens = {
    usado: opts.uso.mensagens,
    limite: limites.mensagens + opts.pacotes.mensagem,
    pacoteExtra: opts.pacotes.mensagem,
  }
  const anexos = {
    usado: opts.uso.anexos,
    limite: limites.anexos + opts.pacotes.anexo,
    pacoteExtra: opts.pacotes.anexo,
  }
  const contratos_ia = {
    usado: opts.uso.contratos_ia,
    limite: limites.contratosIa + opts.pacotes.contrato_ia,
    pacoteExtra: opts.pacotes.contrato_ia,
  }

  const aviso80: TipoCota[] = []
  const aviso100: TipoCota[] = []
  const checks: [TipoCota, { usado: number; limite: number }][] = [
    ['peticao', peticoes],
    ['mensagem', mensagens],
    ['anexo', anexos],
    ['contrato_ia', contratos_ia],
  ]
  for (const [tipo, v] of checks) {
    const p = pct(v.usado, v.limite)
    if (p >= 100) aviso100.push(tipo)
    else if (p >= 80) aviso80.push(tipo)
  }

  const arm = opts.armazenamento || {
    bytesUsados: 0,
    pdfCount: 0,
    imagemCount: 0,
    paginasLeitura: 0,
    gbExtraPacote: 0,
    memoriaItens: 0,
  }
  // TODO-INTEGRACAO: limitesAnexoPorTipo / espacoBytesDoPlano vêm do Agent B em limites.ts
  const anexoLim = limitesAnexoPorTipo(opts.plan)
  const espacoBase = espacoBytesDoPlano(opts.plan)
  const memLim = memoriaItensDoPlano(opts.plan)
  const gbExtraBytes = arm.gbExtraPacote * GB

  const pdfs = barraDe(
    arm.pdfCount,
    anexoLim.pdfPorMes,
    0,
    'Não será possível enviar novos PDFs até o próximo mês ou upgrade.',
  )
  const imagens = barraDe(
    arm.imagemCount,
    anexoLim.imagemPorMes,
    0,
    'Não será possível enviar novas imagens até o próximo mês ou upgrade.',
  )
  const leitura = barraDe(
    arm.paginasLeitura,
    anexoLim.paginasLeituraPorMes,
    0,
    'Leituras/OCR de PDF ficam pausadas até o próximo mês ou upgrade.',
  )
  const armazenamento = barraDe(
    arm.bytesUsados,
    espacoBase + gbExtraBytes,
    gbExtraBytes,
    'Espaço cheio. Apague arquivos ou compre +10 GB.',
  )
  const memoriaIa = barraDe(
    arm.memoriaItens,
    memLim,
    0,
    'A IA para de gravar novos itens de memória até liberar espaço ou fazer upgrade.',
  )

  const avisoRecursos80: string[] = []
  const avisoRecursos100: string[] = []
  const extras: [string, BarraRecurso][] = [
    ['pdfs', pdfs],
    ['imagens', imagens],
    ['leitura', leitura],
    ['armazenamento', armazenamento],
    ['memoriaIa', memoriaIa],
  ]
  for (const [nome, b] of extras) {
    if (b.aviso100) avisoRecursos100.push(nome)
    else if (b.aviso80) avisoRecursos80.push(nome)
  }

  return {
    peticoes,
    mensagens,
    anexos,
    contratos_ia,
    pdfs,
    imagens,
    leitura,
    armazenamento,
    memoriaIa,
    plan: planId,
    planNome: LIMITES_POR_PLANO[planId].nome,
    escopoCota: opts.escopo,
    officeIdCota: opts.officeIdCota,
    trialExpiresAt: opts.trialExpiresAt,
    trialDiasRestantes: diasRestantes(opts.trialExpiresAt),
    trialExpirado,
    pctPeticoes: pct(peticoes.usado, peticoes.limite),
    pctMensagens: pct(mensagens.usado, mensagens.limite),
    aviso80,
    aviso100,
    avisoRecursos80,
    avisoRecursos100,
  }
}

async function carregarPacotes(
  supabase: SupabaseClient,
  userId: string,
  ctx: ContextoCota,
): Promise<Record<TipoCota, number>> {
  const tipos: TipoCota[] = ['peticao', 'mensagem', 'anexo', 'contrato_ia']
  const out = {} as Record<TipoCota, number>
  for (const tipo of tipos) {
    out[tipo] = await pacotesRestantes(supabase, {
      userId,
      escopo: ctx.escopo,
      officeIdCota: ctx.officeIdCota,
      tipo,
    })
  }
  return out
}

export async function obterConsumoCota(opts: {
  userId: string
  officeId?: string | null
  /** Se true, propaga erro real do Supabase em vez de retornar null. */
  throwOnError?: boolean
}): Promise<CotaConsumoResumo | null> {
  const supabase = adminClient()
  if (!supabase) {
    console.error('[cota] chave secreta do Supabase ausente')
    if (opts.throwOnError) {
      throw Object.assign(new Error('Chave secreta do Supabase ausente'), {
        code: 'config_ausente',
        codigo: 'config_ausente',
      })
    }
    return null
  }

  try {
    const lawyer = opts.throwOnError
      ? await carregarLawyerOuErro(supabase, opts.userId, opts.officeId)
      : await carregarLawyer(supabase, opts.userId, opts.officeId)
    if (!lawyer) return null

    const ctx = await resolverContextoCota(supabase, lawyer, opts.officeId)
    const periodo = periodoAtualYm()
    const uso = await garantirUsoMensal(
      supabase,
      ctx,
      periodo,
      opts.userId,
      Boolean(opts.throwOnError),
    )
    const limites = limitesDoPlano(ctx.plan)

    // UI / resumo: petições do MÊS atual (cota_uso). Trial lifetime só no checarEConsumirCota.
    const peticoesUsado = limites.peticoesLifeTime
      ? Math.max(uso.peticoes, Number(lawyer.docs_trial_used) || 0)
      : uso.peticoes

    const pacotes = await carregarPacotes(supabase, opts.userId, ctx)
    const armazenamento = await carregarUsoArmazenamentoSoft(supabase, {
      userId: opts.userId,
      escopo: ctx.escopo,
      officeIdCota: ctx.officeIdCota,
      periodo,
    })

    return montarResumo({
      plan: ctx.plan,
      escopo: ctx.escopo,
      officeIdCota: ctx.officeIdCota,
      trialExpiresAt: ctx.trialExpiresAt,
      uso: { ...uso, peticoes: peticoesUsado },
      peticoesUsadoEfetivo: peticoesUsado,
      pacotes,
      armazenamento,
    })
  } catch (e) {
    const normalized = normalizeAdminSupabaseError(e)
    if (opts.throwOnError) throw normalized
    console.error('[cota] erro admin:', normalized.message)
    return null
  }
}

export type ResumoCota = {
  plan: string
  planNome: string
  escopo: EscopoCota
  /** Petições geradas no mês atual (ou lifetime no trial se ainda não há cota_uso). */
  usado: number
  limite: number
  ilimitado: boolean
  isSuperAdmin: boolean
  officeIdCota: string | null
  mensagensUsado: number
  mensagensLimite: number
  consumo: CotaConsumoResumo
}

/**
 * Fonte única para barra Consumo, card do plano, card do membro e Admin > Consumo.
 */
export async function obterResumoCota(
  userId: string,
  officeId?: string | null,
  opts?: { throwOnError?: boolean },
): Promise<ResumoCota | null> {
  const supabase = adminClient()
  if (!supabase) {
    if (opts?.throwOnError) {
      throw Object.assign(new Error('Chave secreta do Supabase ausente'), {
        code: 'config_ausente',
        codigo: 'config_ausente',
      })
    }
    return null
  }

  const lawyer = opts?.throwOnError
    ? await carregarLawyerOuErro(supabase, userId, officeId)
    : await carregarLawyer(supabase, userId, officeId)
  if (!lawyer) return null

  const isSuperAdmin = Boolean(lawyer.is_super_admin)
  const consumo = await obterConsumoCota({
    userId,
    officeId: officeId ?? lawyer.office_id,
    throwOnError: opts?.throwOnError,
  })
  if (!consumo) return null

  const planId = normalizarPlano(consumo.plan)
  const ilimitado = isSuperAdmin || planId === 'enterprise'

  return {
    plan: consumo.plan,
    planNome: consumo.planNome,
    escopo: consumo.escopoCota,
    usado: consumo.peticoes.usado,
    limite: consumo.peticoes.limite,
    ilimitado,
    isSuperAdmin,
    officeIdCota: consumo.officeIdCota,
    mensagensUsado: consumo.mensagens.usado,
    mensagensLimite: consumo.mensagens.limite,
    consumo,
  }
}

export type ChecarCotaOpts = {
  userId: string
  officeId?: string | null
  tipo: TipoCota
  quantidade?: number
  ip?: string | null
  apenasChecar?: boolean
  bypass?: boolean
  /** app = UI; chat = IA Geral / conversa. Gravado em cota_eventos. */
  origem?: OrigemConsumo | null
  /** UUID documento/conversa ou outro id. */
  referencia?: string | null
}

/**
 * Checa e consome cota. Chamar ANTES de qualquer chamada à IA / geração de petição.
 */
export async function checarEConsumirCota(
  opts: ChecarCotaOpts,
): Promise<CotaResultado> {
  const tipo = opts.tipo
  const qtd = Math.max(1, opts.quantidade ?? 1)
  const supabase = adminClient()

  if (!supabase) {
    return {
      ok: false,
      codigo: 'config_ausente',
      tipo,
      message: 'Chave secreta do Supabase ausente',
    }
  }

  const lawyer = await carregarLawyer(supabase, opts.userId, opts.officeId)
  if (!lawyer) {
    console.error('[cota] checarEConsumirCota: perfil indisponível')
    return {
      ok: false,
      codigo: 'cota_indisponivel',
      tipo,
      message:
        'Não foi possível verificar seu uso agora. Complete o perfil ou tente novamente.',
    }
  }

  if (String(lawyer.status || '').toLowerCase() === 'suspended') {
    return {
      ok: false,
      codigo: 'usuario_suspenso',
      tipo,
      message: 'Sua conta está suspensa. Contate o suporte.',
    }
  }

  const ctx = await resolverContextoCota(supabase, lawyer, opts.officeId)
  const plan = ctx.plan
  const planId = ctx.planId
  const limites = limitesDoPlano(plan)
  const officeId = ctx.officeIdAtual

  if (ctx.isSuperAdmin || lawyer.is_super_admin || opts.bypass) {
    const consumo = await obterConsumoCota({
      userId: opts.userId,
      officeId: opts.officeId,
    })
    return {
      ok: true,
      tipo,
      usado: 0,
      limite: 999999,
      restante: 999999,
      consumo: consumo!,
    }
  }

  // Trial só bloqueia se o plano EFETIVO for teste vencido (nunca se há assinatura/plan pago).
  if (ctx.trialExpirado) {
    const consumo = await obterConsumoCota({
      userId: opts.userId,
      officeId,
    })
    return {
      ok: false,
      codigo: 'trial_expirado',
      tipo,
      message:
        'Seu período de teste acabou. Seus dados permanecem; assine um plano para continuar usando a IA.',
      consumo: consumo ?? undefined,
    }
  }

  if (planId === 'trial' && tipo === 'peticao') {
    const peticoesJa = Number(lawyer.docs_trial_used) || 0
    if (peticoesJa === 0) {
      const conf = await emailConfirmado(opts.userId)
      if (!conf.ok) {
        return {
          ok: false,
          codigo: 'email_nao_confirmado',
          tipo,
          message:
            'Confirme seu e-mail antes de gerar a primeira petição. Verifique a caixa de entrada.',
        }
      }
      const email = conf.email || lawyer.email || ''
      if (ehEmailDescartavel(email)) {
        return {
          ok: false,
          codigo: 'email_descartavel',
          tipo,
          message:
            'E-mails temporários/descartáveis não são permitidos no teste grátis.',
        }
      }
      if (opts.ip) {
        const ipCheck = await registrarOuChecarTrialIp({
          ip: opts.ip,
          userId: opts.userId,
          apenasChecar: false,
        })
        if (!ipCheck.ok) {
          return {
            ok: false,
            codigo: 'trial_ip_limite',
            tipo,
            message:
              'Limite de contas de teste neste IP atingido neste mês (máx. 2).',
          }
        }
      }
    }
  }

  const periodo = periodoAtualYm()
  const uso = await garantirUsoMensal(supabase, ctx, periodo, opts.userId)
  const pacotes = await carregarPacotes(supabase, opts.userId, ctx)

  const peticoesUsadoBase = limites.peticoesLifeTime
    ? Number(lawyer.docs_trial_used) || 0
    : uso.peticoes

  const usadoAtual: Record<TipoCota, number> = {
    peticao: peticoesUsadoBase,
    mensagem: uso.mensagens,
    anexo: uso.anexos,
    contrato_ia: uso.contratos_ia,
  }

  const limiteBase: Record<TipoCota, number> = {
    peticao: limites.peticoes,
    mensagem: limites.mensagens,
    anexo: limites.anexos,
    contrato_ia: limites.contratosIa,
  }

  const limiteTotal = limiteBase[tipo] + pacotes[tipo]
  const usado = usadoAtual[tipo]
  const restantePlano = Math.max(0, limiteBase[tipo] - usado)
  const quem =
    ctx.escopo === 'office' ? 'O escritório atingiu' : 'Você atingiu'

  if (usado + qtd > limiteTotal) {
    const consumo = montarResumo({
      plan,
      escopo: ctx.escopo,
      officeIdCota: ctx.officeIdCota,
      trialExpiresAt: ctx.trialExpiresAt,
      uso,
      peticoesUsadoEfetivo: peticoesUsadoBase,
      pacotes,
    })
    return {
      ok: false,
      codigo: 'cota_esgotada',
      tipo,
      usado,
      limite: limiteTotal,
      message: `${quem} o limite de ${TIPO_COTA_LABEL[tipo].toLowerCase()} (${usado} de ${limiteTotal}).`,
      consumo,
    }
  }

  if (opts.apenasChecar) {
    const consumo = montarResumo({
      plan,
      escopo: ctx.escopo,
      officeIdCota: ctx.officeIdCota,
      trialExpiresAt: ctx.trialExpiresAt,
      uso,
      peticoesUsadoEfetivo: peticoesUsadoBase,
      pacotes,
    })
    return {
      ok: true,
      tipo,
      usado,
      limite: limiteTotal,
      restante: limiteTotal - usado,
      consumo,
    }
  }

  let ainda = qtd
  const doPlano = Math.min(ainda, restantePlano)
  ainda -= doPlano

  if (doPlano > 0) {
    if (tipo === 'peticao' && limites.peticoesLifeTime) {
      const novo = peticoesUsadoBase + doPlano
      const { error } = await supabase
        .from('lawyers')
        .update({
          docs_trial_used: novo,
          docs_limit: docsLimitDoPlano(plan),
        })
        .eq('id', opts.userId)
        .eq('docs_trial_used', peticoesUsadoBase)
      if (error) {
        const again = await carregarLawyer(supabase, opts.userId)
        const u2 = Number(again?.docs_trial_used) || 0
        if (u2 + qtd > limiteTotal) {
          return {
            ok: false,
            codigo: 'cota_esgotada',
            tipo,
            usado: u2,
            limite: limiteTotal,
            message: `Você atingiu o limite de petições (${u2} de ${limiteTotal}).`,
          }
        }
        await supabase
          .from('lawyers')
          .update({ docs_trial_used: u2 + doPlano })
          .eq('id', opts.userId)
      }
      // Espelha no cota_uso do mês para obterResumoCota / telas de consumo
      const { error: rpcErr } = await supabase.rpc('consumir_cota', {
        p_escopo: 'user',
        p_user_id: opts.userId,
        p_office_id: ctx.officeIdAtual,
        p_periodo: periodo,
        p_coluna: 'peticoes',
        p_quantidade: doPlano,
        p_limite: 999999,
      })
      if (rpcErr) {
        await supabase
          .from('cota_uso')
          .update({ peticoes: uso.peticoes + doPlano })
          .eq('periodo', periodo)
          .eq('user_id', opts.userId)
      }
    } else {
      const col = TIPO_COTA_COLUNA[tipo]
      const { data: rpcData, error: rpcErr } = await supabase.rpc(
        'consumir_cota',
        {
          p_escopo: ctx.escopo,
          p_user_id: ctx.escopo === 'user' ? opts.userId : null,
          p_office_id:
            ctx.escopo === 'office' ? ctx.officeIdCota : ctx.officeIdAtual,
          p_periodo: periodo,
          p_coluna: col,
          p_quantidade: doPlano,
          p_limite: limiteBase[tipo],
        },
      )

      const rpc = (rpcData || {}) as {
        ok?: boolean
        codigo?: string
        usado?: number
      }

      if (rpcErr || rpc.ok === false) {
        const valorAtual = uso[col]
        let upd = supabase
          .from('cota_uso')
          .update({
            [col]: valorAtual + doPlano,
            office_id:
              ctx.escopo === 'office' ? ctx.officeIdCota : ctx.officeIdAtual,
          })
          .eq('periodo', periodo)
          .eq(col, valorAtual)

        if (ctx.escopo === 'office') {
          upd = upd
            .eq('escopo', 'office')
            .eq('office_id', ctx.officeIdCota!)
            .is('user_id', null)
        } else {
          upd = upd.eq('user_id', opts.userId)
        }

        const { data: updated, error: updErr } = await upd
          .select('id')
          .maybeSingle()

        if (!updated && rpc?.codigo === 'cota_esgotada') {
          return {
            ok: false,
            codigo: 'cota_esgotada',
            tipo,
            usado: rpc.usado ?? usado,
            limite: limiteTotal,
            message: `${quem} o limite de ${TIPO_COTA_LABEL[tipo].toLowerCase()}.`,
          }
        }

        if (!updated && (rpcErr || updErr)) {
          const err = rpcErr || updErr
          console.error(
            '[cota] consumir_cota/fallback:',
            err?.message,
            err?.code,
          )
          return {
            ok: false,
            codigo: 'cota_indisponivel',
            tipo,
            message:
              'Não consegui verificar sua cota agora. Tente de novo em instantes.',
          }
        }
      }

      if (tipo === 'peticao') {
        const usado = (uso.peticoes || 0) + doPlano
        await supabase
          .from('lawyers')
          .update({
            docs_used_total: usado,
            docs_trial_used: usado,
            docs_limit: docsLimitDoPlano(plan),
          })
          .eq('id', opts.userId)
      }
    }
  }

  while (ainda > 0) {
    const okPkg = await consumirPacote(supabase, {
      userId: opts.userId,
      escopo: ctx.escopo,
      officeIdCota: ctx.officeIdCota,
      tipo,
      qtd: 1,
    })
    if (!okPkg) {
      return {
        ok: false,
        codigo: 'cota_esgotada',
        tipo,
        message: `${quem} o limite de ${TIPO_COTA_LABEL[tipo].toLowerCase()}.`,
      }
    }
    ainda -= 1
  }

  await registrarEventoConsumo(supabase, {
    userId: opts.userId,
    officeId: ctx.officeIdCota || officeId,
    tipo,
    quantidade: qtd,
    periodo,
    origem: opts.origem ?? null,
    referencia: opts.referencia ?? null,
    meta: { plan: planId, escopo: ctx.escopo },
  })

  const consumo = await obterConsumoCota({
    userId: opts.userId,
    officeId,
  })

  const usadoNovo = usado + qtd
  return {
    ok: true,
    tipo,
    usado: usadoNovo,
    limite: limiteTotal,
    restante: Math.max(0, limiteTotal - usadoNovo),
    consumo: consumo!,
  }
}

export type CotaErroBody = {
  error: CotaCodigoErro
  codigo: CotaCodigoErro
  tipo: TipoCota
  message: string
  usado?: number
  limite?: number
  consumo?: CotaConsumoResumo
  label: string
  escopoCota?: EscopoCota
}

export function corpoCotaEsgotada(resultado: CotaErro): CotaErroBody {
  return {
    error: resultado.codigo,
    codigo: resultado.codigo,
    tipo: resultado.tipo,
    message: resultado.message,
    usado: resultado.usado,
    limite: resultado.limite,
    consumo: resultado.consumo,
    label: TIPO_COTA_LABEL[resultado.tipo],
    escopoCota: resultado.consumo?.escopoCota,
  }
}

/**
 * Resposta unificada de cota.
 * `cota_esgotada` / `trial_expirado` → 402 com `code: PLAN_LIMIT_REACHED`.
 * Demais códigos (e-mail, IP, config) mantêm o formato legado — NÃO abrem o pop-up de plano.
 */
export async function respostaCotaEsgotada(
  resultado: CotaErro,
  distinctId?: string | null,
  opts?: {
    userId?: string | null
    officeId?: string | null
    supabase?: import('@supabase/supabase-js').SupabaseClient | null
  },
): Promise<Response> {
  if (
    resultado.codigo === 'cota_esgotada' ||
    resultado.codigo === 'trial_expirado'
  ) {
    const { respostaPlanLimiteAtingido } = await import(
      '@/lib/planos/plan-limite.server'
    )
    const { tryCreateAdminClient } = await import('@/lib/supabase/admin')
    return respostaPlanLimiteAtingido({
      resultado,
      userId: opts?.userId || distinctId || 'anonymous',
      officeId: opts?.officeId,
      supabase: opts?.supabase ?? tryCreateAdminClient(),
      distinctId: distinctId || opts?.userId,
    })
  }

  const body = corpoCotaEsgotada(resultado)
  const status =
    resultado.codigo === 'email_nao_confirmado' ||
    resultado.codigo === 'email_descartavel' ||
    resultado.codigo === 'trial_ip_limite'
      ? 403
      : resultado.codigo === 'cota_indisponivel' ||
          resultado.codigo === 'config_ausente'
        ? 503
        : 400
  try {
    void import('@/lib/analytics/server').then(({ trackServerEvent }) => {
      trackServerEvent(distinctId || 'anonymous', 'limite_atingido', {
        tipo: resultado.tipo,
        codigo: resultado.codigo,
      })
    })
  } catch {
    /* analytics opcional */
  }
  return Response.json(body, { status })
}

export {
  ehErroTecnicoCota,
  ehErroLimiteCota,
} from '@/lib/planos/cota-erros'

/** Credita pacote avulso após pagamento (Médio → escritório; demais → comprador). */
export async function creditarPacote(opts: {
  userId: string
  tipo: TipoCota | PacoteTipo
  quantidade: number
  pacoteId: string
  precoCentavos: number
  paymentRef?: string | null
  officeId?: string | null
}): Promise<{ ok: boolean; error?: string }> {
  const supabase = adminClient()
  if (!supabase) return { ok: false, error: 'config' }

  const lawyer = await carregarLawyer(
    supabase,
    opts.userId,
    opts.officeId,
  )
  if (!lawyer) return { ok: false, error: 'lawyer' }

  const ctx = await resolverContextoCota(
    supabase,
    lawyer,
    opts.officeId ?? lawyer.office_id,
  )

  // Preferir tipo do pacoteId (armazenamento_10gb) — ItemPacoteCheckout legado
  // tipa só peticao|mensagem; o id carrega o tipo real.
  const resolved = resolverPacote({ pacoteId: opts.pacoteId })
  const tipoFinal: PacoteTipo = resolved?.tipo || opts.tipo
  const qtdFinal = resolved?.quantidade ?? opts.quantidade

  const { error } = await supabase.from('cota_pacotes').insert({
    user_id: opts.userId,
    office_id: ctx.escopo === 'office' ? ctx.officeIdCota : null,
    escopo: ctx.escopo,
    tipo: tipoFinal,
    pacote_id: opts.pacoteId,
    quantidade: qtdFinal,
    quantidade_restante: qtdFinal,
    preco_centavos: opts.precoCentavos,
    payment_ref: opts.paymentRef ?? null,
  })
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

/** Grava evento de consumo no mesmo ponto em que consumir_cota é chamada. */
export async function registrarEventoConsumo(
  supabase: SupabaseClient,
  opts: {
    userId: string
    officeId?: string | null
    tipo: string
    quantidade: number
    periodo?: string
    origem?: OrigemConsumo | null
    referencia?: string | null
    meta?: Record<string, unknown>
  },
): Promise<void> {
  const { error } = await supabase.from('cota_eventos').insert({
    user_id: opts.userId,
    office_id: opts.officeId ?? null,
    tipo: opts.tipo,
    quantidade: opts.quantidade,
    periodo: opts.periodo || periodoAtualYm(),
    origem: opts.origem ?? null,
    referencia: opts.referencia ?? null,
    meta: opts.meta ?? {},
  })
  if (error) {
    console.error('[cota] cota_eventos insert:', error.message, error.code)
  }
}

/** Histórico do mês atual (Meu plano). */
export async function listarHistoricoConsumo(opts: {
  userId: string
  officeId?: string | null
  limite?: number
}): Promise<CotaEventoHistorico[]> {
  const supabase = adminClient()
  if (!supabase) return []

  const periodo = periodoAtualYm()
  const lim = Math.min(200, Math.max(1, opts.limite ?? 50))

  let q = supabase
    .from('cota_eventos')
    .select('id, tipo, quantidade, origem, referencia, created_at, periodo')
    .eq('periodo', periodo)
    .order('created_at', { ascending: false })
    .limit(lim)

  if (opts.officeId) {
    const { montarOr, escapePostgrestOrEq } = await import(
      '@/lib/seguranca/postgrest-escape'
    )
    q = q.or(
      montarOr(
        escapePostgrestOrEq('user_id', opts.userId),
        escapePostgrestOrEq('office_id', opts.officeId),
      ),
    )
  } else {
    q = q.eq('user_id', opts.userId)
  }

  const { data, error } = await q
  if (error) {
    console.error('[cota] historico:', error.message)
    return []
  }

  return (data || []).map((row) => ({
    id: String(row.id),
    tipo: String(row.tipo),
    quantidade: Number(row.quantidade) || 0,
    origem:
      row.origem === 'app' || row.origem === 'chat'
        ? (row.origem as OrigemConsumo)
        : null,
    referencia: row.referencia ? String(row.referencia) : null,
    created_at: String(row.created_at),
    periodo: String(row.periodo),
  }))
}

/**
 * Texto do cartão de confirmação:
 * "Isso usa 1 de 30 petições deste mês. Continuar?"
 */
export function textoConfirmacaoConsumo(opts: {
  tipo: TipoCota
  quantidade?: number
  usado: number
  limite: number
}): string {
  const qtd = Math.max(1, opts.quantidade ?? 1)
  const label =
    opts.tipo === 'peticao'
      ? qtd === 1
        ? 'petição'
        : 'petições'
      : opts.tipo === 'mensagem'
        ? qtd === 1
          ? 'mensagem'
          : 'mensagens'
        : TIPO_COTA_LABEL[opts.tipo].toLowerCase()
  return `Isso usa ${qtd} de ${opts.limite} ${label} deste mês. Continuar?`
}

/** Session key: só mensagens podem pular confirmação na sessão. */
export const SESSION_SKIP_CONFIRMAR_MSG = 'marple_skip_confirmar_mensagem'

export function podePularConfirmacaoNaSessao(tipo: TipoCota): boolean {
  return tipo === 'mensagem'
}

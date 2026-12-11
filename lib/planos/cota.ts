/**
 * Função única de servidor: checa e consome cota ANTES de qualquer chamada à IA
 * (ou geração de petição por modelo pessoal).
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import {
  LIMITES_POR_PLANO,
  TIPO_COTA_COLUNA,
  TIPO_COTA_LABEL,
  docsLimitDoPlano,
  limitesDoPlano,
  normalizarPlano,
  periodoAtualYm,
  type TipoCota,
} from '@/lib/planos/limites'
import {
  emailConfirmado,
  ehEmailDescartavel,
  registrarOuChecarTrialIp,
} from '@/lib/planos/anti-abuso'

export type { TipoCota }

export type CotaCodigoErro =
  | 'cota_esgotada'
  | 'trial_expirado'
  | 'email_nao_confirmado'
  | 'email_descartavel'
  | 'trial_ip_limite'
  | 'usuario_suspenso'
  | 'config_ausente'

export type CotaConsumoResumo = {
  peticoes: { usado: number; limite: number; pacoteExtra: number }
  mensagens: { usado: number; limite: number; pacoteExtra: number }
  anexos: { usado: number; limite: number; pacoteExtra: number }
  contratos_ia: { usado: number; limite: number; pacoteExtra: number }
  plan: string
  planNome: string
  trialExpiresAt: string | null
  trialDiasRestantes: number | null
  trialExpirado: boolean
  pctPeticoes: number
  pctMensagens: number
  aviso80: TipoCota[]
  aviso100: TipoCota[]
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
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false } })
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
  docs_limit: number | null
  is_super_admin?: boolean | null
}

type UsoRow = {
  peticoes: number
  mensagens: number
  anexos: number
  contratos_ia: number
}

async function carregarLawyer(
  supabase: SupabaseClient,
  userId: string,
): Promise<LawyerRow | null> {
  const { data } = await supabase
    .from('lawyers')
    .select(
      'id, plan, status, email, office_id, trial_expires_at, docs_trial_used, docs_used, docs_limit, is_super_admin',
    )
    .eq('id', userId)
    .maybeSingle()
  return (data as LawyerRow) || null
}

async function garantirUsoMensal(
  supabase: SupabaseClient,
  userId: string,
  officeId: string | null,
  periodo: string,
): Promise<UsoRow> {
  const { data: existing } = await supabase
    .from('cota_uso')
    .select('peticoes, mensagens, anexos, contratos_ia')
    .eq('user_id', userId)
    .eq('periodo', periodo)
    .maybeSingle()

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
      office_id: officeId,
      periodo,
      peticoes: 0,
      mensagens: 0,
      anexos: 0,
      contratos_ia: 0,
    })
    .select('peticoes, mensagens, anexos, contratos_ia')
    .maybeSingle()

  if (error) {
    // Race: outra request inseriu
    const { data: again } = await supabase
      .from('cota_uso')
      .select('peticoes, mensagens, anexos, contratos_ia')
      .eq('user_id', userId)
      .eq('periodo', periodo)
      .maybeSingle()
    if (again) {
      return {
        peticoes: Number(again.peticoes) || 0,
        mensagens: Number(again.mensagens) || 0,
        anexos: Number(again.anexos) || 0,
        contratos_ia: Number(again.contratos_ia) || 0,
      }
    }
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
  userId: string,
  tipo: TipoCota,
): Promise<number> {
  const { data } = await supabase
    .from('cota_pacotes')
    .select('quantidade_restante')
    .eq('user_id', userId)
    .eq('tipo', tipo)
    .gt('quantidade_restante', 0)

  return (data || []).reduce(
    (acc, row) => acc + (Number(row.quantidade_restante) || 0),
    0,
  )
}

async function consumirPacote(
  supabase: SupabaseClient,
  userId: string,
  tipo: TipoCota,
  qtd = 1,
): Promise<boolean> {
  const { data: rows } = await supabase
    .from('cota_pacotes')
    .select('id, quantidade_restante')
    .eq('user_id', userId)
    .eq('tipo', tipo)
    .gt('quantidade_restante', 0)
    .order('created_at', { ascending: true })
    .limit(1)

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

function montarResumo(opts: {
  plan: string
  trialExpiresAt: string | null
  uso: UsoRow
  peticoesUsadoEfetivo: number
  pacotes: Record<TipoCota, number>
}): CotaConsumoResumo {
  const limites = limitesDoPlano(opts.plan)
  const planId = normalizarPlano(opts.plan)
  const trialExpirado =
    planId === 'trial' &&
    opts.trialExpiresAt != null &&
    new Date(opts.trialExpiresAt).getTime() <= Date.now()

  const peticoesLimite = limites.peticoes + opts.pacotes.peticao
  const mensagensLimite = limites.mensagens + opts.pacotes.mensagem
  const anexosLimite = limites.anexos + opts.pacotes.anexo
  const contratosLimite = limites.contratosIa + opts.pacotes.contrato_ia

  const peticoes = {
    usado: opts.peticoesUsadoEfetivo,
    limite: peticoesLimite,
    pacoteExtra: opts.pacotes.peticao,
  }
  const mensagens = {
    usado: opts.uso.mensagens,
    limite: mensagensLimite,
    pacoteExtra: opts.pacotes.mensagem,
  }
  const anexos = {
    usado: opts.uso.anexos,
    limite: anexosLimite,
    pacoteExtra: opts.pacotes.anexo,
  }
  const contratos_ia = {
    usado: opts.uso.contratos_ia,
    limite: contratosLimite,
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

  return {
    peticoes,
    mensagens,
    anexos,
    contratos_ia,
    plan: planId,
    planNome: LIMITES_POR_PLANO[planId].nome,
    trialExpiresAt: opts.trialExpiresAt,
    trialDiasRestantes: diasRestantes(opts.trialExpiresAt),
    trialExpirado,
    pctPeticoes: pct(peticoes.usado, peticoes.limite),
    pctMensagens: pct(mensagens.usado, mensagens.limite),
    aviso80,
    aviso100,
  }
}

export async function obterConsumoCota(opts: {
  userId: string
  officeId?: string | null
}): Promise<CotaConsumoResumo | null> {
  const supabase = adminClient()
  if (!supabase) return null

  const lawyer = await carregarLawyer(supabase, opts.userId)
  if (!lawyer) return null

  const plan = String(lawyer.plan || 'trial')
  const limites = limitesDoPlano(plan)
  const periodo = periodoAtualYm()
  const uso = await garantirUsoMensal(
    supabase,
    opts.userId,
    opts.officeId ?? lawyer.office_id,
    periodo,
  )

  const peticoesUsado = limites.peticoesLifetimeTime
    ? Number(lawyer.docs_trial_used) || 0
    : uso.peticoes

  const pacotes: Record<TipoCota, number> = {
    peticao: await pacotesRestantes(supabase, opts.userId, 'peticao'),
    mensagem: await pacotesRestantes(supabase, opts.userId, 'mensagem'),
    anexo: await pacotesRestantes(supabase, opts.userId, 'anexo'),
    contrato_ia: await pacotesRestantes(supabase, opts.userId, 'contrato_ia'),
  }

  return montarResumo({
    plan,
    trialExpiresAt: lawyer.trial_expires_at,
    uso,
    peticoesUsadoEfetivo: peticoesUsado,
    pacotes,
  })
}

export type ChecarCotaOpts = {
  userId: string
  officeId?: string | null
  tipo: TipoCota
  /** Quantidade a consumir (ex.: 2 versões). Default 1. */
  quantidade?: number
  /** IP da request (anti-abuso trial). */
  ip?: string | null
  /** Pular consumo (só checar). */
  apenasChecar?: boolean
  /** Super admin bypass. */
  bypass?: boolean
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
      message: 'Configuração do servidor incompleta (Supabase).',
    }
  }

  const lawyer = await carregarLawyer(supabase, opts.userId)
  if (!lawyer) {
    return {
      ok: false,
      codigo: 'config_ausente',
      tipo,
      message: 'Perfil do advogado não encontrado.',
    }
  }

  if (lawyer.is_super_admin || opts.bypass) {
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

  if (String(lawyer.status || '').toLowerCase() === 'suspended') {
    return {
      ok: false,
      codigo: 'usuario_suspenso',
      tipo,
      message: 'Sua conta está suspensa. Contate o suporte.',
    }
  }

  const plan = String(lawyer.plan || 'trial')
  const planId = normalizarPlano(plan)
  const limites = limitesDoPlano(plan)
  const officeId = opts.officeId ?? lawyer.office_id

  // Trial expirado: dados permanecem; só IA/cotas bloqueadas.
  const trialExpirado =
    planId === 'trial' &&
    lawyer.trial_expires_at != null &&
    new Date(lawyer.trial_expires_at).getTime() <= Date.now()

  if (trialExpirado) {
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

  // Anti-abuso trial: e-mail confirmado + descartável + IP (na 1ª petição)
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
  const uso = await garantirUsoMensal(supabase, opts.userId, officeId, periodo)

  const pacotes: Record<TipoCota, number> = {
    peticao: await pacotesRestantes(supabase, opts.userId, 'peticao'),
    mensagem: await pacotesRestantes(supabase, opts.userId, 'mensagem'),
    anexo: await pacotesRestantes(supabase, opts.userId, 'anexo'),
    contrato_ia: await pacotesRestantes(supabase, opts.userId, 'contrato_ia'),
  }

  const peticoesUsadoBase = limites.peticoesLifetimeTime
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

  if (usado + qtd > limiteTotal) {
    const consumo = montarResumo({
      plan,
      trialExpiresAt: lawyer.trial_expires_at,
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
      message: `Você atingiu o limite de ${TIPO_COTA_LABEL[tipo].toLowerCase()} (${usado} de ${limiteTotal}).`,
      consumo,
    }
  }

  if (opts.apenasChecar) {
    const consumo = montarResumo({
      plan,
      trialExpiresAt: lawyer.trial_expires_at,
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

  // Consumir: primeiro cota do plano, depois pacotes
  let ainda = qtd
  const doPlano = Math.min(ainda, restantePlano)
  ainda -= doPlano

  if (doPlano > 0) {
    if (tipo === 'peticao' && limites.peticoesLifetimeTime) {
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
        // Re-checar race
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
    } else {
      const col = TIPO_COTA_COLUNA[tipo]
      const valorAtual = uso[col]
      const { error } = await supabase
        .from('cota_uso')
        .update({ [col]: valorAtual + doPlano, office_id: officeId })
        .eq('user_id', opts.userId)
        .eq('periodo', periodo)
        .eq(col, valorAtual)

      if (error) {
        // Fallback sem optimistic lock
        await supabase
          .from('cota_uso')
          .update({ [col]: valorAtual + doPlano, office_id: officeId })
          .eq('user_id', opts.userId)
          .eq('periodo', periodo)
      }

      // Espelha petições pagas em lawyers.docs_used / docs_limit (UI legada)
      if (tipo === 'peticao') {
        await supabase
          .from('lawyers')
          .update({
            docs_used: valorAtual + doPlano,
            docs_trial_used: valorAtual + doPlano,
            docs_limit: docsLimitDoPlano(plan),
          })
          .eq('id', opts.userId)
      }
    }
  }

  while (ainda > 0) {
    const ok = await consumirPacote(supabase, opts.userId, tipo, 1)
    if (!ok) {
      return {
        ok: false,
        codigo: 'cota_esgotada',
        tipo,
        message: `Você atingiu o limite de ${TIPO_COTA_LABEL[tipo].toLowerCase()}.`,
      }
    }
    ainda -= 1
  }

  // Log de evento
  await supabase.from('cota_eventos').insert({
    user_id: opts.userId,
    office_id: officeId,
    tipo,
    quantidade: qtd,
    periodo,
    meta: { plan: planId },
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
}

/** Corpo JSON para emitir em streams NDJSON. */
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
  }
}

/** Resposta HTTP padronizada quando a cota falha. */
export function respostaCotaEsgotada(resultado: CotaErro): Response {
  const body = corpoCotaEsgotada(resultado)
  const status =
    resultado.codigo === 'trial_expirado' ||
    resultado.codigo === 'cota_esgotada'
      ? 402
      : resultado.codigo === 'email_nao_confirmado' ||
          resultado.codigo === 'email_descartavel' ||
          resultado.codigo === 'trial_ip_limite'
        ? 403
        : 400
  return Response.json(body, { status })
}

/** Credita pacote avulso após pagamento. */
export async function creditarPacote(opts: {
  userId: string
  tipo: TipoCota
  quantidade: number
  pacoteId: string
  precoCentavos: number
  paymentRef?: string | null
}): Promise<{ ok: boolean; error?: string }> {
  const supabase = adminClient()
  if (!supabase) return { ok: false, error: 'config' }

  const { error } = await supabase.from('cota_pacotes').insert({
    user_id: opts.userId,
    tipo: opts.tipo,
    pacote_id: opts.pacoteId,
    quantidade: opts.quantidade,
    quantidade_restante: opts.quantidade,
    preco_centavos: opts.precoCentavos,
    payment_ref: opts.paymentRef ?? null,
  })
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

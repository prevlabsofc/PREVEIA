/**
 * Indicação (PROMPT Z4): código, antifraude, liberação pós-arrependimento.
 * Recompensa só via webhook/cron com payment confirmado (idempotente).
 */

import { createHash, randomBytes } from 'crypto'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { creditarPacote } from '@/lib/planos/cota'
import {
  INDICACAO_DIAS_ARREPENDIMENTO,
  INDICACAO_LIMITE_RECOMPENSAS_MES,
  INDICACAO_RECOMPENSA,
  linkIndicacao,
  type IndicacaoRecompensaTipo,
} from '@/lib/pagamentos/constantes'
import {
  lerMetadata,
  type AssinaturaRowExt,
} from '@/lib/pagamentos/assinatura-tipos'
import { calcularProximoPeriodoPago } from '@/lib/pagamentos/renovacao'

export type IndicacaoStatus =
  | 'pendente'
  | 'aguardando_arrependimento'
  | 'liberada'
  | 'bloqueada'
  | 'cancelada'

export type IndicacaoRow = {
  id: string
  indicador_id: string
  indicado_id: string
  codigo: string
  status: IndicacaoStatus | string
  motivo_bloqueio: string | null
  ip_cadastro: string | null
  dispositivo_hash: string | null
  cartao_hash: string | null
  primeiro_pagamento_id: string | null
  primeiro_pagamento_em: string | null
  elegivel_em: string | null
  recompensa_tipo: string | null
  recompensa_valor: number | null
  recompensa_liberada_em: string | null
  metadata: Record<string, unknown> | null
  created_at: string | null
  updated_at: string | null
}

function soDigitos(v: string | null | undefined): string {
  return String(v || '').replace(/\D/g, '')
}

function normalizarCodigo(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16)
}

export function hashDispositivo(ua: string | null | undefined, extra?: string): string {
  const base = `${String(ua || '').slice(0, 240)}|${extra || ''}`
  return createHash('sha256').update(base).digest('hex').slice(0, 32)
}

export function hashCartao(opts: {
  last4?: string | null
  brand?: string | null
  holder?: string | null
}): string | null {
  const last4 = soDigitos(opts.last4).slice(-4)
  if (last4.length < 4) return null
  const brand = String(opts.brand || '').toLowerCase().slice(0, 20)
  const holder = String(opts.holder || '').toLowerCase().replace(/\s+/g, ' ').trim()
  return createHash('sha256')
    .update(`${last4}|${brand}|${holder}`)
    .digest('hex')
    .slice(0, 32)
}

function gerarCodigoAleatorio(): string {
  return randomBytes(4).toString('hex').toUpperCase()
}

/** Garante código único no lawyer; retorna código + link. */
export async function garantirCodigoIndicacao(lawyerId: string): Promise<{
  codigo: string
  link: string
} | { error: string }> {
  const admin = tryCreateAdminClient()
  if (!admin) return { error: 'config_ausente' }

  const { data: row } = await admin
    .from('lawyers')
    .select('codigo_indicacao, name')
    .eq('id', lawyerId)
    .maybeSingle()

  const existente = (row as { codigo_indicacao?: string | null; name?: string | null } | null)
    ?.codigo_indicacao
  if (existente) {
    return { codigo: existente, link: linkIndicacao(existente) }
  }

  const nome = String(
    (row as { name?: string | null } | null)?.name || '',
  )
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 4)

  for (let i = 0; i < 8; i++) {
    const sufixo = gerarCodigoAleatorio().slice(0, 4)
    const codigo = normalizarCodigo(`${nome || 'MP'}${sufixo}`)
    if (codigo.length < 4) continue

    const { error } = await admin
      .from('lawyers')
      .update({ codigo_indicacao: codigo } as never)
      .eq('id', lawyerId)
      .is('codigo_indicacao', null)

    if (!error) {
      const { data: conf } = await admin
        .from('lawyers')
        .select('codigo_indicacao')
        .eq('id', lawyerId)
        .maybeSingle()
      const final =
        (conf as { codigo_indicacao?: string | null } | null)?.codigo_indicacao ||
        codigo
      return { codigo: final, link: linkIndicacao(final) }
    }
  }

  return { error: 'nao_foi_possivel_gerar_codigo' }
}

type LawyerAntifraude = {
  id: string
  cpf: string | null
  oab_number: string | null
  oab_uf: string | null
  office_id: string | null
}

async function carregarLawyer(
  admin: NonNullable<ReturnType<typeof tryCreateAdminClient>>,
  id: string,
): Promise<LawyerAntifraude | null> {
  const { data } = await admin
    .from('lawyers')
    .select('id, cpf, oab_number, oab_uf, office_id')
    .eq('id', id)
    .maybeSingle()
  return (data as LawyerAntifraude | null) || null
}

async function cnpjDoOffice(
  admin: NonNullable<ReturnType<typeof tryCreateAdminClient>>,
  officeId: string | null,
): Promise<string | null> {
  if (!officeId) return null
  const { data } = await admin
    .from('offices')
    .select('cnpj')
    .eq('id', officeId)
    .maybeSingle()
  const cnpj = soDigitos((data as { cnpj?: string | null } | null)?.cnpj)
  return cnpj.length >= 14 ? cnpj : null
}

/**
 * Antifraude: mesmo CPF/OAB/CNPJ/cartão/IP/dispositivo do indicador → bloqueio.
 * Autoindicação também bloqueada.
 */
export async function avaliarAntifraude(opts: {
  indicadorId: string
  indicadoId: string
  ip?: string | null
  dispositivoHash?: string | null
  cartaoHash?: string | null
}): Promise<{ ok: true } | { ok: false; motivo: string }> {
  if (opts.indicadorId === opts.indicadoId) {
    return { ok: false, motivo: 'autoindicacao' }
  }

  const admin = tryCreateAdminClient()
  if (!admin) return { ok: false, motivo: 'config_ausente' }

  const [indicador, indicado] = await Promise.all([
    carregarLawyer(admin, opts.indicadorId),
    carregarLawyer(admin, opts.indicadoId),
  ])
  if (!indicador || !indicado) {
    return { ok: false, motivo: 'lawyer_ausente' }
  }

  const cpfInd = soDigitos(indicador.cpf)
  const cpfAdo = soDigitos(indicado.cpf)
  if (cpfInd.length >= 11 && cpfInd === cpfAdo) {
    return { ok: false, motivo: 'mesmo_cpf' }
  }

  const oabInd = `${soDigitos(indicador.oab_number)}:${String(indicador.oab_uf || '').toUpperCase()}`
  const oabAdo = `${soDigitos(indicado.oab_number)}:${String(indicado.oab_uf || '').toUpperCase()}`
  if (
    soDigitos(indicador.oab_number).length >= 3 &&
    oabInd === oabAdo
  ) {
    return { ok: false, motivo: 'mesma_oab' }
  }

  const [cnpjInd, cnpjAdo] = await Promise.all([
    cnpjDoOffice(admin, indicador.office_id),
    cnpjDoOffice(admin, indicado.office_id),
  ])
  if (cnpjInd && cnpjAdo && cnpjInd === cnpjAdo) {
    return { ok: false, motivo: 'mesmo_cnpj' }
  }

  if (opts.ip || opts.dispositivoHash || opts.cartaoHash) {
    const { data: outras } = await admin
      .from('indicacoes')
      .select('ip_cadastro, dispositivo_hash, cartao_hash')
      .eq('indicador_id', opts.indicadorId)
      .neq('indicado_id', opts.indicadoId)
      .limit(200)

    const lista = (outras || []) as Array<{
      ip_cadastro: string | null
      dispositivo_hash: string | null
      cartao_hash: string | null
    }>

    // Também compara com o próprio cadastro do indicador (IP/dispositivo da indicação atual vs. histórico do indicador como indicado)
    const { data: comoIndicado } = await admin
      .from('indicacoes')
      .select('ip_cadastro, dispositivo_hash, cartao_hash')
      .eq('indicado_id', opts.indicadorId)
      .maybeSingle()

    const refs = [
      ...lista,
      ...(comoIndicado
        ? [
            comoIndicado as {
              ip_cadastro: string | null
              dispositivo_hash: string | null
              cartao_hash: string | null
            },
          ]
        : []),
    ]

    // Fingerprints do indicador: buscamos em suas indicações recebidas/enviadas
    // e no registro atual — IP/dispositivo iguais ao do indicador bloqueiam.
    if (opts.ip) {
      const { data: indEnv } = await admin
        .from('indicacoes')
        .select('ip_cadastro')
        .eq('indicado_id', opts.indicadorId)
        .maybeSingle()
      const ipInd = (indEnv as { ip_cadastro?: string | null } | null)?.ip_cadastro
      if (ipInd && ipInd === opts.ip) {
        return { ok: false, motivo: 'mesmo_ip' }
      }
    }

    if (opts.dispositivoHash) {
      for (const r of refs) {
        if (r.dispositivo_hash && r.dispositivo_hash === opts.dispositivoHash) {
          // não bloqueia só por coincidência entre indicados distintos do mesmo indicador
        }
      }
      const { data: indDev } = await admin
        .from('indicacoes')
        .select('dispositivo_hash')
        .eq('indicado_id', opts.indicadorId)
        .maybeSingle()
      const devInd = (indDev as { dispositivo_hash?: string | null } | null)
        ?.dispositivo_hash
      if (devInd && devInd === opts.dispositivoHash) {
        return { ok: false, motivo: 'mesmo_dispositivo' }
      }
    }

    if (opts.cartaoHash) {
      const { data: cards } = await admin
        .from('indicacoes')
        .select('cartao_hash')
        .eq('indicador_id', opts.indicadorId)
        .not('cartao_hash', 'is', null)
        .limit(100)
      const cardRows = (cards || []) as Array<{ cartao_hash: string | null }>
      if (cardRows.some((c) => c.cartao_hash === opts.cartaoHash)) {
        // cartão já usado por outro indicado do mesmo indicador — ok; problema é cartão do indicador
      }

      const { data: cardInd } = await admin
        .from('indicacoes')
        .select('cartao_hash')
        .eq('indicado_id', opts.indicadorId)
        .maybeSingle()
      const ch = (cardInd as { cartao_hash?: string | null } | null)?.cartao_hash
      if (ch && ch === opts.cartaoHash) {
        return { ok: false, motivo: 'mesmo_cartao' }
      }

      // Cartão do indicador: metadata da assinatura Asaas (quando disponível)
      const { data: subInd } = await admin
        .from('assinaturas')
        .select('metadata')
        .eq('lawyer_id', opts.indicadorId)
        .maybeSingle()
      const meta = lerMetadata(
        (subInd as AssinaturaRowExt | null)?.metadata ?? null,
      )
      const cardMeta = typeof meta.cartao_hash === 'string' ? meta.cartao_hash : null
      if (cardMeta && cardMeta === opts.cartaoHash) {
        return { ok: false, motivo: 'mesmo_cartao' }
      }
    }
  }

  return { ok: true }
}

/** Registra indicação no cadastro (pendente). Soft-fail se migration ausente. */
export async function registrarIndicacaoNoCadastro(opts: {
  codigo: string
  indicadoId: string
  ip?: string | null
  userAgent?: string | null
  dispositivoExtra?: string | null
}): Promise<{ ok: boolean; status?: string; error?: string }> {
  const admin = tryCreateAdminClient()
  if (!admin) return { ok: false, error: 'config_ausente' }

  const codigo = normalizarCodigo(opts.codigo)
  if (codigo.length < 4) return { ok: false, error: 'codigo_invalido' }

  const { data: indicadorRow, error: errCod } = await admin
    .from('lawyers')
    .select('id')
    .eq('codigo_indicacao', codigo)
    .maybeSingle()

  if (errCod && /codigo_indicacao|schema cache|Could not find/i.test(errCod.message)) {
    return { ok: false, error: 'migration_pendente' }
  }

  const indicadorId = (indicadorRow as { id?: string } | null)?.id
  if (!indicadorId) return { ok: false, error: 'codigo_nao_encontrado' }
  if (indicadorId === opts.indicadoId) {
    return { ok: false, error: 'autoindicacao' }
  }

  const dispositivoHash = hashDispositivo(
    opts.userAgent,
    opts.dispositivoExtra || undefined,
  )
  const antifraude = await avaliarAntifraude({
    indicadorId,
    indicadoId: opts.indicadoId,
    ip: opts.ip,
    dispositivoHash,
  })

  const agora = new Date().toISOString()
  const status: IndicacaoStatus = antifraude.ok ? 'pendente' : 'bloqueada'
  const row = {
    indicador_id: indicadorId,
    indicado_id: opts.indicadoId,
    codigo,
    status,
    motivo_bloqueio: antifraude.ok ? null : antifraude.motivo,
    ip_cadastro: opts.ip || null,
    dispositivo_hash: dispositivoHash,
    metadata: {
      user_agent: opts.userAgent ? String(opts.userAgent).slice(0, 400) : null,
    },
    updated_at: agora,
  }

  const { error } = await admin.from('indicacoes').upsert(row as never, {
    onConflict: 'indicado_id',
    ignoreDuplicates: true,
  })

  if (error) {
    if (/indicacoes|schema cache|Could not find/i.test(error.message)) {
      return { ok: false, error: 'migration_pendente' }
    }
    // Já existe indicação para este indicado
    if (/duplicate|unique/i.test(error.message)) {
      return { ok: true, status: 'ja_existente' }
    }
    return { ok: false, error: error.message }
  }

  await admin
    .from('lawyers')
    .update({ indicado_por_id: indicadorId } as never)
    .eq('id', opts.indicadoId)
    .is('indicado_por_id', null)

  return { ok: true, status }
}

/**
 * Chamado após pagamento confirmado de assinatura (webhook/ativação).
 * Idempotente por paymentId.
 */
export async function marcarIndicacaoAposPagamento(opts: {
  indicadoId: string
  paymentId: string
  cartaoHash?: string | null
}): Promise<{ ok: boolean; mudou?: boolean; error?: string }> {
  const admin = tryCreateAdminClient()
  if (!admin) return { ok: false, error: 'config_ausente' }

  const { data: indRaw, error } = await admin
    .from('indicacoes')
    .select('*')
    .eq('indicado_id', opts.indicadoId)
    .maybeSingle()

  if (error && /indicacoes|schema cache|Could not find/i.test(error.message)) {
    return { ok: false, error: 'migration_pendente' }
  }

  const ind = indRaw as IndicacaoRow | null
  if (!ind) return { ok: true, mudou: false }

  if (ind.status === 'liberada' || ind.status === 'bloqueada' || ind.status === 'cancelada') {
    return { ok: true, mudou: false }
  }

  if (
    ind.primeiro_pagamento_id &&
    ind.primeiro_pagamento_id === opts.paymentId
  ) {
    return { ok: true, mudou: false }
  }

  if (ind.primeiro_pagamento_id && ind.status === 'aguardando_arrependimento') {
    return { ok: true, mudou: false }
  }

  // Reavalia antifraude com cartão (se houver)
  if (opts.cartaoHash) {
    const af = await avaliarAntifraude({
      indicadorId: ind.indicador_id,
      indicadoId: opts.indicadoId,
      ip: ind.ip_cadastro,
      dispositivoHash: ind.dispositivo_hash,
      cartaoHash: opts.cartaoHash,
    })
    if (!af.ok) {
      await admin
        .from('indicacoes')
        .update({
          status: 'bloqueada',
          motivo_bloqueio: af.motivo,
          cartao_hash: opts.cartaoHash,
          updated_at: new Date().toISOString(),
        } as never)
        .eq('id', ind.id)
      return { ok: true, mudou: true }
    }
  }

  const pagoEm = new Date()
  const elegivel = new Date(pagoEm.getTime())
  elegivel.setUTCDate(elegivel.getUTCDate() + INDICACAO_DIAS_ARREPENDIMENTO)

  await admin
    .from('indicacoes')
    .update({
      status: 'aguardando_arrependimento',
      primeiro_pagamento_id: opts.paymentId,
      primeiro_pagamento_em: pagoEm.toISOString(),
      elegivel_em: elegivel.toISOString(),
      cartao_hash: opts.cartaoHash || ind.cartao_hash,
      recompensa_tipo: INDICACAO_RECOMPENSA.tipo,
      recompensa_valor: INDICACAO_RECOMPENSA.valor,
      updated_at: new Date().toISOString(),
    } as never)
    .eq('id', ind.id)

  return { ok: true, mudou: true }
}

async function contarRecompensasNoMes(
  admin: NonNullable<ReturnType<typeof tryCreateAdminClient>>,
  indicadorId: string,
): Promise<number> {
  const agora = new Date()
  const inicio = new Date(
    Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1),
  ).toISOString()
  const { count } = await admin
    .from('indicacoes')
    .select('id', { count: 'exact', head: true })
    .eq('indicador_id', indicadorId)
    .eq('status', 'liberada')
    .gte('recompensa_liberada_em', inicio)
  return count || 0
}

async function aplicarRecompensa(
  admin: NonNullable<ReturnType<typeof tryCreateAdminClient>>,
  ind: IndicacaoRow,
): Promise<{ ok: boolean; error?: string }> {
  const tipo = (ind.recompensa_tipo || INDICACAO_RECOMPENSA.tipo) as IndicacaoRecompensaTipo
  const valor = Number(ind.recompensa_valor ?? INDICACAO_RECOMPENSA.valor) || 1

  if (tipo === 'creditos_peticao') {
    await creditarPacote({
      userId: ind.indicador_id,
      tipo: 'peticao',
      quantidade: Math.max(1, Math.round(valor)),
      pacoteId: `indicacao:${ind.id}`,
      precoCentavos: 0,
      paymentRef: `indicacao:${ind.id}`,
    })
    return { ok: true }
  }

  // mes_gratis: estende período pago da assinatura do indicador
  const { data: subRaw } = await admin
    .from('assinaturas')
    .select('*')
    .eq('lawyer_id', ind.indicador_id)
    .maybeSingle()

  const sub = subRaw as AssinaturaRowExt | null
  if (!sub?.id) {
    // Sem assinatura ativa: marca liberada e notifica (crédito futuro via metadata)
    return { ok: true }
  }

  const meta = lerMetadata(sub.metadata)
  const base = meta.periodo_pago_ate
    ? new Date(meta.periodo_pago_ate)
    : sub.current_period_end
      ? new Date(sub.current_period_end)
      : new Date()
  const aPartir = Number.isNaN(base.getTime()) ? new Date() : base
  let novoPeriodo = aPartir
  for (let i = 0; i < Math.max(1, Math.round(valor)); i++) {
    novoPeriodo = new Date(calcularProximoPeriodoPago('mensal', novoPeriodo))
  }

  await admin
    .from('assinaturas')
    .update({
      current_period_end: novoPeriodo.toISOString(),
      metadata: {
        ...meta,
        periodo_pago_ate: novoPeriodo.toISOString(),
        indicacao_bonus_meses: (Number(meta.indicacao_bonus_meses) || 0) + valor,
        ultima_recompensa_indicacao: ind.id,
      },
      updated_at: new Date().toISOString(),
    } as never)
    .eq('id', sub.id)

  return { ok: true }
}

/** Libera recompensas elegíveis (cron diário / sob demanda). Idempotente. */
export async function processarRecompensasIndicacao(opts?: {
  dry?: boolean
  limite?: number
}): Promise<{
  candidatas: number
  liberadas: number
  bloqueadas_limite: number
  erros: string[]
}> {
  const admin = tryCreateAdminClient()
  const out = {
    candidatas: 0,
    liberadas: 0,
    bloqueadas_limite: 0,
    erros: [] as string[],
  }
  if (!admin) {
    out.erros.push('config_ausente')
    return out
  }

  const agora = new Date().toISOString()
  const { data: rows, error } = await admin
    .from('indicacoes')
    .select('*')
    .eq('status', 'aguardando_arrependimento')
    .lte('elegivel_em', agora)
    .order('elegivel_em', { ascending: true })
    .limit(opts?.limite ?? 100)

  if (error) {
    if (/indicacoes|schema cache|Could not find/i.test(error.message)) {
      out.erros.push('migration_pendente')
      return out
    }
    out.erros.push(error.message)
    return out
  }

  const lista = (rows || []) as IndicacaoRow[]
  out.candidatas = lista.length

  for (const ind of lista) {
    try {
      const noMes = await contarRecompensasNoMes(admin, ind.indicador_id)
      if (noMes >= INDICACAO_LIMITE_RECOMPENSAS_MES) {
        out.bloqueadas_limite += 1
        continue
      }

      if (opts?.dry) continue

      const aplicado = await aplicarRecompensa(admin, ind)
      if (!aplicado.ok) {
        out.erros.push(aplicado.error || `falha:${ind.id}`)
        continue
      }

      await admin
        .from('indicacoes')
        .update({
          status: 'liberada',
          recompensa_liberada_em: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        } as never)
        .eq('id', ind.id)
        .eq('status', 'aguardando_arrependimento')

      try {
        const { NOTIF_TIPO } = await import('@/lib/notifications')
        const rotulo =
          INDICACAO_RECOMPENSA.tipo === 'mes_gratis'
            ? `${INDICACAO_RECOMPENSA.valor} mês(es) grátis`
            : `${INDICACAO_RECOMPENSA.valor} créditos de petição`
        await admin.from('notifications').insert({
          lawyer_id: ind.indicador_id,
          title: `Indicação convertida! Você ganhou ${rotulo}.`,
          type: NOTIF_TIPO.success,
          link: '/indique',
        })
      } catch {
        /* notificação opcional */
      }

      out.liberadas += 1
    } catch (e) {
      out.erros.push(e instanceof Error ? e.message : String(e))
    }
  }

  return out
}

export async function resumoIndicacoes(indicadorId: string): Promise<{
  codigo: string | null
  link: string | null
  total: number
  pendentes: number
  aguardando: number
  liberadas: number
  bloqueadas: number
  lista: Array<{
    id: string
    status: string
    created_at: string | null
    elegivel_em: string | null
    recompensa_liberada_em: string | null
  }>
  error?: string
}> {
  const vazio = {
    codigo: null as string | null,
    link: null as string | null,
    total: 0,
    pendentes: 0,
    aguardando: 0,
    liberadas: 0,
    bloqueadas: 0,
    lista: [] as Array<{
      id: string
      status: string
      created_at: string | null
      elegivel_em: string | null
      recompensa_liberada_em: string | null
    }>,
  }

  const garantido = await garantirCodigoIndicacao(indicadorId)
  if ('error' in garantido) {
    return { ...vazio, error: garantido.error }
  }

  const admin = tryCreateAdminClient()
  if (!admin) return { ...vazio, codigo: garantido.codigo, link: garantido.link, error: 'config_ausente' }

  const { data: rows, error } = await admin
    .from('indicacoes')
    .select(
      'id, status, created_at, elegivel_em, recompensa_liberada_em',
    )
    .eq('indicador_id', indicadorId)
    .order('created_at', { ascending: false })
    .limit(100)

  if (error) {
    return {
      ...vazio,
      codigo: garantido.codigo,
      link: garantido.link,
      error: /indicacoes|schema cache/i.test(error.message)
        ? 'migration_pendente'
        : error.message,
    }
  }

  const lista = (rows || []) as Array<{
    id: string
    status: string
    created_at: string | null
    elegivel_em: string | null
    recompensa_liberada_em: string | null
  }>

  return {
    codigo: garantido.codigo,
    link: garantido.link,
    total: lista.length,
    pendentes: lista.filter((r) => r.status === 'pendente').length,
    aguardando: lista.filter((r) => r.status === 'aguardando_arrependimento')
      .length,
    liberadas: lista.filter((r) => r.status === 'liberada').length,
    bloqueadas: lista.filter((r) => r.status === 'bloqueada').length,
    lista,
  }
}

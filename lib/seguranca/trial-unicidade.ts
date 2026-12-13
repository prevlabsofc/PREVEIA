/**
 * 1 período de teste por CPF, OAB, CNPJ e dispositivo + limite IP/dia (SEC-2).
 */

import { createHash } from 'crypto'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { TRIAL_CONTAS_POR_IP_DIA } from '@/lib/seguranca/constantes'
import { registrarSegurancaEvento } from '@/lib/seguranca/eventos'

export type TrialIdentidadeTipo = 'cpf' | 'oab' | 'cnpj' | 'dispositivo' | 'ip_dia'

function soDigitos(v: string): string {
  return String(v || '').replace(/\D/g, '')
}

export function hashIdentidade(tipo: TrialIdentidadeTipo, valor: string): string {
  const norm =
    tipo === 'oab'
      ? String(valor || '')
          .trim()
          .toUpperCase()
          .replace(/\s+/g, '')
      : tipo === 'dispositivo'
        ? String(valor || '').trim().toLowerCase()
        : tipo === 'ip_dia'
          ? String(valor || '').trim()
          : soDigitos(valor)

  return createHash('sha256')
    .update(`${tipo}:${norm}`)
    .digest('hex')
    .slice(0, 64)
}

export async function checarOuRegistrarTrialIdentidade(opts: {
  tipo: TrialIdentidadeTipo
  valor: string
  userId: string
  apenasChecar?: boolean
  ip?: string | null
}): Promise<{ ok: boolean; codigo?: string; message?: string }> {
  const valor = String(opts.valor || '').trim()
  if (!valor) return { ok: true }

  if (opts.tipo === 'cpf' && soDigitos(valor).length !== 11) return { ok: true }
  if (opts.tipo === 'cnpj' && soDigitos(valor).length !== 14) return { ok: true }

  const admin = tryCreateAdminClient()
  if (!admin) return { ok: true }

  const valorHash = hashIdentidade(opts.tipo, valor)

  const { data: existente } = await admin
    .from('trial_identidades')
    .select('user_id')
    .eq('tipo', opts.tipo)
    .eq('valor_hash', valorHash)
    .maybeSingle()

  if (existente) {
    if (existente.user_id === opts.userId) return { ok: true }
    void registrarSegurancaEvento({
      tipo: 'trial_bloqueio',
      severidade: 'alto',
      ip: opts.ip,
      userId: opts.userId,
      detalhe: { tipo: opts.tipo, motivo: 'ja_usado' },
    })
    return {
      ok: false,
      codigo: 'trial_identidade_usada',
      message: `Já existe um período de teste vinculado a este ${opts.tipo.toUpperCase()}.`,
    }
  }

  if (opts.apenasChecar) return { ok: true }

  const { error } = await admin.from('trial_identidades').insert({
    tipo: opts.tipo,
    valor_hash: valorHash,
    user_id: opts.userId,
  })

  if (error) {
    if (/unique|duplicate/i.test(error.message)) {
      return {
        ok: false,
        codigo: 'trial_identidade_usada',
        message: `Já existe um período de teste vinculado a este ${opts.tipo.toUpperCase()}.`,
      }
    }
    console.warn('[trial-unicidade]', error.message)
  }
  return { ok: true }
}

/** Limite de contas trial por IP por dia UTC. */
export async function checarLimiteTrialIpDia(opts: {
  ip: string
  userId: string
}): Promise<{ ok: boolean; usados: number; limite: number }> {
  const limite = TRIAL_CONTAS_POR_IP_DIA
  const ip = (opts.ip || 'unknown').slice(0, 64)
  if (ip === 'unknown' || ip === '127.0.0.1' || ip === '::1') {
    return { ok: true, usados: 0, limite }
  }

  const admin = tryCreateAdminClient()
  if (!admin) return { ok: true, usados: 0, limite }

  const dia = new Date().toISOString().slice(0, 10)
  const valor = `${ip}|${dia}`
  const valorHash = hashIdentidade('ip_dia', valor)

  // Conta quantos hashes ip_dia distintos... na prática cada insert é 1 conta.
  // Contamos inserts do dia via prefixo no detalhe: usamos valor_hash único por (ip, dia, user)
  // Aqui: limite = N users distintos com tipo ip_dia no mesmo IP no dia.
  // Simplificação: valor_hash = hash(ip|dia|userId) e contamos por ip+dia via like — melhor:
  // registrar tipo ip_dia com hash(ip|dia|userId) e contar rows do dia.

  const prefixHash = createHash('sha256')
    .update(`ip_dia_prefix:${ip}|${dia}`)
    .digest('hex')
    .slice(0, 16)

  // Busca por created_at do dia + tipo (não dá para filtrar hash parcial).
  const inicio = `${dia}T00:00:00.000Z`
  const fim = `${dia}T23:59:59.999Z`

  const { data: rows } = await admin
    .from('trial_identidades')
    .select('id, user_id, valor_hash')
    .eq('tipo', 'ip_dia')
    .gte('created_at', inicio)
    .lte('created_at', fim)

  // Filtra os do mesmo IP: valor_hash começa... não temos prefixo.
  // Em vez disso, usamos valor_hash = hash(ip|dia) único por IP/dia e contagem
  // em coluna — fallback: reutilizar trial_signup_ips + reforço.

  const doIp = (rows || []).filter((r) => {
    // Registramos hash(ip|dia|userId) — verificamos se bate com este IP
    const esperado = hashIdentidade('ip_dia', `${ip}|${dia}|${r.user_id}`)
    return r.valor_hash === esperado
  })

  const usados = doIp.length
  const ja = doIp.some((r) => r.user_id === opts.userId)
  if (ja) return { ok: true, usados, limite }
  if (usados >= limite) {
    void registrarSegurancaEvento({
      tipo: 'trial_bloqueio',
      severidade: 'alto',
      ip,
      userId: opts.userId,
      detalhe: { tipo: 'ip_dia', usados, limite },
    })
    return { ok: false, usados, limite }
  }

  const userHash = hashIdentidade('ip_dia', `${ip}|${dia}|${opts.userId}`)
  // evita unused var warning for prefixHash in production path
  void prefixHash
  void valorHash

  await admin.from('trial_identidades').insert({
    tipo: 'ip_dia',
    valor_hash: userHash,
    user_id: opts.userId,
  })

  return { ok: true, usados: usados + 1, limite }
}

/** Registra CPF/OAB/CNPJ/dispositivo de uma vez no trial. */
export async function registrarIdentidadesTrial(opts: {
  userId: string
  cpf?: string | null
  oab?: string | null
  cnpj?: string | null
  dispositivoHash?: string | null
  ip?: string | null
}): Promise<{ ok: boolean; codigo?: string; message?: string }> {
  const checks: Array<{ tipo: TrialIdentidadeTipo; valor: string }> = []
  if (opts.cpf) checks.push({ tipo: 'cpf', valor: opts.cpf })
  if (opts.oab) checks.push({ tipo: 'oab', valor: opts.oab })
  if (opts.cnpj) checks.push({ tipo: 'cnpj', valor: opts.cnpj })
  if (opts.dispositivoHash) {
    checks.push({ tipo: 'dispositivo', valor: opts.dispositivoHash })
  }

  for (const c of checks) {
    const r = await checarOuRegistrarTrialIdentidade({
      tipo: c.tipo,
      valor: c.valor,
      userId: opts.userId,
      ip: opts.ip,
    })
    if (!r.ok) return r
  }

  if (opts.ip) {
    const ipDia = await checarLimiteTrialIpDia({
      ip: opts.ip,
      userId: opts.userId,
    })
    if (!ipDia.ok) {
      return {
        ok: false,
        codigo: 'trial_ip_dia',
        message: `Limite de contas de teste neste IP hoje (${ipDia.limite}).`,
      }
    }
  }

  return { ok: true }
}

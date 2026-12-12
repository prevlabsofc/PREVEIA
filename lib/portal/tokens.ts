import { createHash, randomBytes, timingSafeEqual } from 'crypto'
import { mascararCpf } from '@/lib/permissions/cargos'
import {
  PORTAL_VALIDADE_DIAS,
  type SnapshotPortal,
  type StatusPortalLink,
} from '@/lib/portal/shared'

export type { SnapshotPortal, StatusPortalLink }
export {
  PORTAL_VALIDADE_DIAS,
  PORTAL_LGPD_VERSAO,
  PORTAL_LGPD_TEXTO_CURTO,
  PORTAL_ETAPAS_PADRAO,
  PORTAL_CHECKLIST_PADRAO,
  urlPublicaPortal,
  telefoneParaWaMe,
} from '@/lib/portal/shared'

const TOKEN_HEX = /^[a-f0-9]{64}$/i

/** Token criptograficamente aleatório (32 bytes → 64 hex). */
export function gerarTokenPortal(): string {
  return randomBytes(32).toString('hex')
}

export function hashTokenPortal(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

export function tokenFormatoValido(token: string): boolean {
  return TOKEN_HEX.test(token)
}

export function tokensIguais(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, 'utf8')
    const bb = Buffer.from(b, 'utf8')
    if (ba.length !== bb.length) return false
    return timingSafeEqual(ba, bb)
  } catch {
    return false
  }
}

export function expiresEmDias(dias = PORTAL_VALIDADE_DIAS): string {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString()
}

export function estaExpirado(expiresAt: string | null | undefined): boolean {
  if (!expiresAt) return false
  return new Date(expiresAt).getTime() < Date.now()
}

export async function atrasoUniforme(ms = 80): Promise<void> {
  await new Promise((r) => setTimeout(r, ms))
}

export function ipDaRequisicao(req: Request): string | null {
  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) {
    const primeiro = forwarded.split(',')[0]?.trim()
    if (primeiro) return primeiro.slice(0, 64)
  }
  const real = req.headers.get('x-real-ip')?.trim()
  if (real) return real.slice(0, 64)
  return null
}

export function userAgentDaRequisicao(req: Request): string | null {
  const ua = req.headers.get('user-agent')
  if (!ua) return null
  return ua.slice(0, 512)
}

export type ClienteParaPortal = {
  id: string
  name?: string | null
  cpf?: string | null
  birth_date?: string | null
  email?: string | null
  phone?: string | null
  whatsapp?: string | null
  zone?: string | null
}

export function montarSnapshotPortal(
  cliente: ClienteParaPortal,
  meta: {
    escritorioNome?: string | null
    escritorioLogoUrl?: string | null
    advogadoNome?: string | null
  },
): SnapshotPortal {
  const cpfDigits = String(cliente.cpf || '').replace(/\D/g, '')
  return {
    cliente_id: String(cliente.id),
    nome: cliente.name?.trim() || null,
    cpf_mascarado: mascararCpf(cliente.cpf),
    tem_cpf: cpfDigits.length >= 4,
    tem_nascimento: Boolean(String(cliente.birth_date || '').trim()),
    email: cliente.email?.trim() || null,
    telefone: (cliente.whatsapp || cliente.phone)?.trim() || null,
    escritorio_nome: meta.escritorioNome?.trim() || null,
    escritorio_logo_url: meta.escritorioLogoUrl?.trim() || null,
    advogado_nome: meta.advogadoNome?.trim() || null,
    gerado_em: new Date().toISOString(),
  }
}

/** Últimos 4 dígitos do CPF (somente números). */
export function cpfUltimos4(cpf: string | null | undefined): string | null {
  const digits = String(cpf || '').replace(/\D/g, '')
  if (digits.length < 4) return null
  return digits.slice(-4)
}

/** Normaliza data de nascimento para YYYY-MM-DD. */
export function normalizarDataNascimento(
  valor: string | null | undefined,
): string | null {
  if (!valor) return null
  const raw = String(valor).trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10)
  const br = raw.match(/^(\d{2})[\/\-.](\d{2})[\/\-.](\d{4})$/)
  if (br) return `${br[3]}-${br[2]}-${br[1]}`
  return null
}

export function confirmarIdentidade(opts: {
  cpfCliente: string | null | undefined
  birthDateCliente: string | null | undefined
  cpf4?: string | null
  birthDate?: string | null
}): { ok: true; method: 'cpf4' | 'birth_date' } | { ok: false } {
  const cpf4Input = String(opts.cpf4 || '')
    .replace(/\D/g, '')
    .slice(-4)
  const esperado4 = cpfUltimos4(opts.cpfCliente)
  if (cpf4Input.length === 4 && esperado4 && cpf4Input === esperado4) {
    return { ok: true, method: 'cpf4' }
  }

  const informado = normalizarDataNascimento(opts.birthDate)
  const esperado = normalizarDataNascimento(opts.birthDateCliente)
  if (informado && esperado && informado === esperado) {
    return { ok: true, method: 'birth_date' }
  }

  return { ok: false }
}

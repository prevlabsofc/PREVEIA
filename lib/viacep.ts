import { mascaraCEP } from '@/lib/formatar-endereco'

export type EnderecoViaCep = {
  cep: string
  logradouro: string
  bairro: string
  cidade: string
  uf: string
  complemento?: string
}

export type BuscarCepOk = { ok: true; data: EnderecoViaCep }
export type BuscarCepFail = {
  ok: false
  reason: 'invalid' | 'not_found' | 'network' | 'timeout' | 'aborted'
}
export type BuscarCepResult = BuscarCepOk | BuscarCepFail

const TIMEOUT_MS_DEFAULT = 6000

function soDigitosCep(cepRaw: string): string {
  return String(cepRaw || '').replace(/\D/g, '').slice(0, 8)
}

function mapViaCep(data: Record<string, unknown>, digits: string): EnderecoViaCep | null {
  if (!data || data.erro === true || data.erro === 'true') return null
  const cidade = String(data.localidade || '').trim()
  const uf = String(data.uf || '')
    .trim()
    .toUpperCase()
  if (!cidade && !uf) return null
  return {
    cep: mascaraCEP(digits),
    logradouro: String(data.logradouro || '').trim(),
    bairro: String(data.bairro || '').trim(),
    cidade,
    uf,
    complemento: String(data.complemento || '').trim() || undefined,
  }
}

function mapBrasilApi(data: Record<string, unknown>, digits: string): EnderecoViaCep | null {
  const cidade = String(data.city || '').trim()
  const uf = String(data.state || '')
    .trim()
    .toUpperCase()
  if (!cidade && !uf) return null
  return {
    cep: mascaraCEP(digits),
    logradouro: String(data.street || '').trim(),
    bairro: String(data.neighborhood || '').trim(),
    cidade,
    uf,
  }
}

async function fetchJson(
  url: string,
  signal: AbortSignal,
): Promise<{ status: number; data: Record<string, unknown> } | 'aborted' | 'error'> {
  try {
    const res = await fetch(url, { signal })
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
    return { status: res.status, data }
  } catch {
    if (signal.aborted) return 'aborted'
    return 'error'
  }
}

/**
 * Busca endereço por CEP: ViaCEP → fallback BrasilAPI.
 * Timeout padrão 6s. Respeita AbortSignal (cancela e retorna aborted).
 */
export async function buscarEnderecoPorCep(
  cepRaw: string,
  opts?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<BuscarCepResult> {
  const digits = soDigitosCep(cepRaw)
  if (digits.length !== 8) return { ok: false, reason: 'invalid' }

  const timeoutMs = opts?.timeoutMs ?? TIMEOUT_MS_DEFAULT
  const external = opts?.signal
  const controller = new AbortController()
  const onExternalAbort = () => controller.abort()
  if (external) {
    if (external.aborted) return { ok: false, reason: 'aborted' }
    external.addEventListener('abort', onExternalAbort, { once: true })
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  const failAbortOrTimeout = (): BuscarCepFail => ({
    ok: false,
    reason: external?.aborted ? 'aborted' : 'timeout',
  })

  try {
    // 1) ViaCEP
    const via = await fetchJson(
      `https://viacep.com.br/ws/${digits}/json/`,
      controller.signal,
    )
    if (via === 'aborted') return failAbortOrTimeout()
    if (via !== 'error') {
      const mapped = mapViaCep(via.data, digits)
      if (mapped) return { ok: true, data: mapped }
      // { erro: true } ou corpo vazio → tenta BrasilAPI (pode ser not_found)
    }

    // 2) BrasilAPI
    const br = await fetchJson(
      `https://brasilapi.com.br/api/cep/v2/${digits}`,
      controller.signal,
    )
    if (br === 'aborted') return failAbortOrTimeout()
    if (br === 'error') return { ok: false, reason: 'network' }
    if (br.status === 404) return { ok: false, reason: 'not_found' }
    const mapped = mapBrasilApi(br.data, digits)
    if (mapped) return { ok: true, data: mapped }
    return { ok: false, reason: 'not_found' }
  } finally {
    clearTimeout(timer)
    if (external) external.removeEventListener('abort', onExternalAbort)
  }
}

/** Busca endereço no ViaCEP (+ fallback BrasilAPI). Retorna null se inválido/não encontrado/falha. */
export async function buscarEnderecoViaCep(
  cepRaw: string,
  opts?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<EnderecoViaCep | null> {
  const r = await buscarEnderecoPorCep(cepRaw, opts)
  return r.ok ? r.data : null
}

/** Normaliza CEP para só dígitos (máx. 8). */
export function normalizarCepDigitos(cepRaw: string): string {
  return soDigitosCep(cepRaw)
}

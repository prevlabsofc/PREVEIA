/**
 * Wrapper único de fetch para rotas /api — timeout + classificação Marple.
 */

import { emitirAvisoErro } from '@/lib/erros/bus'
import {
  classificarErroHttp,
  classificarErroRede,
} from '@/lib/erros/classificar'
import { obterVersaoApp } from '@/lib/erros/contexto'
import { registrarErroAutomatico } from '@/lib/erros/registrar'
import {
  MarpleErro,
  TIMEOUT_LONGO_MS,
  TIMEOUT_PADRAO_MS,
  type RelatorioErro,
} from '@/lib/erros/tipos'

export type ApiFetchOptions = RequestInit & {
  /** Default 30s; use longRunning ou timeoutMs para geração/IA. */
  timeoutMs?: number
  /** 120s — geração de documento / IA. */
  longRunning?: boolean
  /** Default true: emite aviso padronizado. */
  avisar?: boolean
  /** Callback do botão "Tentar de novo". */
  onRetry?: () => void
  /** Não registra automaticamente no servidor. */
  semRegistroAuto?: boolean
}

function resolverUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.toString()
  return input.url
}

function deveAvisarStatus(status: number): boolean {
  return (
    status === 401 ||
    status === 403 ||
    status === 404 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  )
}

function ehLimiteDePlano(body: unknown): boolean {
  if (!body || typeof body !== 'object') return false
  const o = body as Record<string, unknown>
  const code = String(o.code || o.codigo || '')
  return (
    code === 'PLAN_LIMIT_REACHED' ||
    code === 'CHAT_LIMIT_REACHED' ||
    code === 'cota_esgotada' ||
    code === 'trial_expirado' ||
    code === 'espaco_cheio'
  )
}

async function processarRelatorio(
  relatorio: RelatorioErro,
  opts: {
    avisar: boolean
    onRetry?: () => void
    semRegistroAuto?: boolean
  },
): Promise<void> {
  void obterVersaoApp().then((v) => {
    if (v) relatorio.versaoApp = v
  })

  if (!opts.semRegistroAuto) {
    void registrarErroAutomatico(relatorio)
  }

  if (opts.avisar) {
    emitirAvisoErro({
      relatorio,
      modo: 'toast',
      onRetry: opts.onRetry,
    })
  }
}

/**
 * fetch com timeout e classificação. Em rede/timeout: lança MarpleErro.
 * Em HTTP 401/403/404/5xx: emite aviso e devolve a Response (caller pode ler o body).
 */
export async function apiFetch(
  input: RequestInfo | URL,
  init: ApiFetchOptions = {},
): Promise<Response> {
  const {
    timeoutMs,
    longRunning,
    avisar = true,
    onRetry,
    semRegistroAuto,
    ...rest
  } = init

  const ms = timeoutMs ?? (longRunning ? TIMEOUT_LONGO_MS : TIMEOUT_PADRAO_MS)
  const url = resolverUrl(input)
  const metodo = (rest.method || 'GET').toUpperCase()

  const controller = new AbortController()
  const signalExterno = rest.signal
  let timedOut = false

  const onAbortExterno = () => controller.abort()
  if (signalExterno) {
    if (signalExterno.aborted) controller.abort()
    else signalExterno.addEventListener('abort', onAbortExterno, { once: true })
  }

  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, ms)

  try {
    const res = await fetch(input, {
      ...rest,
      credentials: rest.credentials ?? 'include',
      signal: controller.signal,
    })

    if (!res.ok && deveAvisarStatus(res.status)) {
      let mensagem: string | undefined
      let bodyJson: unknown
      try {
        const clone = res.clone()
        const ct = clone.headers.get('content-type') || ''
        if (ct.includes('application/json')) {
          bodyJson = await clone.json()
          const body = bodyJson as { error?: string; message?: string }
          mensagem = body.error || body.message
        } else {
          mensagem = (await clone.text()).slice(0, 200)
        }
      } catch {
        mensagem = `HTTP ${res.status}`
      }

      // Limite de plano tem UI própria — não misturar com aviso MRP.
      if (!ehLimiteDePlano(bodyJson)) {
        const relatorio = classificarErroHttp(res.status, {
          mensagem,
          rotaApi: url,
          metodo,
        })
        await processarRelatorio(relatorio, { avisar, onRetry, semRegistroAuto })
      }
    }

    return res
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : typeof err === 'string' ? err : 'fetch failed'
    const name = err instanceof Error ? err.name : ''

    // Abort externo (cancelar geração) — não é erro Marple.
    if (!timedOut && (name === 'AbortError' || /aborted/i.test(msg))) {
      throw err instanceof Error ? err : new DOMException(msg, 'AbortError')
    }

    const relatorio = classificarErroRede({
      mensagem: timedOut ? `timeout after ${ms}ms: ${msg}` : msg,
      rotaApi: url,
      metodo,
      timeout: timedOut,
    })

    await processarRelatorio(relatorio, { avisar, onRetry, semRegistroAuto })
    throw new MarpleErro(relatorio)
  } finally {
    clearTimeout(timer)
    if (signalExterno) {
      signalExterno.removeEventListener('abort', onAbortExterno)
    }
  }
}

/** Classifica um Response já obtido (ex.: fetch legado) e emite aviso se aplicável. */
export async function avisarSeErroHttp(
  res: Response,
  opts?: {
    rotaApi?: string
    metodo?: string
    onRetry?: () => void
    avisar?: boolean
  },
): Promise<RelatorioErro | null> {
  if (res.ok || !deveAvisarStatus(res.status)) return null
  let mensagem: string | undefined
  try {
    const clone = res.clone()
    const ct = clone.headers.get('content-type') || ''
    if (ct.includes('application/json')) {
      const body = (await clone.json()) as { error?: string; message?: string }
      mensagem = body.error || body.message
    }
  } catch {
    /* ignore */
  }
  const relatorio = classificarErroHttp(res.status, {
    mensagem,
    rotaApi: opts?.rotaApi || res.url,
    metodo: opts?.metodo,
  })
  await processarRelatorio(relatorio, {
    avisar: opts?.avisar !== false,
    onRetry: opts?.onRetry,
  })
  return relatorio
}

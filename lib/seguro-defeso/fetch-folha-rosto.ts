/**
 * Fetch resiliente da folha de rosto (cliente).
 * Timeout + 1 retry em 502/503/504; nunca deixa spinner eterno.
 */

export type ErroFolhaRosto = {
  erro: string
  codigo: string
  status: number
}

export type ResultadoFetchFolhaDocx = {
  blob: Blob
  fileName: string
}

const TIMEOUT_MS = 60_000
const RETRY_STATUSES = new Set([502, 503, 504])

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function lerErroJson(res: Response): Promise<ErroFolhaRosto> {
  const fallback: ErroFolhaRosto = {
    erro: `Não foi possível gerar a folha de rosto agora (HTTP ${res.status}).`,
    codigo: `HTTP_${res.status}`,
    status: res.status,
  }
  try {
    const data = (await res.json()) as {
      erro?: string
      error?: string
      codigo?: string
      code?: string
    }
    return {
      erro:
        String(data.erro || data.error || '').trim() || fallback.erro,
      codigo: String(data.codigo || data.code || '').trim() || fallback.codigo,
      status: res.status,
    }
  } catch {
    return fallback
  }
}

/**
 * POST /api/seguro-defeso/folha-rosto com AbortController (~60s) e
 * 1 retry automático em 502/503/504 (backoff curto).
 */
export async function fetchFolhaRostoDocx(opts: {
  formData: Record<string, string>
  documentId?: string | null
  /** Se true, pede só JSON de prévia (não download). */
  previewOnly?: boolean
}): Promise<ResultadoFetchFolhaDocx> {
  const body = JSON.stringify({
    formData: opts.formData,
    previewOnly: false,
    documentId: opts.documentId || undefined,
  })

  let ultimoErro: ErroFolhaRosto | null = null

  for (let tentativa = 0; tentativa < 2; tentativa += 1) {
    const ac = new AbortController()
    const timer = window.setTimeout(() => ac.abort(), TIMEOUT_MS)
    try {
      const res = await fetch('/api/seguro-defeso/folha-rosto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: ac.signal,
      })

      if (!res.ok) {
        const err = await lerErroJson(res)
        ultimoErro = err
        if (RETRY_STATUSES.has(res.status) && tentativa === 0) {
          await sleep(600 + Math.floor(Math.random() * 400))
          continue
        }
        throw new Error(err.erro)
      }

      const blob = await res.blob()
      const fileName =
        res.headers
          .get('Content-Disposition')
          ?.match(/filename="([^"]+)"/)?.[1] || 'Folha_de_Rosto.docx'
      return { blob, fileName }
    } catch (e: unknown) {
      if (e instanceof Error && e.name === 'AbortError') {
        ultimoErro = {
          erro: 'Tempo esgotado ao gerar a folha de rosto. Tente de novo.',
          codigo: 'TIMEOUT',
          status: 408,
        }
        if (tentativa === 0) {
          await sleep(500)
          continue
        }
        throw new Error(ultimoErro.erro)
      }
      if (e instanceof TypeError) {
        // Failed to fetch / ERR_CONNECTION_CLOSED
        ultimoErro = {
          erro: 'Não foi possível gerar a folha de rosto agora. Tentar de novo',
          codigo: 'NETWORK',
          status: 0,
        }
        if (tentativa === 0) {
          await sleep(700)
          continue
        }
        throw new Error(ultimoErro.erro)
      }
      throw e instanceof Error
        ? e
        : new Error(
            ultimoErro?.erro ||
              'Não foi possível gerar a folha de rosto agora. Tentar de novo',
          )
    } finally {
      window.clearTimeout(timer)
    }
  }

  throw new Error(
    ultimoErro?.erro ||
      'Não foi possível gerar a folha de rosto agora. Tentar de novo',
  )
}

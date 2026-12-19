import type { SupabaseClient } from '@supabase/supabase-js'
import {
  BUCKET_ANEXOS,
  kindDeArquivo,
  mimeEfetivo,
  type AnexoContexto,
  type AnexoMeta,
} from '@/lib/anexos/types'
import {
  comprimirImagemNoNavegador,
  otimizarPdfSePossivel,
} from '@/lib/anexos/compress-image'
import { validarArquivo } from '@/lib/anexos/validate'
import {
  HREF_COMPRAR_ESPACO,
  HREF_GERENCIAR_ARMAZENAMENTO,
  MSG_ESPACO_CHEIO,
} from '@/lib/armazenamento/tipos'
import { apiFetch } from '@/lib/erros'

function sanitizeNome(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w.\-]+/g, '_')
    .slice(0, 120)
}

export function montarPathAnexo(opts: {
  officeId: string
  contexto: AnexoContexto
  refId: string
  fileName: string
}): string {
  const id =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  return `${opts.officeId}/${opts.contexto}/${opts.refId}/${id}-${sanitizeNome(opts.fileName)}`
}

export type UploadProgressCb = (pct: number) => void

export class EspacoCheioError extends Error {
  codigo = 'espaco_cheio' as const
  hrefGerenciar = HREF_GERENCIAR_ARMAZENAMENTO
  hrefComprar = HREF_COMPRAR_ESPACO
  constructor(message = MSG_ESPACO_CHEIO) {
    super(message)
    this.name = 'EspacoCheioError'
  }
}

async function checarEspacoNoServidor(file: File): Promise<void> {
  const res = await apiFetch('/api/armazenamento/checar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: file.name,
      size: file.size,
      mime: file.type,
    }),
  })
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean
    codigo?: string
    error?: string
    message?: string
  }
  if (res.status === 404 || res.status === 501) {
    // Rota/migration ainda não disponível: não bloqueia o upload legado.
    return
  }
  if (!res.ok || json.ok === false) {
    const body = json as Record<string, unknown>
    if (
      body.code === 'PLAN_LIMIT_REACHED' ||
      json.codigo === 'espaco_cheio' ||
      json.codigo === 'cota_pdf' ||
      json.codigo === 'cota_imagem'
    ) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('marple:limite-plano', {
            detail: {
              ...body,
              codigo: json.codigo || 'espaco_cheio',
              recurso:
                body.recurso ||
                (json.codigo === 'cota_pdf'
                  ? 'pdfs'
                  : json.codigo === 'cota_imagem'
                    ? 'imagens'
                    : 'armazenamento'),
            },
          }),
        )
      }
      throw new EspacoCheioError(json.message || json.error || MSG_ESPACO_CHEIO)
    }
    throw new Error(json.message || json.error || 'Não foi possível validar o espaço.')
  }
}

async function confirmarNoServidor(opts: {
  path: string
  nome: string
  mime: string
  size: number
  contexto: AnexoContexto
}): Promise<void> {
  try {
    await apiFetch('/api/armazenamento/confirmar', {
      avisar: false,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: opts.path,
        nome: opts.nome,
        mime: opts.mime,
        size: opts.size,
        contexto: opts.contexto,
        bucket: BUCKET_ANEXOS,
      }),
    })
  } catch {
    // Contagem eventual — upload já concluído no Storage.
  }
}

/**
 * Valida, comprime (imagem), checa espaço no servidor e envia ao Storage.
 * Links sempre assinados (temporários).
 */
export async function uploadAnexo(opts: {
  supabase: SupabaseClient
  file: File
  officeId: string
  contexto: AnexoContexto
  refId: string
  onProgress?: UploadProgressCb
}): Promise<AnexoMeta> {
  const v = validarArquivo(opts.file)
  if (!v.ok) throw new Error(v.erro)

  opts.onProgress?.(5)
  let file = opts.file
  if (v.kind === 'image') {
    file = await comprimirImagemNoNavegador(opts.file)
  } else if (v.kind === 'pdf') {
    file = await otimizarPdfSePossivel(opts.file)
  }
  opts.onProgress?.(20)

  await checarEspacoNoServidor(file)
  opts.onProgress?.(30)

  const path = montarPathAnexo({
    officeId: opts.officeId,
    contexto: opts.contexto,
    refId: opts.refId,
    fileName: file.name,
  })
  const mime = mimeEfetivo(file)

  opts.onProgress?.(40)
  const { error } = await opts.supabase.storage.from(BUCKET_ANEXOS).upload(path, file, {
    contentType: mime,
    upsert: false,
  })
  if (error) throw new Error(error.message || 'Falha no upload')
  opts.onProgress?.(85)

  await confirmarNoServidor({
    path,
    nome: file.name,
    mime,
    size: file.size,
    contexto: opts.contexto,
  })

  const { data: signed } = await opts.supabase.storage
    .from(BUCKET_ANEXOS)
    .createSignedUrl(path, 60 * 60)

  opts.onProgress?.(100)

  const kind = kindDeArquivo(file)
  try {
    const { trackEvent } = await import('@/lib/analytics/client')
    trackEvent('anexo_enviado', {
      tipo: kind || mime.split('/')[0] || 'arquivo',
      tamanho: file.size,
    })
  } catch {
    /* analytics opcional */
  }

  return {
    id: path.split('/').pop() || path,
    name: file.name,
    mime,
    size: file.size,
    path,
    kind,
    url: signed?.signedUrl || null,
  }
}

export async function urlAssinadaAnexo(
  supabase: SupabaseClient,
  path: string,
  expiresIn = 3600,
): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(BUCKET_ANEXOS)
    .createSignedUrl(path, expiresIn)
  if (error) return null
  return data?.signedUrl || null
}

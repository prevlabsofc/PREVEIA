'use client'

import { useCallback, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { previewDataUrl } from '@/lib/anexos/compress-image'
import { EspacoCheioError, uploadAnexo } from '@/lib/anexos/upload'
import { filtrarArquivosValidos } from '@/lib/anexos/validate'
import {
  ANEXO_MAX_ARQUIVOS,
  ANEXO_UPLOAD_PARALELO,
  formatarTamanho,
  kindDeArquivo,
  mimeEfetivo,
  type AnexoContexto,
  type AnexoMeta,
  type PendingAttachment,
} from '@/lib/anexos/types'

function localId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `a-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const runners = Array.from(
    { length: Math.min(concurrency, items.length) || 0 },
    async () => {
      while (next < items.length) {
        const i = next
        next += 1
        out[i] = await worker(items[i], i)
      }
    },
  )
  await Promise.all(runners)
  return out
}

export type UploadAllResult = {
  uploaded: AnexoMeta[]
  falhas: Array<{ localId: string; name: string; erro: string }>
  avisos: string[]
}

export function useFileAttachments(opts?: { maxJaTem?: number }) {
  const [pending, setPending] = useState<PendingAttachment[]>([])
  const [erros, setErros] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  const pendingRef = useRef(pending)
  pendingRef.current = pending

  const limparErros = useCallback(() => setErros([]), [])

  const addFiles = useCallback(async (files: File[]) => {
    const atual = pendingRef.current
    const bytesJaTem = atual.reduce((s, p) => s + p.size, 0)
    const { aceitos, erros: errs } = filtrarArquivosValidos(
      files,
      atual.length,
      bytesJaTem,
    )
    if (errs.length) setErros(errs)
    if (!aceitos.length) return

    const novos: PendingAttachment[] = []
    for (const file of aceitos) {
      const preview = await previewDataUrl(file)
      novos.push({
        localId: localId(),
        file,
        name: file.name,
        mime: mimeEfetivo(file),
        size: file.size,
        kind: kindDeArquivo(file),
        previewUrl: preview,
        progress: 0,
        status: 'pending',
      })
    }
    setPending((prev) => [...prev, ...novos].slice(0, ANEXO_MAX_ARQUIVOS))
  }, [])

  const remove = useCallback((id: string) => {
    setPending((prev) => prev.filter((p) => p.localId !== id))
  }, [])

  const clear = useCallback(() => setPending([]), [])

  const openPicker = useCallback(() => {
    inputRef.current?.click()
  }, [])

  const uploadAll = useCallback(
    async (params: {
      supabase: SupabaseClient
      officeId: string
      contexto: AnexoContexto
      refId: string
      /** Bytes restantes na cota de espaço (se conhecido). */
      espacoRestanteBytes?: number | null
    }): Promise<UploadAllResult> => {
      const snapshot = pendingRef.current.slice()
      const done: AnexoMeta[] = []
      const falhas: UploadAllResult['falhas'] = []
      const avisos: string[] = []
      let restante =
        typeof params.espacoRestanteBytes === 'number'
          ? params.espacoRestanteBytes
          : null

      const fila = snapshot.filter((item) => {
        if (item.uploaded) {
          done.push(item.uploaded)
          return false
        }
        if (restante != null && item.size > restante) {
          const mb = formatarTamanho(Math.max(0, restante))
          const msg = `Sua cota permite mais ${mb}`
          avisos.push(`${item.name}: ${msg}`)
          falhas.push({ localId: item.localId, name: item.name, erro: msg })
          setPending((prev) =>
            prev.map((p) =>
              p.localId === item.localId
                ? { ...p, status: 'error', error: msg }
                : p,
            ),
          )
          return false
        }
        return true
      })

      await mapPool(fila, ANEXO_UPLOAD_PARALELO, async (item) => {
        setPending((prev) =>
          prev.map((p) =>
            p.localId === item.localId
              ? { ...p, status: 'uploading', progress: 0, error: undefined }
              : p,
          ),
        )
        try {
          const meta = await uploadAnexo({
            supabase: params.supabase,
            file: item.file,
            officeId: params.officeId,
            contexto: params.contexto,
            refId: params.refId,
            onProgress: (pct) => {
              setPending((prev) =>
                prev.map((p) =>
                  p.localId === item.localId ? { ...p, progress: pct } : p,
                ),
              )
            },
          })
          if (item.previewUrl) meta.previewUrl = item.previewUrl
          done.push(meta)
          if (restante != null) restante = Math.max(0, restante - meta.size)
          setPending((prev) =>
            prev.map((p) =>
              p.localId === item.localId
                ? { ...p, status: 'done', progress: 100, uploaded: meta }
                : p,
            ),
          )
        } catch (e) {
          const msg =
            e instanceof EspacoCheioError
              ? e.message
              : e instanceof Error
                ? e.message
                : 'Falha no upload'
          falhas.push({ localId: item.localId, name: item.name, erro: msg })
          setPending((prev) =>
            prev.map((p) =>
              p.localId === item.localId
                ? { ...p, status: 'error', error: msg }
                : p,
            ),
          )
          // Continua os demais — não propaga.
        }
      })

      return { uploaded: done, falhas, avisos }
    },
    [],
  )

  void opts

  const uploading = pending.some((p) => p.status === 'uploading')
  const temErro = pending.some((p) => p.status === 'error')
  const todosProntos =
    pending.length > 0 &&
    pending.every((p) => p.status === 'done' || p.status === 'error') &&
    pending.some((p) => p.status === 'done' || p.uploaded)

  return {
    pending,
    erros,
    setErros,
    limparErros,
    addFiles,
    remove,
    clear,
    openPicker,
    uploadAll,
    inputRef,
    hasPending: pending.length > 0,
    uploading,
    temErro,
    /** Enviar só libera quando nenhum está uploading. */
    podeEnviarAnexos: !uploading,
    todosProntos,
    contador: `${pending.length}/${ANEXO_MAX_ARQUIVOS}`,
  }
}

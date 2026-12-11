'use client'

import { useCallback, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { previewDataUrl } from '@/lib/anexos/compress-image'
import { uploadAnexo } from '@/lib/anexos/upload'
import { filtrarArquivosValidos } from '@/lib/anexos/validate'
import {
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

export function useFileAttachments(opts?: { maxJaTem?: number }) {
  const [pending, setPending] = useState<PendingAttachment[]>([])
  const [erros, setErros] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  const limparErros = useCallback(() => setErros([]), [])

  const addFiles = useCallback(
    async (files: File[]) => {
      const { aceitos, erros: errs } = filtrarArquivosValidos(files, pending.length)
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
      setPending((prev) => [...prev, ...novos])
    },
    [pending.length],
  )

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
    }): Promise<AnexoMeta[]> => {
      const done: AnexoMeta[] = []
      for (const item of pending) {
        if (item.uploaded) {
          done.push(item.uploaded)
          continue
        }
        setPending((prev) =>
          prev.map((p) =>
            p.localId === item.localId ? { ...p, status: 'uploading', progress: 0 } : p,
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
          setPending((prev) =>
            prev.map((p) =>
              p.localId === item.localId
                ? { ...p, status: 'done', progress: 100, uploaded: meta }
                : p,
            ),
          )
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'Falha no upload'
          setPending((prev) =>
            prev.map((p) =>
              p.localId === item.localId ? { ...p, status: 'error', error: msg } : p,
            ),
          )
          throw e
        }
      }
      return done
    },
    [pending],
  )

  void opts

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
    uploading: pending.some((p) => p.status === 'uploading'),
  }
}

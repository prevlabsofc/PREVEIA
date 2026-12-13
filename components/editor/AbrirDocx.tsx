'use client'

import { useRef, useState } from 'react'
import { FileUp, Loader2 } from 'lucide-react'
import { docxParaHtml } from '@/lib/editor/docx-io'

type Props = {
  onHtml: (
    html: string,
    meta: { nomeArquivo: string; avisos: string[]; docxBase64?: string },
  ) => void
}

function arrayBufferParaBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export function AbrirDocx({ onHtml }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  async function onFile(file: File | null) {
    if (!file) return
    setLoading(true)
    setAviso(null)
    try {
      const buf = await file.arrayBuffer()
      const { html, mensagens } = await docxParaHtml(buf)
      const docxBase64 = arrayBufferParaBase64(buf)
      onHtml(html, { nomeArquivo: file.name, avisos: mensagens, docxBase64 })
      if (mensagens.length) {
        setAviso(
          `Importado com avisos (${mensagens.length}). Formatações avançadas do Word podem não ter sido preservadas na prévia — o .docx original é guardado para o aceite.`,
        )
      }
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'Falha ao abrir DOCX')
    } finally {
      setLoading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        ref={inputRef}
        type="file"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        onChange={(e) => void onFile(e.target.files?.[0] ?? null)}
      />
      <button
        type="button"
        disabled={loading}
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-1.5 rounded-md border border-black/10 bg-white/70 px-3 py-2 text-sm dark:border-white/15 dark:bg-white/5"
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <FileUp className="h-4 w-4" />
        )}
        Abrir .docx
      </button>
      {aviso && (
        <span className="text-[11px] text-amber-800 dark:text-amber-200">
          {aviso}
        </span>
      )}
    </div>
  )
}

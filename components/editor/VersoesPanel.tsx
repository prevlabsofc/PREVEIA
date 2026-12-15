'use client'

import { useCallback, useEffect, useState } from 'react'
import { Eye, History, Loader2, RotateCcw } from 'lucide-react'
import {
  listarVersoes,
  restaurarVersao,
  rotuloOrigem,
} from '@/lib/editor/versoes'
import type { DocumentoVersao } from '@/lib/editor/types'

type Props = {
  documentId: string | null
  lawyerId: string | null
  officeId?: string | null
  htmlAtual: string
  onRestaurar: (html: string) => void
  /** Abre a versão na prévia (sem restaurar). */
  onVer?: (html: string) => void
  /** Incrementar para forçar reload após salvar versão. */
  refreshKey?: number
}

export function VersoesPanel({
  documentId,
  lawyerId,
  officeId,
  onRestaurar,
  onVer,
  refreshKey = 0,
}: Props) {
  const [versoes, setVersoes] = useState<DocumentoVersao[]>([])
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [restaurando, setRestaurando] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    if (!documentId) {
      setVersoes([])
      return
    }
    setLoading(true)
    setErro(null)
    const res = await listarVersoes(documentId)
    if (res.error) {
      setErro(res.error)
      setVersoes([])
    } else {
      setVersoes(res.data)
    }
    setLoading(false)
  }, [documentId])

  useEffect(() => {
    void carregar()
  }, [carregar, refreshKey])

  async function onClickRestaurar(v: DocumentoVersao) {
    if (!lawyerId) {
      onRestaurar(v.conteudo)
      return
    }
    setRestaurando(v.id)
    const res = await restaurarVersao({
      versaoId: v.id,
      lawyerId,
      officeId,
    })
    if (res.conteudo) onRestaurar(res.conteudo)
    if (res.error) setErro(res.error)
    setRestaurando(null)
    void carregar()
  }

  if (!documentId) {
    return (
      <div className="rounded-xl border border-dashed border-black/15 p-4 text-sm text-black/45 dark:border-white/15 dark:text-white/40">
        Salve o documento com um ID para ativar o histórico de versões.
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-black/10 bg-white/60 p-3 dark:border-white/10 dark:bg-white/[0.04]">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <History className="h-4 w-4 text-amber-600" />
        Versões
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-xs text-black/45">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando…
        </div>
      )}

      {erro && (
        <p className="text-xs text-amber-800 dark:text-amber-200">
          {erro}
        </p>
      )}

      <ul className="max-h-[28rem] space-y-1.5 overflow-auto text-sm">
        {versoes.map((v) => (
          <li
            key={v.id}
            className="flex items-center justify-between gap-2 rounded-md border border-transparent px-2 py-2 hover:border-black/10 hover:bg-black/[0.03] dark:hover:border-white/10 dark:hover:bg-white/[0.04]"
          >
            <div className="min-w-0">
              <div className="truncate font-medium">
                {new Date(v.created_at).toLocaleString('pt-BR')}
              </div>
              <div className="text-[11px] text-black/40 dark:text-white/35">
                {rotuloOrigem(v.origem)}
                {v.rotulo ? ` · ${v.rotulo}` : ''}
              </div>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              {onVer ? (
                <button
                  type="button"
                  title="Ver na prévia"
                  onClick={() => onVer(v.conteudo)}
                  className="inline-flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-lg border border-black/10 px-3 text-[13px] dark:border-white/15"
                >
                  <Eye className="h-4 w-4" />
                  Ver
                </button>
              ) : null}
              <button
                type="button"
                title="Restaurar esta versão"
                disabled={restaurando === v.id}
                onClick={() => void onClickRestaurar(v)}
                className="inline-flex h-11 items-center gap-1 rounded-lg border border-black/10 px-3 text-[13px] dark:border-white/15"
              >
                {restaurando === v.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
                Restaurar
              </button>
            </div>
          </li>
        ))}
        {!loading && versoes.length === 0 && !erro && (
          <li className="text-[13px] text-black/50 dark:text-white/45 py-2">
            Nenhuma versão salva ainda. Cada vez que você salvar, uma versão fica
            guardada aqui.
          </li>
        )}
      </ul>
    </div>
  )
}

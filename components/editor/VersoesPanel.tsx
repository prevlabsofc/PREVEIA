'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { History, Loader2, RotateCcw } from 'lucide-react'
import { DiffHighlight } from '@/components/editor/DiffHighlight'
import { diffHtmlComoTexto } from '@/lib/editor/diff'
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
  /** Incrementar para forçar reload após salvar versão. */
  refreshKey?: number
}

export function VersoesPanel({
  documentId,
  lawyerId,
  officeId,
  htmlAtual,
  onRestaurar,
  refreshKey = 0,
}: Props) {
  const [versoes, setVersoes] = useState<DocumentoVersao[]>([])
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [selA, setSelA] = useState<string>('')
  const [selB, setSelB] = useState<string>('')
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
      // Tabela pode ainda não existir no projeto remoto
      setErro(res.error)
      setVersoes([])
    } else {
      setVersoes(res.data)
      if (res.data.length >= 2) {
        setSelA(res.data[1]?.id ?? '')
        setSelB(res.data[0]?.id ?? '')
      } else if (res.data.length === 1) {
        setSelA(res.data[0].id)
        setSelB('')
      }
    }
    setLoading(false)
  }, [documentId])

  useEffect(() => {
    void carregar()
  }, [carregar, refreshKey])

  const vA = versoes.find((v) => v.id === selA)
  const vB = versoes.find((v) => v.id === selB)

  const partesDiff = useMemo(() => {
    if (!vA || !vB) return []
    return diffHtmlComoTexto(vA.conteudo, vB.conteudo)
  }, [vA, vB])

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
          {/* TODO-INTEGRACAO: se a migration F ainda não foi aplicada no Supabase, cole o _COPIAR_NO_SUPABASE_20261216_F_documento_versoes.sql */}
        </p>
      )}

      <ul className="max-h-48 space-y-1.5 overflow-auto text-sm">
        {versoes.map((v) => (
          <li
            key={v.id}
            className="flex items-center justify-between gap-2 rounded-md border border-transparent px-2 py-1.5 hover:border-black/10 hover:bg-black/[0.03] dark:hover:border-white/10 dark:hover:bg-white/[0.04]"
          >
            <div className="min-w-0">
              <div className="truncate font-medium">
                {v.rotulo || rotuloOrigem(v.origem)}
              </div>
              <div className="text-[11px] text-black/40 dark:text-white/35">
                {new Date(v.created_at).toLocaleString('pt-BR')} ·{' '}
                {rotuloOrigem(v.origem)}
              </div>
            </div>
            <button
              type="button"
              title="Restaurar esta versão"
              disabled={restaurando === v.id}
              onClick={() => void onClickRestaurar(v)}
              className="inline-flex h-8 items-center gap-1 rounded border border-black/10 px-2 text-xs dark:border-white/15"
            >
              {restaurando === v.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              Restaurar
            </button>
          </li>
        ))}
        {!loading && versoes.length === 0 && !erro && (
          <li className="text-xs text-black/40">Nenhuma versão ainda.</li>
        )}
      </ul>

      {versoes.length >= 2 && (
        <div className="space-y-2 border-t border-black/10 pt-3 dark:border-white/10">
          <div className="text-[11px] font-medium uppercase tracking-wide text-black/45">
            Diff entre versões
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              className="h-8 flex-1 rounded border border-black/10 bg-transparent px-2 text-xs dark:border-white/15"
              value={selA}
              onChange={(e) => setSelA(e.target.value)}
            >
              {versoes.map((v) => (
                <option key={v.id} value={v.id}>
                  A · {new Date(v.created_at).toLocaleString('pt-BR')}
                </option>
              ))}
            </select>
            <select
              className="h-8 flex-1 rounded border border-black/10 bg-transparent px-2 text-xs dark:border-white/15"
              value={selB}
              onChange={(e) => setSelB(e.target.value)}
            >
              {versoes.map((v) => (
                <option key={v.id} value={v.id}>
                  B · {new Date(v.created_at).toLocaleString('pt-BR')}
                </option>
              ))}
            </select>
          </div>
          {vA && vB ? (
            <DiffHighlight partes={partesDiff} />
          ) : (
            <p className="text-xs text-black/40">Selecione duas versões.</p>
          )}
        </div>
      )}

      <p className="text-[10px] text-black/35 dark:text-white/30">
        HTML atual no editor: {htmlAtual.length} chars (referência).
      </p>
    </div>
  )
}

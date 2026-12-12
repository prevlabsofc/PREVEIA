'use client'

import { useMemo, useState } from 'react'
import { Check, Loader2, MessageSquare, RotateCcw, Sparkles } from 'lucide-react'
import { diffHtmlComoTexto } from '@/lib/editor/diff'
import { pedirEdicaoViaChat } from '@/lib/editor/ia-edicao'
import type { PropostaEdicaoChat } from '@/lib/editor/types'
import { DiffHighlight } from '@/components/editor/DiffHighlight'

type Props = {
  htmlAtual: string
  onAplicar: (html: string) => void
  onDesfazerProposta: (htmlAntes: string) => void
  /** Chamado ao Aceitar — persistir versão origem=chat se desejado. */
  onAceitar?: (htmlFinal: string) => void
}

/**
 * Chat lateral: o advogado pede alterações no documento.
 *
 * TODO-INTEGRACAO: lib/ia (chamada real) + lib/planos/cota.ts
 * (cada pedido = 1 mensagem). Mock atual não debita cota.
 */
export function ChatEdicaoPanel({
  htmlAtual,
  onAplicar,
  onDesfazerProposta,
  onAceitar,
}: Props) {
  const [instrucao, setInstrucao] = useState('')
  const [loading, setLoading] = useState(false)
  const [proposta, setProposta] = useState<PropostaEdicaoChat | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [aplicada, setAplicada] = useState(false)

  const partes = useMemo(() => {
    if (!proposta) return []
    return diffHtmlComoTexto(proposta.htmlAntes, proposta.htmlDepois)
  }, [proposta])

  async function enviar() {
    if (!instrucao.trim() || loading) return
    setErro(null)
    setAplicada(false)
    setLoading(true)
    try {
      // TODO-INTEGRACAO: debitar 1 mensagem via cota antes/depois da IA.
      const p = await pedirEdicaoViaChat({
        htmlAtual,
        instrucao: instrucao.trim(),
      })
      setProposta(p)
      // Prévia ao vivo: aplica temporariamente no editor
      onAplicar(p.htmlDepois)
      setAplicada(true)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha no pedido de edição')
    } finally {
      setLoading(false)
    }
  }

  function aceitar() {
    if (!proposta) return
    // Conteúdo já está no editor; confirma e limpa estado de proposta
    onAceitar?.(proposta.htmlDepois)
    setProposta(null)
    setInstrucao('')
    setAplicada(false)
  }

  function desfazer() {
    if (!proposta) return
    onDesfazerProposta(proposta.htmlAntes)
    setProposta(null)
    setAplicada(false)
  }

  return (
    <aside className="flex h-full min-h-[320px] flex-col rounded-xl border border-black/10 bg-white/60 p-3 dark:border-white/10 dark:bg-white/[0.04]">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <MessageSquare className="h-4 w-4 text-amber-600" />
        Chat edita documento
      </div>
      <p className="mb-3 text-[11px] leading-snug text-black/45 dark:text-white/40">
        Peça alterações em linguagem natural. Quando integrado, cada pedido
        contará <strong>1 mensagem</strong> na cota. Mock atual não consome
        cota.
      </p>

      <textarea
        value={instrucao}
        onChange={(e) => setInstrucao(e.target.value)}
        rows={4}
        placeholder="Ex.: Deixe o primeiro parágrafo mais formal e destaque o prazo."
        className="mb-2 w-full resize-y rounded-md border border-black/10 bg-transparent px-2.5 py-2 text-sm outline-none focus:border-amber-500/40 dark:border-white/15"
      />

      <button
        type="button"
        disabled={loading || !instrucao.trim()}
        onClick={() => void enviar()}
        className="mb-3 inline-flex items-center justify-center gap-2 rounded-md bg-amber-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Sparkles className="h-4 w-4" />
        )}
        Pedir alteração
      </button>

      {erro && (
        <p className="mb-2 text-xs text-red-600 dark:text-red-300">{erro}</p>
      )}

      {proposta && (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <div className="text-[11px] font-medium uppercase tracking-wide text-black/45 dark:text-white/40">
            Prévia antes / depois
            {proposta.mock ? ' (mock)' : ''}
          </div>
          <DiffHighlight partes={partes} />
          <div className="mt-auto flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={aceitar}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-emerald-600/40 bg-emerald-500/15 px-3 py-2 text-sm font-medium text-emerald-900 dark:text-emerald-100"
            >
              <Check className="h-4 w-4" />
              Aceitar
            </button>
            <button
              type="button"
              onClick={desfazer}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-black/15 px-3 py-2 text-sm dark:border-white/20"
            >
              <RotateCcw className="h-4 w-4" />
              Desfazer
            </button>
          </div>
          {aplicada && (
            <p className="text-[11px] text-black/40 dark:text-white/35">
              Alteração já refletida no editor — Aceitar confirma ou Desfazer
              reverte.
            </p>
          )}
        </div>
      )}
    </aside>
  )
}

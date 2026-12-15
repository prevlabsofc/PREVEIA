'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { MarpleLogoIcon } from '@/components/brand/MarpleLogoIcon'
import { BarraAceiteEdicao } from '@/components/editor/BarraAceiteEdicao'
import { ConfirmacaoEdicaoModal } from '@/components/editor/ConfirmacaoEdicaoModal'
import { ParagrafosAoVivo } from '@/components/editor/ParagrafosAoVivo'
import { CitacaoNaoVerificada } from '@/components/CitacaoNaoVerificada'
import {
  aceitarOp,
  aceitarTudo,
  confirmarOpPendente,
  desfazerTudo,
  estadoEdicaoInicial,
  iniciarEdicaoViaChat,
  persistirEdicaoAceita,
  recusarOp,
  textoDoEstado,
  type EstadoEdicaoAoVivo,
} from '@/lib/editor/edicao-cliente'
import { paragrafosParaTexto } from '@/lib/editor/paragrafo-ops'
import { AvisoMarpleIa } from '@/components/ia/AvisoMarpleIa'
import { useLimitePlanoModal } from '@/components/planos/LimitePlanoProvider'

type Props = {
  documentId?: string | null
  textoInicial: string
  /** Instrução já conhecida (ex.: veio do tool card). Dispara automaticamente. */
  instrucaoInicial?: string | null
  isLight?: boolean
  docxBase64?: string | null
  modeloArquivoPath?: string | null
  onTextoFinalChange?: (texto: string) => void
  onSalvo?: (texto: string, meta?: { docxBase64?: string | null }) => void
}

/**
 * Bloco de edição ao vivo no painel do documento / aba alterações.
 * Chat consome 1 mensagem; edição manual nos textareas não consome cota.
 */
export function EdicaoAoVivoChat({
  documentId = null,
  textoInicial,
  instrucaoInicial = null,
  isLight = false,
  docxBase64 = null,
  modeloArquivoPath = null,
  onTextoFinalChange,
  onSalvo,
}: Props) {
  const [instrucao, setInstrucao] = useState(instrucaoInicial || '')
  const [estado, setEstado] = useState<EstadoEdicaoAoVivo>(() =>
    estadoEdicaoInicial(textoInicial),
  )
  const [salvando, setSalvando] = useState(false)
  const [avisoSalvo, setAvisoSalvo] = useState<string | null>(null)
  const abortRef = useRef<{ abort: () => void } | null>(null)
  const autoStarted = useRef(false)
  const limitePlanoModal = useLimitePlanoModal()

  useEffect(() => {
    if (!estado.chatLimite) return
    limitePlanoModal.abrirSeLimite(estado.chatLimite)
    setEstado((e) => ({ ...e, chatLimite: null }))
    // Mantém a instrução no campo (não limpar).
    // eslint-disable-next-line react-hooks/exhaustive-deps -- abre modal uma vez por payload
  }, [estado.chatLimite])

  useEffect(() => {
    setEstado(estadoEdicaoInicial(textoInicial))
  }, [textoInicial, documentId])

  useEffect(() => {
    onTextoFinalChange?.(textoDoEstado(estado))
  }, [estado.paragrafos]) // eslint-disable-line react-hooks/exhaustive-deps

  const iniciar = useCallback(
    (textoPedido?: string) => {
      const pedido = (textoPedido ?? instrucao).trim()
      if (!pedido || estado.streaming) return
      abortRef.current?.abort()
      const { abort, promise } = iniciarEdicaoViaChat({
        instrucao: pedido,
        texto: textoInicial,
        documentId,
        onEstado: setEstado,
      })
      abortRef.current = { abort }
      void promise
    },
    [instrucao, estado.streaming, textoInicial, documentId],
  )

  useEffect(() => {
    if (autoStarted.current) return
    if (instrucaoInicial?.trim()) {
      autoStarted.current = true
      setInstrucao(instrucaoInicial.trim())
      iniciar(instrucaoInicial.trim())
    }
  }, [instrucaoInicial, iniciar])

  useEffect(() => () => abortRef.current?.abort(), [])

  // Fila de confirmações: se uma fecha e há outra aguardando, abre a próxima
  useEffect(() => {
    if (estado.confirmacao || estado.streaming) return
    const prox = estado.ops.find(
      (o) =>
        o.status === 'aguardando_formatacao' ||
        o.status === 'aguardando_clausula',
    )
    if (!prox) return
    setEstado((e) => ({
      ...e,
      confirmacao: {
        kind:
          prox.status === 'aguardando_formatacao' ? 'formatacao' : 'clausula',
        opId: prox.opId,
        paragrafoId: prox.id,
        mensagem:
          prox.status === 'aguardando_formatacao'
            ? 'Essa parte pode mudar a formatação (imagem, forma ou tabela). Confirma mesmo assim?'
            : 'Esta alteração mexe em cláusula/citação jurídica. Confirme antes de aceitar.',
      },
    }))
  }, [estado.ops, estado.confirmacao, estado.streaming])

  async function salvarAceites() {
    const aceitas = estado.ops.filter((o) => o.status === 'aceita')
    if (!aceitas.length) {
      // Se só há pendentes, aceita tudo primeiro
      const next = aceitarTudo(estado)
      setEstado(next)
      return salvarComEstado(next)
    }
    return salvarComEstado(estado)
  }

  async function salvarComEstado(e: EstadoEdicaoAoVivo) {
    setSalvando(true)
    setAvisoSalvo(null)
    try {
      const res = await persistirEdicaoAceita({
        documentId,
        estado: e,
        docxBase64,
        modeloArquivoPath,
      })
      if (!res.ok) {
        setAvisoSalvo(res.error || 'Falha ao salvar')
        return
      }
      const avisos = res.avisos?.length ? ` · ${res.avisos[0]}` : ''
      setAvisoSalvo(`Salvo.${avisos}`)
      if (res.content) {
        onSalvo?.(res.content, { docxBase64: res.docxBase64 })
      }
      // Limpa ops após persistir
      setEstado(estadoEdicaoInicial(res.content || textoDoEstado(e)))
    } finally {
      setSalvando(false)
    }
  }

  const textoAtual = paragrafosParaTexto(estado.paragrafos)
  const temOps = estado.ops.length > 0

  return (
    <div className="flex flex-col gap-3">
      <div
        className="rounded-xl border p-3 space-y-2"
        style={{
          borderColor: isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.1)',
          background: isLight ? '#fff' : '#12141a',
        }}
      >
        <div className="flex items-center gap-2 text-xs font-semibold">
          <MarpleLogoIcon size={14} />
          Edição pelo chat (prévia ao vivo)
        </div>
        <p className="text-[11px]" style={{ color: '#888' }}>
          Cada pedido conta <strong>1 mensagem</strong> na cota. Editar o texto
          à mão abaixo não consome cota. Nada é salvo antes de Aceitar.
        </p>
        <textarea
          value={instrucao}
          onChange={(e) => setInstrucao(e.target.value)}
          rows={3}
          placeholder="Ex.: Torne o parágrafo dos pedidos mais objetivo e cite a Súmula 149 do STJ."
          className="w-full rounded-lg border px-2.5 py-2 text-sm outline-none"
          style={{
            borderColor: isLight ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.12)',
            background: 'transparent',
            color: isLight ? '#1E1E1E' : '#F5F0E6',
          }}
          disabled={estado.streaming}
        />
        <button
          type="button"
          disabled={estado.streaming || !instrucao.trim()}
          onClick={() => iniciar()}
          className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50"
          style={{ background: '#D4AF37', color: '#18213A' }}
        >
          {estado.streaming ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <MarpleLogoIcon size={14} />
          )}
          Pedir alteração
        </button>
        <AvisoMarpleIa isLight={isLight} />
        {estado.mensagem ? (
          <p className="text-xs" style={{ color: isLight ? '#444' : '#bbb' }}>
            {estado.mensagem}
          </p>
        ) : null}
        {estado.erro ? (
          <p className="text-xs" style={{ color: '#ef4444' }}>
            {estado.erro}
          </p>
        ) : null}
      </div>

      <div
        className="rounded-xl border overflow-hidden"
        style={{
          borderColor: isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.1)',
          background: isLight ? '#fff' : '#12141a',
          maxHeight: 420,
          overflowY: 'auto',
        }}
      >
        <ParagrafosAoVivo
          paragrafos={estado.paragrafos}
          ops={estado.ops}
          highlightOpId={estado.highlightOpId}
          isLight={isLight}
          onTextoParagrafoChange={(id, texto) => {
            // Edição manual — sem cota
            setEstado((e) => ({
              ...e,
              paragrafos: e.paragrafos.map((p) =>
                p.id === id ? { ...p, texto } : p,
              ),
            }))
          }}
        />
      </div>

      {temOps ? (
        <BarraAceiteEdicao
          ops={estado.ops}
          disabled={estado.streaming || salvando}
          isLight={isLight}
          onAceitarTudo={() => {
            const next = aceitarTudo(estado)
            setEstado(next)
            void salvarComEstado(next)
          }}
          onDesfazerTudo={() => setEstado(desfazerTudo(estado))}
          onAceitarOp={(opId) => setEstado(aceitarOp(estado, opId))}
          onRecusarOp={(opId) => setEstado(recusarOp(estado, opId))}
          onFocarOp={(opId) =>
            setEstado((e) => ({ ...e, highlightOpId: opId }))
          }
        />
      ) : null}

      {estado.ops.some((o) => o.status === 'aceita') ? (
        <button
          type="button"
          disabled={salvando}
          onClick={() => void salvarAceites()}
          className="inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50"
          style={{
            border: '1px solid rgba(212,175,55,0.4)',
            color: '#D4AF37',
          }}
        >
          {salvando ? <Loader2 size={14} className="animate-spin" /> : null}
          Salvar aceites no documento
        </button>
      ) : null}

      {avisoSalvo ? (
        <p className="text-[11px]" style={{ color: '#888' }}>
          {avisoSalvo}
        </p>
      ) : null}

      <CitacaoNaoVerificada
        text={textoAtual}
        documentId={documentId}
        isLight={isLight}
        onTextChange={(next) => {
          setEstado(estadoEdicaoInicial(next))
          onTextoFinalChange?.(next)
        }}
      />

      <ConfirmacaoEdicaoModal
        open={Boolean(estado.confirmacao)}
        kind={estado.confirmacao?.kind || 'formatacao'}
        mensagem={estado.confirmacao?.mensagem || ''}
        isLight={isLight}
        onConfirmar={() => {
          if (!estado.confirmacao) return
          setEstado(confirmarOpPendente(estado, estado.confirmacao.opId, true))
        }}
        onCancelar={() => {
          if (!estado.confirmacao) return
          setEstado(confirmarOpPendente(estado, estado.confirmacao.opId, false))
        }}
      />

    </div>
  )
}

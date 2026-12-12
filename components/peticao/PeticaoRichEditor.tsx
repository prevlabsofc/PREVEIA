'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Pilcrow,
  Sparkles,
} from 'lucide-react'
import { VoiceDictationButton } from '@/components/ui/VoiceDictationButton'
import {
  labelMarcador,
  marcadorVisivelNoEditor,
  remontarPeticao,
  segmentarPeticao,
  type SegmentoPeticao,
} from '@/lib/peticao-marcadores-ui'

type Props = {
  value: string
  onChange: (v: string) => void
  readOnly?: boolean
  isLight?: boolean
  minHeight?: number
  streaming?: boolean
  'aria-label'?: string
  /** Ajusta só o trecho (parágrafo/seção) com IA. */
  onAjustarTrecho?: (opts: {
    trecho: string
    anterior: string
    seguinte: string
    indice: number
    instrucao: string
  }) => Promise<string | null>
  ajustandoIndice?: number | null
}

/**
 * Editor com barra de formatação markdown-compatível com export PDF/DOCX.
 * Marcadores <<<TAG>>> viram divisores visuais não editáveis / não selecionáveis.
 */
export function PeticaoRichEditor({
  value,
  onChange,
  readOnly = false,
  isLight = false,
  minHeight = 420,
  streaming = false,
  'aria-label': ariaLabel = 'Editar conteúdo do documento',
  onAjustarTrecho,
  ajustandoIndice = null,
}: Props) {
  const [promptIdx, setPromptIdx] = useState<number | null>(null)
  const [promptTxt, setPromptTxt] = useState('')
  const segmentos = useMemo(() => segmentarPeticao(value), [value])
  const textoRefs = useRef<Map<number, HTMLTextAreaElement>>(new Map())
  const [localSegs, setLocalSegs] = useState<SegmentoPeticao[]>(segmentos)
  const syncingFromProp = useRef(false)

  useEffect(() => {
    syncingFromProp.current = true
    setLocalSegs(segmentos)
    requestAnimationFrame(() => {
      syncingFromProp.current = false
    })
  }, [segmentos])

  const emitir = useCallback(
    (next: SegmentoPeticao[]) => {
      setLocalSegs(next)
      if (!syncingFromProp.current) onChange(remontarPeticao(next))
    },
    [onChange],
  )

  const btnStyle = {
    border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.1)',
    color: isLight ? '#374151' : '#aaa',
    background: isLight ? '#fff' : 'rgba(255,255,255,0.03)',
  }

  function indiceTextoAtivo(): number {
    const active = document.activeElement
    for (const [i, el] of textoRefs.current.entries()) {
      if (el === active) return i
    }
    // primeiro segmento de texto
    return localSegs.findIndex((s) => s.tipo === 'texto')
  }

  function wrapSelection(before: string, after: string = before) {
    if (readOnly) return
    const idx = indiceTextoAtivo()
    if (idx < 0) {
      onChange(value + before + after)
      return
    }
    const el = textoRefs.current.get(idx)
    const seg = localSegs[idx]
    if (!el || seg.tipo !== 'texto') return
    const start = el.selectionStart
    const end = el.selectionEnd
    const selected = seg.texto.slice(start, end)
    const nextTexto =
      seg.texto.slice(0, start) + before + selected + after + seg.texto.slice(end)
    const next = localSegs.map((s, i) =>
      i === idx && s.tipo === 'texto' ? { ...s, texto: nextTexto } : s,
    )
    emitir(next)
    requestAnimationFrame(() => {
      el.focus()
      const pos = start + before.length + selected.length + after.length
      el.setSelectionRange(
        selected ? start : start + before.length,
        selected ? pos : start + before.length,
      )
    })
  }

  function prefixarLinhas(prefixo: string) {
    if (readOnly) return
    const idx = indiceTextoAtivo()
    const el = textoRefs.current.get(idx)
    const seg = localSegs[idx]
    if (!el || !seg || seg.tipo !== 'texto') return
    const start = el.selectionStart
    const end = el.selectionEnd
    const before = seg.texto.slice(0, start)
    const selected = seg.texto.slice(start, end)
    const after = seg.texto.slice(end)
    const lineStart = before.lastIndexOf('\n') + 1
    const block = seg.texto.slice(lineStart, end || start)
    const lines = (selected || block || '').split('\n')
    const prefixed = lines
      .map((l) => {
        const t = l.trim()
        if (!t) return l
        if (l.startsWith(prefixo)) return l
        return `${prefixo}${l.replace(/^\s+/, '')}`
      })
      .join('\n')
    const nextTexto =
      seg.texto.slice(0, lineStart) +
      prefixed +
      (selected ? after : seg.texto.slice(Math.max(end, lineStart + block.length)))
    const next = localSegs.map((s, i) =>
      i === idx && s.tipo === 'texto' ? { ...s, texto: nextTexto } : s,
    )
    emitir(next)
    requestAnimationFrame(() => {
      el.focus()
      const pos = lineStart + prefixed.length
      el.setSelectionRange(lineStart, pos)
    })
  }

  function alinhar(modo: 'left' | 'center' | 'right') {
    if (readOnly) return
    const idx = indiceTextoAtivo()
    const el = textoRefs.current.get(idx)
    const seg = localSegs[idx]
    if (!el || !seg || seg.tipo !== 'texto') return
    const start = el.selectionStart
    const end = el.selectionEnd
    const selected = seg.texto.slice(start, end).trim()
    if (!selected) {
      const marker =
        modo === 'center'
          ? ':::center\n\n:::'
          : modo === 'right'
            ? ':::right\n\n:::'
            : ''
      if (!marker) return
      const nextTexto = seg.texto.slice(0, start) + marker + seg.texto.slice(end)
      emitir(
        localSegs.map((s, i) =>
          i === idx && s.tipo === 'texto' ? { ...s, texto: nextTexto } : s,
        ),
      )
      return
    }
    if (modo === 'left') {
      const limpo = selected
        .replace(/^:::center\n?/i, '')
        .replace(/^:::right\n?/i, '')
        .replace(/\n?:::$/i, '')
      const nextTexto = seg.texto.slice(0, start) + limpo + seg.texto.slice(end)
      emitir(
        localSegs.map((s, i) =>
          i === idx && s.tipo === 'texto' ? { ...s, texto: nextTexto } : s,
        ),
      )
      return
    }
    const wrapped = `:::${modo}\n${selected}\n:::`
    const nextTexto = seg.texto.slice(0, start) + wrapped + seg.texto.slice(end)
    emitir(
      localSegs.map((s, i) =>
        i === idx && s.tipo === 'texto' ? { ...s, texto: nextTexto } : s,
      ),
    )
  }

  function inserirParagrafo() {
    if (readOnly) return
    const idx = indiceTextoAtivo()
    const el = textoRefs.current.get(idx)
    const seg = localSegs[idx]
    if (!el || !seg || seg.tipo !== 'texto') {
      onChange(value + '\n\n')
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    const nextTexto = seg.texto.slice(0, start) + '\n\n' + seg.texto.slice(end)
    emitir(
      localSegs.map((s, i) =>
        i === idx && s.tipo === 'texto' ? { ...s, texto: nextTexto } : s,
      ),
    )
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start + 2, start + 2)
    })
  }

  function onTextoChange(idx: number, texto: string) {
    emitir(
      localSegs.map((s, i) =>
        i === idx && s.tipo === 'texto' ? { ...s, texto } : s,
      ),
    )
  }

  function trechoParaAjuste(idx: number): string {
    const el = textoRefs.current.get(idx)
    const seg = localSegs[idx]
    if (el && el.selectionStart !== el.selectionEnd) {
      return el.value.slice(el.selectionStart, el.selectionEnd).trim()
    }
    if (seg?.tipo === 'texto') {
      return seg.texto.trim()
    }
    return value.trim()
  }

  function onKeyDownTexto(
    e: ReactKeyboardEvent<HTMLTextAreaElement>,
    idx: number,
  ) {
    const el = e.currentTarget
    const seg = localSegs[idx]
    if (!seg || seg.tipo !== 'texto') return

    // Impede Backspace/Delete de “pular” e apagar marcadores adjacentes
    // (marcadores estão fora do textarea — só bloqueamos merge acidental).
    if (e.key === 'Backspace' && el.selectionStart === 0 && el.selectionEnd === 0) {
      const prev = localSegs[idx - 1]
      if (prev?.tipo === 'marcador') {
        e.preventDefault()
        return
      }
    }
    if (
      e.key === 'Delete' &&
      el.selectionStart === seg.texto.length &&
      el.selectionEnd === seg.texto.length
    ) {
      const next = localSegs[idx + 1]
      if (next?.tipo === 'marcador') {
        e.preventDefault()
        return
      }
    }
  }

  function autoGrow(el: HTMLTextAreaElement) {
    el.style.height = 'auto'
    el.style.height = `${Math.max(24, el.scrollHeight)}px`
  }

  useEffect(() => {
    for (const el of textoRefs.current.values()) {
      autoGrow(el)
    }
  }, [localSegs])

  const temMarcadores = localSegs.some((s) => s.tipo === 'marcador')

  /** Índices ocultos: META…END_META e tags internas (não apaga do valor salvo). */
  const indicesOcultos = useMemo(() => {
    const hide = new Set<number>()
    let insideMeta = false
    localSegs.forEach((seg, idx) => {
      if (seg.tipo === 'marcador') {
        const tag = seg.tag.toUpperCase()
        if (tag === 'META') {
          insideMeta = true
          hide.add(idx)
          return
        }
        if (tag === 'END_META') {
          insideMeta = false
          hide.add(idx)
          return
        }
        if (!marcadorVisivelNoEditor(tag) || insideMeta) hide.add(idx)
        return
      }
      if (insideMeta) hide.add(idx)
    })
    return hide
  }, [localSegs])

  return (
    <div className="flex flex-col h-full min-h-0">
      {!readOnly && !streaming && (
        <div
          className="flex items-center gap-1 px-2 py-1.5 flex-wrap flex-shrink-0"
          style={{
            borderBottom: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)',
            background: isLight ? '#FAFAFA' : 'rgba(255,255,255,0.02)',
          }}
          role="toolbar"
          aria-label="Formatação do documento"
        >
          <button
            type="button"
            title="Negrito"
            onClick={() => wrapSelection('**', '**')}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5"
            style={btnStyle}
          >
            <Bold size={14} />
          </button>
          <button
            type="button"
            title="Itálico"
            onClick={() => wrapSelection('*', '*')}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5"
            style={btnStyle}
          >
            <Italic size={14} />
          </button>
          <div
            className="w-px h-5 mx-0.5"
            style={{ background: isLight ? '#E5E5E5' : 'rgba(255,255,255,0.1)' }}
          />
          <button
            type="button"
            title="Novo parágrafo"
            onClick={inserirParagrafo}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5"
            style={btnStyle}
          >
            <Pilcrow size={14} />
          </button>
          <VoiceDictationButton
            isLight={isLight}
            size={14}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5"
            title="Ditado por voz (pt-BR)"
            onTexto={(texto) => {
              const idx = indiceTextoAtivo()
              if (idx < 0) {
                onChange(value ? `${value} ${texto}` : texto)
                return
              }
              const el = textoRefs.current.get(idx)
              const seg = localSegs[idx]
              if (!el || !seg || seg.tipo !== 'texto') {
                onChange(value ? `${value} ${texto}` : texto)
                return
              }
              const start = el.selectionStart ?? seg.texto.length
              const end = el.selectionEnd ?? start
              const before = seg.texto.slice(0, start)
              const after = seg.texto.slice(end)
              const espaco =
                before && !/\s$/.test(before) && texto ? ' ' : ''
              const next = [...localSegs]
              next[idx] = { ...seg, texto: `${before}${espaco}${texto}${after}` }
              emitir(next)
            }}
          />
          <button
            type="button"
            title="Lista com marcadores"
            onClick={() => prefixarLinhas('- ')}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5"
            style={btnStyle}
          >
            <List size={14} />
          </button>
          <button
            type="button"
            title="Lista numerada"
            onClick={() => prefixarLinhas('1. ')}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5"
            style={btnStyle}
          >
            <ListOrdered size={14} />
          </button>
          <div
            className="w-px h-5 mx-0.5"
            style={{ background: isLight ? '#E5E5E5' : 'rgba(255,255,255,0.1)' }}
          />
          <button
            type="button"
            title="Alinhar à esquerda"
            onClick={() => alinhar('left')}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5"
            style={btnStyle}
          >
            <AlignLeft size={14} />
          </button>
          <button
            type="button"
            title="Centralizar"
            onClick={() => alinhar('center')}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5"
            style={btnStyle}
          >
            <AlignCenter size={14} />
          </button>
          <button
            type="button"
            title="Alinhar à direita"
            onClick={() => alinhar('right')}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5"
            style={btnStyle}
          >
            <AlignRight size={14} />
          </button>
          {onAjustarTrecho ? (
            <>
              <div
                className="w-px h-5 mx-0.5"
                style={{ background: isLight ? '#E5E5E5' : 'rgba(255,255,255,0.1)' }}
              />
              <button
                type="button"
                title="Ajustar seleção ou bloco ativo com IA"
                onClick={() => {
                  const idx = Math.max(0, indiceTextoAtivo())
                  setPromptIdx(idx)
                  setPromptTxt('')
                }}
                className="h-8 px-2 rounded-lg flex items-center gap-1 text-[11px] font-medium hover:bg-white/5"
                style={{ ...btnStyle, color: '#D4AF37' }}
              >
                <Sparkles size={13} />
                Ajustar com IA
              </button>
            </>
          ) : null}
        </div>
      )}

      <div
        className="w-full flex-1 min-h-[420px] max-h-[70vh] overflow-y-auto p-3"
        style={{ minHeight }}
        aria-label={ariaLabel}
        role="textbox"
        aria-multiline="true"
      >
        {!temMarcadores ? (
          <div>
            <textarea
              ref={(el) => {
                if (el) textoRefs.current.set(0, el)
                else textoRefs.current.delete(0)
              }}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              readOnly={readOnly || streaming}
              className="w-full min-h-[380px] p-1 font-mono text-xs leading-relaxed resize-y outline-none bg-transparent"
              style={{
                color: isLight ? '#374151' : '#ccc',
                opacity: streaming ? 0.85 : 1,
              }}
              spellCheck={true}
            />
            {promptIdx === 0 && onAjustarTrecho && !readOnly && !streaming ? (
              <div
                className="mt-2 p-2 rounded-lg"
                style={{
                  background: isLight ? '#FAFAFA' : 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(212,175,55,0.25)',
                }}
              >
                <textarea
                  value={promptTxt}
                  onChange={(e) => setPromptTxt(e.target.value)}
                  placeholder="O que deseja mudar no trecho selecionado?"
                  className="w-full text-xs bg-transparent outline-none resize-none"
                  style={{ color: isLight ? '#333' : '#ddd', minHeight: 48 }}
                  rows={2}
                />
                <div className="flex gap-2 mt-1">
                  <button
                    type="button"
                    className="text-[10px] px-2 py-1 rounded btn-gold"
                    disabled={!promptTxt.trim() || ajustandoIndice === 0}
                    onClick={async () => {
                      const trecho = trechoParaAjuste(0)
                      const novo = await onAjustarTrecho({
                        trecho,
                        anterior: '',
                        seguinte: '',
                        indice: 0,
                        instrucao: promptTxt.trim(),
                      })
                      setPromptIdx(null)
                      setPromptTxt('')
                      if (novo != null) {
                        if (trecho && value.includes(trecho)) {
                          onChange(value.replace(trecho, novo))
                        } else {
                          onChange(novo)
                        }
                      }
                    }}
                  >
                    Aplicar
                  </button>
                  <button
                    type="button"
                    className="text-[10px] px-2 py-1 rounded"
                    style={{ color: '#888' }}
                    onClick={() => {
                      setPromptIdx(null)
                      setPromptTxt('')
                    }}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          localSegs.map((seg, idx) => {
            if (indicesOcultos.has(idx)) return null
            if (seg.tipo === 'marcador') {
              return (
                <div
                  key={`m-${idx}-${seg.tag}`}
                  contentEditable={false}
                  suppressContentEditableWarning
                  role="separator"
                  aria-label={labelMarcador(seg.tag)}
                  aria-hidden={false}
                  data-marcador={seg.tag}
                  className="select-none pointer-events-none my-2 flex items-center gap-2 user-select-none"
                  style={{
                    userSelect: 'none',
                    WebkitUserSelect: 'none',
                  }}
                  onMouseDown={(e) => e.preventDefault()}
                >
                  <span
                    className="flex-1 h-px"
                    style={{
                      background: isLight
                        ? 'rgba(212,175,55,0.35)'
                        : 'rgba(212,175,55,0.28)',
                    }}
                  />
                  <span
                    className="text-[10px] tracking-wide whitespace-nowrap px-1"
                    style={{
                      color: isLight ? 'rgba(120,90,20,0.75)' : 'rgba(212,175,55,0.65)',
                    }}
                  >
                    — {labelMarcador(seg.tag)} —
                  </span>
                  <span
                    className="flex-1 h-px"
                    style={{
                      background: isLight
                        ? 'rgba(212,175,55,0.35)'
                        : 'rgba(212,175,55,0.28)',
                    }}
                  />
                </div>
              )
            }
            const textoAnt =
              localSegs
                .slice(0, idx)
                .filter((s) => s.tipo === 'texto')
                .map((s) => (s.tipo === 'texto' ? s.texto : ''))
                .pop() || ''
            const textoSeg =
              localSegs
                .slice(idx + 1)
                .find((s) => s.tipo === 'texto')
            const seguinte =
              textoSeg && textoSeg.tipo === 'texto' ? textoSeg.texto : ''

            return (
              <div key={`t-${idx}`} className="relative group/seg mb-1">
                <textarea
                  ref={(el) => {
                    if (el) {
                      textoRefs.current.set(idx, el)
                      autoGrow(el)
                    } else {
                      textoRefs.current.delete(idx)
                    }
                  }}
                  value={seg.texto}
                  onChange={(e) => {
                    onTextoChange(idx, e.target.value)
                    autoGrow(e.target)
                  }}
                  onKeyDown={(e) => onKeyDownTexto(e, idx)}
                  readOnly={readOnly || streaming}
                  className="w-full text-xs leading-relaxed resize-none outline-none bg-transparent overflow-hidden"
                  style={{
                    color: isLight ? '#374151' : '#ccc',
                    opacity: streaming ? 0.85 : 1,
                    minHeight: seg.texto.trim() ? undefined : 8,
                    fontFamily: 'Georgia, "Times New Roman", serif',
                  }}
                  spellCheck={true}
                  rows={1}
                />
                {!readOnly && !streaming && onAjustarTrecho && seg.texto.trim().length > 40 && (
                  <div className="flex items-center gap-2 mt-0.5 mb-1 opacity-70 group-hover/seg:opacity-100">
                    <button
                      type="button"
                      className="text-[10px] flex items-center gap-1 px-1.5 py-0.5 rounded"
                      style={{
                        color: '#D4AF37',
                        border: '1px solid rgba(212,175,55,0.35)',
                      }}
                      disabled={ajustandoIndice === idx}
                      onClick={() => {
                        setPromptIdx(idx)
                        setPromptTxt('')
                      }}
                    >
                      {ajustandoIndice === idx ? (
                        <Loader2 size={10} className="animate-spin" />
                      ) : (
                        <Sparkles size={10} />
                      )}
                      Ajustar com IA
                    </button>
                  </div>
                )}
                {promptIdx === idx && (
                  <div
                    className="mb-2 p-2 rounded-lg"
                    style={{
                      background: isLight ? '#FAFAFA' : 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(212,175,55,0.25)',
                    }}
                  >
                    <textarea
                      value={promptTxt}
                      onChange={(e) => setPromptTxt(e.target.value)}
                      placeholder="O que deseja mudar neste trecho?"
                      className="w-full text-xs bg-transparent outline-none resize-none"
                      style={{ color: isLight ? '#333' : '#ddd', minHeight: 48 }}
                      rows={2}
                    />
                    <div className="flex gap-2 mt-1">
                      <button
                        type="button"
                        className="text-[10px] px-2 py-1 rounded btn-gold"
                        disabled={!promptTxt.trim() || ajustandoIndice === idx}
                        onClick={async () => {
                          if (!onAjustarTrecho) return
                          const instrucao = promptTxt.trim()
                          if (!instrucao) return
                          const novo = await onAjustarTrecho({
                            trecho: seg.texto,
                            anterior: textoAnt,
                            seguinte,
                            indice: idx,
                            instrucao,
                          })
                          setPromptIdx(null)
                          setPromptTxt('')
                          if (novo != null) onTextoChange(idx, novo)
                        }}
                      >
                        Aplicar
                      </button>
                      <button
                        type="button"
                        className="text-[10px] px-2 py-1 rounded"
                        style={{ color: '#888' }}
                        onClick={() => {
                          setPromptIdx(null)
                          setPromptTxt('')
                        }}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

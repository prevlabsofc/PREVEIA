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
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Pilcrow,
  Redo2,
  Sparkles,
  Underline,
  Undo2,
} from 'lucide-react'
import { VoiceDictationButton } from '@/components/ui/VoiceDictationButton'
import {
  StatusAnimado,
  ETAPAS_AJUSTAR_IA,
} from '@/components/ui/StatusAnimado'
import { DiffHighlight } from '@/components/editor/DiffHighlight'
import { diffLinhas } from '@/lib/editor/diff'
import {
  isTagEstrutural,
  isTagLockAdvogado,
} from '@/lib/seguro-defeso/editor-projection'
import {
  labelMarcador,
  marcadorVisivelNoEditor,
  remontarPeticao,
  segmentarPeticao,
  type SegmentoPeticao,
} from '@/lib/peticao-marcadores-ui'

export type EscopoAjusteIa = 'selecao' | 'paragrafo' | 'documento'

type PendingAjuste = {
  indice: number
  antes: string
  depois: string
  escopo: EscopoAjusteIa
}

type Props = {
  value: string
  onChange: (v: string) => void
  readOnly?: boolean
  isLight?: boolean
  minHeight?: number
  streaming?: boolean
  'aria-label'?: string
  /** Ajusta trecho com IA — retorna sugestão (não aplica sozinho). */
  onAjustarTrecho?: (opts: {
    trecho: string
    anterior: string
    seguinte: string
    indice: number
    instrucao: string
    escopo: EscopoAjusteIa
  }) => Promise<string | null>
  ajustandoIndice?: number | null
  /** Layout tipo Word (A4, toolbar completa, fullscreen). */
  modoWord?: boolean
}

/**
 * Editor com barra de formatação markdown-compatível com export PDF/DOCX.
 * Marcadores <<<TAG>>> viram divisores visuais não editáveis / não selecionáveis.
 * Tags SD_LOCK_* / SD_STRUCT_* travam o trecho seguinte.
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
  modoWord = false,
}: Props) {
  const [promptIdx, setPromptIdx] = useState<number | null>(null)
  const [promptTxt, setPromptTxt] = useState('')
  const [escopo, setEscopo] = useState<EscopoAjusteIa>('paragrafo')
  const [pending, setPending] = useState<PendingAjuste | null>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [hist, setHist] = useState<string[]>([value])
  const [histIdx, setHistIdx] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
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

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!modoWord) return
      if (e.key === 'F11') {
        e.preventDefault()
        setFullscreen((v) => !v)
      }
      if (e.key === 'Escape' && fullscreen) {
        e.preventDefault()
        setFullscreen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modoWord, fullscreen])

  const emitir = useCallback(
    (next: SegmentoPeticao[]) => {
      setLocalSegs(next)
      if (!syncingFromProp.current) {
        const rebuilt = remontarPeticao(next)
        onChange(rebuilt)
        setHist((h) => {
          const sliced = h.slice(0, histIdx + 1)
          sliced.push(rebuilt)
          return sliced.slice(-40)
        })
        setHistIdx((i) => Math.min(i + 1, 39))
      }
    },
    [onChange, histIdx],
  )

  function undo() {
    if (histIdx <= 0) return
    const nextIdx = histIdx - 1
    setHistIdx(nextIdx)
    onChange(hist[nextIdx] || value)
  }

  function redo() {
    if (histIdx >= hist.length - 1) return
    const nextIdx = histIdx + 1
    setHistIdx(nextIdx)
    onChange(hist[nextIdx] || value)
  }

  const btnStyle = {
    border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.1)',
    color: isLight ? '#374151' : '#aaa',
    background: isLight ? '#fff' : 'rgba(255,255,255,0.03)',
  }

  function marcadorAntesDoTexto(idx: number): string | null {
    for (let i = idx - 1; i >= 0; i--) {
      const s = localSegs[i]
      if (s?.tipo === 'marcador') return s.tag
      if (s?.tipo === 'texto' && s.texto.trim()) return null
    }
    return null
  }

  function segmentoTravado(idx: number): boolean {
    const tag = marcadorAntesDoTexto(idx)
    if (!tag) return false
    return isTagLockAdvogado(tag) || isTagEstrutural(tag)
  }

  function indiceTextoAtivo(): number {
    const active = document.activeElement
    for (const [i, el] of textoRefs.current.entries()) {
      if (el === active) return i
    }
    return localSegs.findIndex((s) => s.tipo === 'texto')
  }

  function wrapSelection(before: string, after: string = before) {
    if (readOnly) return
    const idx = indiceTextoAtivo()
    if (idx < 0 || segmentoTravado(idx)) {
      if (idx < 0) onChange(value + before + after)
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
    if (segmentoTravado(idx)) return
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
  }

  function alinhar(modo: 'left' | 'center' | 'right' | 'justify') {
    if (readOnly) return
    const idx = indiceTextoAtivo()
    if (segmentoTravado(idx)) return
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
            : modo === 'justify'
              ? ':::justify\n\n:::'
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
        .replace(/^:::justify\n?/i, '')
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
    if (segmentoTravado(idx)) return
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
  }

  function onTextoChange(idx: number, texto: string) {
    if (segmentoTravado(idx)) return
    emitir(
      localSegs.map((s, i) =>
        i === idx && s.tipo === 'texto' ? { ...s, texto } : s,
      ),
    )
  }

  function trechoParaAjuste(idx: number, esc: EscopoAjusteIa): string {
    if (esc === 'documento') {
      return localSegs
        .map((s, i) => {
          if (s.tipo !== 'texto') return ''
          if (segmentoTravado(i)) return ''
          return s.texto
        })
        .filter(Boolean)
        .join('\n\n')
        .trim()
    }
    const el = textoRefs.current.get(idx)
    const seg = localSegs[idx]
    if (
      esc === 'selecao' &&
      el &&
      el.selectionStart !== el.selectionEnd
    ) {
      return el.value.slice(el.selectionStart, el.selectionEnd).trim()
    }
    if (seg?.tipo === 'texto') return seg.texto.trim()
    return value.trim()
  }

  function onKeyDownTexto(
    e: ReactKeyboardEvent<HTMLTextAreaElement>,
    idx: number,
  ) {
    const el = e.currentTarget
    const seg = localSegs[idx]
    if (!seg || seg.tipo !== 'texto') return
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

  async function solicitarAjuste(idx: number) {
    if (!onAjustarTrecho || !promptTxt.trim()) return
    if (segmentoTravado(idx) && escopo !== 'documento') return
    const instrucao = promptTxt.trim()
    const trecho = trechoParaAjuste(idx, escopo)
    if (!trecho) return
    const textoAnt =
      localSegs
        .slice(0, idx)
        .filter((s) => s.tipo === 'texto')
        .map((s) => (s.tipo === 'texto' ? s.texto : ''))
        .pop() || ''
    const textoSeg = localSegs.slice(idx + 1).find((s) => s.tipo === 'texto')
    const seguinte =
      textoSeg && textoSeg.tipo === 'texto' ? textoSeg.texto : ''
    const novo = await onAjustarTrecho({
      trecho,
      anterior: textoAnt,
      seguinte,
      indice: idx,
      instrucao,
      escopo,
    })
    setPromptIdx(null)
    setPromptTxt('')
    if (novo == null) return
    if (novo.trim() === trecho.trim()) {
      setPending({ indice: idx, antes: trecho, depois: novo, escopo })
      return
    }
    setPending({ indice: idx, antes: trecho, depois: novo, escopo })
  }

  function aceitarPending() {
    if (!pending) return
    const { indice, antes, depois, escopo: esc } = pending
    if (esc === 'documento') {
      // Substitui trechos editáveis concatenados de forma conservadora
      let remaining = depois
      const next = localSegs.map((s, i) => {
        if (s.tipo !== 'texto' || segmentoTravado(i)) return s
        // Atribui o documento inteiro ao primeiro trecho editável
        if (i === indice || (indice < 0 && i === localSegs.findIndex((x) => x.tipo === 'texto' && !segmentoTravado(localSegs.indexOf(x))))) {
          const out = { ...s, texto: remaining }
          remaining = ''
          return out
        }
        if (!remaining) return { ...s, texto: '' }
        return s
      })
      // Simplificação: coloca o texto ajustado no segmento índice
      const idx =
        indice >= 0
          ? indice
          : localSegs.findIndex((s, i) => s.tipo === 'texto' && !segmentoTravado(i))
      if (idx >= 0) {
        emitir(
          localSegs.map((s, i) =>
            i === idx && s.tipo === 'texto' ? { ...s, texto: depois } : s,
          ),
        )
      }
    } else if (esc === 'selecao') {
      const seg = localSegs[indice]
      if (seg?.tipo === 'texto' && seg.texto.includes(antes)) {
        onTextoChange(indice, seg.texto.replace(antes, depois))
      } else {
        onTextoChange(indice, depois)
      }
    } else {
      onTextoChange(indice, depois)
    }
    setPending(null)
  }

  const temMarcadores = localSegs.some((s) => s.tipo === 'marcador')
  const palavras = value.replace(/<<<[^>]+>>>/g, ' ').trim().split(/\s+/).filter(Boolean).length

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
        if (tag === 'SEGURO_DEFESO_V1' || tag === 'SEGURO_DEFESO') {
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

  const shellClass = fullscreen
    ? 'fixed inset-0 z-[300] flex flex-col'
    : 'flex flex-col h-full min-h-0'
  const shellBg = fullscreen
    ? isLight
      ? '#E5E7EB'
      : '#1a1a16'
    : undefined

  return (
    <div
      ref={rootRef}
      className={shellClass}
      style={{ background: shellBg }}
    >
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
          {modoWord && (
            <>
              <button
                type="button"
                title="Desfazer"
                onClick={undo}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5"
                style={btnStyle}
              >
                <Undo2 size={14} />
              </button>
              <button
                type="button"
                title="Refazer"
                onClick={redo}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5"
                style={btnStyle}
              >
                <Redo2 size={14} />
              </button>
              <div
                className="w-px h-5 mx-0.5"
                style={{ background: isLight ? '#E5E5E5' : 'rgba(255,255,255,0.1)' }}
              />
              <span
                className="text-[10px] px-1.5 py-1 rounded"
                style={{ ...btnStyle, fontFamily: '"Times New Roman", Times, serif' }}
                title="Fonte"
              >
                Times New Roman
              </span>
              <span className="text-[10px] px-1.5 py-1 rounded" style={btnStyle} title="Tamanho">
                12
              </span>
              <span className="text-[10px] px-1.5 py-1 rounded" style={btnStyle} title="Espaçamento">
                1,5
              </span>
              <div
                className="w-px h-5 mx-0.5"
                style={{ background: isLight ? '#E5E5E5' : 'rgba(255,255,255,0.1)' }}
              />
            </>
          )}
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
          <button
            type="button"
            title="Sublinhado"
            onClick={() => wrapSelection('__', '__')}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5"
            style={btnStyle}
          >
            <Underline size={14} />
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
              if (idx < 0 || segmentoTravado(idx)) {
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
          <button
            type="button"
            title="Justificado"
            onClick={() => alinhar('justify')}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5"
            style={btnStyle}
          >
            <AlignJustify size={14} />
          </button>
          {modoWord && (
            <>
              <div
                className="w-px h-5 mx-0.5"
                style={{ background: isLight ? '#E5E5E5' : 'rgba(255,255,255,0.1)' }}
              />
              <button
                type="button"
                title="Zoom −"
                onClick={() => setZoom((z) => Math.max(0.7, z - 0.1))}
                className="h-8 px-2 rounded-lg text-[11px]"
                style={btnStyle}
              >
                −
              </button>
              <button
                type="button"
                title="Zoom +"
                onClick={() => setZoom((z) => Math.min(1.4, z + 0.1))}
                className="h-8 px-2 rounded-lg text-[11px]"
                style={btnStyle}
              >
                +
              </button>
              <button
                type="button"
                title={fullscreen ? 'Sair da tela cheia (Esc)' : 'Tela cheia (F11)'}
                onClick={() => setFullscreen((v) => !v)}
                className="h-8 px-2 rounded-lg flex items-center gap-1 text-[11px] font-medium"
                style={btnStyle}
              >
                {fullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                Tela cheia
              </button>
            </>
          )}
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
                  setPending(null)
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
        className={`w-full flex-1 min-h-0 overflow-y-auto ${
          modoWord ? 'p-4 sm:p-6' : 'p-3'
        }`}
        style={{
          minHeight: modoWord ? undefined : minHeight,
          maxHeight: modoWord && !fullscreen ? '70vh' : undefined,
          background: modoWord
            ? isLight
              ? '#D1D5DB'
              : '#1a1a16'
            : undefined,
        }}
        aria-label={ariaLabel}
        role="textbox"
        aria-multiline="true"
      >
        <div
          className={modoWord ? 'mx-auto shadow-lg' : ''}
          style={
            modoWord
              ? {
                  width: 'min(210mm, 100%)',
                  minHeight: '297mm',
                  background: isLight ? '#FFFEFA' : '#14120E',
                  padding: '18mm 16mm',
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top center',
                  fontFamily: '"Times New Roman", Times, serif',
                  fontSize: 12,
                  lineHeight: 1.5,
                }
              : undefined
          }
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
                className="w-full min-h-[380px] p-1 text-xs leading-relaxed resize-y outline-none bg-transparent"
                style={{
                  color: isLight ? '#374151' : '#ccc',
                  opacity: streaming ? 0.85 : 1,
                  fontFamily: modoWord
                    ? '"Times New Roman", Times, serif'
                    : 'ui-monospace, monospace',
                }}
                spellCheck={true}
              />
              {promptIdx === 0 && onAjustarTrecho && !readOnly && !streaming ? (
                <CaixaAjusteIa
                  isLight={isLight}
                  promptTxt={promptTxt}
                  setPromptTxt={setPromptTxt}
                  escopo={escopo}
                  setEscopo={setEscopo}
                  loading={ajustandoIndice === 0}
                  onAplicar={() => void solicitarAjuste(0)}
                  onCancelar={() => {
                    setPromptIdx(null)
                    setPromptTxt('')
                  }}
                />
              ) : null}
              {pending && pending.indice === 0 ? (
                <PainelSugestaoAjuste
                  isLight={isLight}
                  pending={pending}
                  onAceitar={aceitarPending}
                  onRecusar={() => setPending(null)}
                />
              ) : null}
            </div>
          ) : (
            localSegs.map((seg, idx) => {
              if (indicesOcultos.has(idx)) return null
              if (seg.tipo === 'marcador') {
                const lock = isTagLockAdvogado(seg.tag)
                return (
                  <div
                    key={`m-${idx}-${seg.tag}`}
                    contentEditable={false}
                    suppressContentEditableWarning
                    role="separator"
                    aria-label={labelMarcador(seg.tag)}
                    data-marcador={seg.tag}
                    className="select-none pointer-events-none my-2 flex items-center gap-2 user-select-none"
                    style={{ userSelect: 'none', WebkitUserSelect: 'none' }}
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
                        color: lock
                          ? '#B45309'
                          : isLight
                            ? 'rgba(120,90,20,0.75)'
                            : 'rgba(212,175,55,0.65)',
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

              const travado = segmentoTravado(idx)
              if (travado) {
                const tag = marcadorAntesDoTexto(idx) || ''
                const ehAdv = isTagLockAdvogado(tag)
                return (
                  <div
                    key={`t-${idx}`}
                    className="mb-2 rounded-lg p-2"
                    style={{
                      background: ehAdv
                        ? isLight
                          ? 'rgba(245,158,11,0.08)'
                          : 'rgba(245,158,11,0.1)'
                        : isLight
                          ? 'rgba(0,0,0,0.03)'
                          : 'rgba(255,255,255,0.03)',
                      border: ehAdv
                        ? '1px solid rgba(245,158,11,0.35)'
                        : isLight
                          ? '1px solid #EDEDED'
                          : '1px solid rgba(255,255,255,0.06)',
                    }}
                  >
                    {ehAdv ? (
                      <p
                        className="text-[10px] font-semibold mb-1"
                        style={{ color: '#B45309' }}
                      >
                        Texto do advogado — não editável pela IA
                      </p>
                    ) : null}
                    <div
                      className="text-xs leading-relaxed whitespace-pre-wrap"
                      style={{
                        color: isLight ? '#374151' : '#ccc',
                        fontFamily: modoWord
                          ? '"Times New Roman", Times, serif'
                          : undefined,
                      }}
                    >
                      {seg.texto}
                    </div>
                  </div>
                )
              }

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
                      fontFamily: '"Times New Roman", Times, serif',
                      lineHeight: modoWord ? 1.5 : undefined,
                    }}
                    spellCheck={true}
                    rows={1}
                  />
                  {!readOnly &&
                    !streaming &&
                    onAjustarTrecho &&
                    seg.texto.trim().length > 40 && (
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
                            setPending(null)
                          }}
                        >
                          <Sparkles size={10} />
                          {ajustandoIndice === idx ? 'Ajustando…' : 'Ajustar com IA'}
                        </button>
                      </div>
                    )}
                  {promptIdx === idx && (
                    <CaixaAjusteIa
                      isLight={isLight}
                      promptTxt={promptTxt}
                      setPromptTxt={setPromptTxt}
                      escopo={escopo}
                      setEscopo={setEscopo}
                      loading={ajustandoIndice === idx}
                      onAplicar={() => void solicitarAjuste(idx)}
                      onCancelar={() => {
                        setPromptIdx(null)
                        setPromptTxt('')
                      }}
                    />
                  )}
                  {pending && pending.indice === idx ? (
                    <PainelSugestaoAjuste
                      isLight={isLight}
                      pending={pending}
                      onAceitar={aceitarPending}
                      onRecusar={() => setPending(null)}
                    />
                  ) : null}
                </div>
              )
            })
          )}
        </div>
      </div>

      {modoWord ? (
        <div
          className="flex-shrink-0 flex items-center justify-between px-3 py-1.5 text-[10px]"
          style={{
            borderTop: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.06)',
            color: isLight ? '#6B7280' : '#888',
            background: isLight ? '#FAFAFA' : 'rgba(255,255,255,0.02)',
          }}
        >
          <span>{palavras} palavras</span>
          <span>Espaçamento 1,5 · Times 12pt</span>
        </div>
      ) : null}
    </div>
  )
}

function CaixaAjusteIa({
  isLight,
  promptTxt,
  setPromptTxt,
  escopo,
  setEscopo,
  loading,
  onAplicar,
  onCancelar,
}: {
  isLight?: boolean
  promptTxt: string
  setPromptTxt: (v: string) => void
  escopo: EscopoAjusteIa
  setEscopo: (v: EscopoAjusteIa) => void
  loading: boolean
  onAplicar: () => void
  onCancelar: () => void
}) {
  return (
    <div
      className="mb-2 p-2 rounded-lg space-y-2"
      style={{
        background: isLight ? '#FAFAFA' : 'rgba(255,255,255,0.04)',
        border: '1px solid rgba(212,175,55,0.25)',
      }}
    >
      <textarea
        value={promptTxt}
        onChange={(e) => setPromptTxt(e.target.value)}
        placeholder='ex.: deixar mais formal, corrigir ortografia'
        className="w-full text-xs bg-transparent outline-none resize-none"
        style={{ color: isLight ? '#333' : '#ddd', minHeight: 48 }}
        rows={2}
      />
      <div className="flex flex-wrap gap-2 items-center">
        <label className="text-[10px]" style={{ color: '#888' }}>
          Escopo:
        </label>
        {(
          [
            ['selecao', 'Seleção'],
            ['paragrafo', 'Parágrafo'],
            ['documento', 'Documento'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setEscopo(id)}
            className="text-[10px] px-2 py-0.5 rounded"
            style={{
              border:
                escopo === id
                  ? '1px solid #D4AF37'
                  : '1px solid rgba(255,255,255,0.12)',
              color: escopo === id ? '#D4AF37' : '#888',
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {loading ? (
        <div className="space-y-2">
          <StatusAnimado ativo etapas={ETAPAS_AJUSTAR_IA} variante="inline" />
          <button
            type="button"
            className="text-[10px] px-2 py-1 rounded"
            style={{ color: '#888' }}
            onClick={onCancelar}
          >
            Cancelar
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            className="text-[10px] px-2 py-1 rounded btn-gold inline-flex items-center gap-1"
            disabled={!promptTxt.trim()}
            onClick={onAplicar}
          >
            Sugerir
          </button>
          <button
            type="button"
            className="text-[10px] px-2 py-1 rounded"
            style={{ color: '#888' }}
            onClick={onCancelar}
          >
            Cancelar
          </button>
        </div>
      )}
    </div>
  )
}

function PainelSugestaoAjuste({
  isLight,
  pending,
  onAceitar,
  onRecusar,
}: {
  isLight?: boolean
  pending: PendingAjuste
  onAceitar: () => void
  onRecusar: () => void
}) {
  const semMudanca = pending.antes.trim() === pending.depois.trim()
  const partes = diffLinhas(pending.antes, pending.depois)
  return (
    <div
      className="mb-3 p-3 rounded-lg space-y-2"
      style={{
        background: isLight ? '#fff' : 'rgba(255,255,255,0.04)',
        border: '1px solid rgba(212,175,55,0.35)',
      }}
    >
      <p className="text-[11px] font-semibold" style={{ color: '#D4AF37' }}>
        {semMudanca ? 'Sem alterações sugeridas' : 'Sugestão da IA (nada aplicado ainda)'}
      </p>
      {!semMudanca ? <DiffHighlight partes={partes} /> : null}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={semMudanca}
          onClick={onAceitar}
          className="text-[11px] px-3 py-1.5 rounded-lg font-bold disabled:opacity-40"
          style={{ background: '#D4AF37', color: '#18213A' }}
        >
          Aceitar
        </button>
        <button
          type="button"
          onClick={onRecusar}
          className="text-[11px] px-3 py-1.5 rounded-lg"
          style={{ color: '#888', border: '1px solid rgba(255,255,255,0.12)' }}
        >
          Recusar
        </button>
      </div>
    </div>
  )
}

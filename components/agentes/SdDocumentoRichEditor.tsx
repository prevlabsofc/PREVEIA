'use client'

/**
 * Editor Word-like (TipTap) sobre folha A4 — petição ou folha de rosto.
 * Autosave com debounce; atalhos Ctrl+B/I/U/Z/Y/S.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextAlign from '@tiptap/extension-text-align'
import {
  TextStyle,
  Color,
  FontFamily,
  FontSize,
  LineHeight,
} from '@tiptap/extension-text-style'
import Highlight from '@tiptap/extension-highlight'
import Placeholder from '@tiptap/extension-placeholder'
import { Table } from '@tiptap/extension-table'
import { TableRow } from '@tiptap/extension-table-row'
import { TableCell } from '@tiptap/extension-table-cell'
import { TableHeader } from '@tiptap/extension-table-header'
import { SdEditorToolbar } from '@/components/agentes/SdEditorToolbar'
import {
  htmlCorpoParaEditor,
  ocultarMarcadoresEstruturaSd,
} from '@/lib/seguro-defeso/edicao-manual'
import '@/components/editor/folha-documento.css'
import '@/components/agentes/sd-documento-editor.css'

export type StatusSalvoEditor =
  | 'idle'
  | 'dirty'
  | 'saving'
  | 'saved'
  | 'error'

type Props = {
  htmlInicial: string
  onSave: (html: string) => Promise<void>
  /** Debounce autosave (ms). */
  debounceMs?: number
  mostrarEstrutura?: boolean
  onMostrarEstruturaChange?: (v: boolean) => void
  isLight?: boolean
  className?: string
  /** Rótulo da área (Petição / Folha). */
  label?: string
}

function contarPalavras(texto: string): number {
  const t = String(texto || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!t) return 0
  return t.split(' ').filter(Boolean).length
}

function formatHora(d: Date): string {
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

export function SdDocumentoRichEditor({
  htmlInicial,
  onSave,
  debounceMs = 2500,
  mostrarEstrutura = false,
  onMostrarEstruturaChange,
  isLight = false,
  className = '',
  label = 'Documento',
}: Props) {
  const [status, setStatus] = useState<StatusSalvoEditor>('idle')
  const [salvoEm, setSalvoEm] = useState<Date | null>(null)
  const [findOpen, setFindOpen] = useState(false)
  const [replaceMode, setReplaceMode] = useState(false)
  const [findQ, setFindQ] = useState('')
  const [replaceQ, setReplaceQ] = useState('')
  const dirtyRef = useRef(false)
  const htmlRef = useRef('')
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onSaveRef = useRef(onSave)
  onSaveRef.current = onSave

  const contentInicial = useMemo(() => {
    const corpo = htmlCorpoParaEditor(htmlInicial)
    return ocultarMarcadoresEstruturaSd(corpo, mostrarEstrutura) || '<p></p>'
  }, [htmlInicial, mostrarEstrutura])

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      TextStyle,
      Color,
      FontFamily,
      FontSize,
      LineHeight,
      Highlight.configure({ multicolor: false }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({
        placeholder: 'Clique no texto e edite como no Word…',
      }),
    ],
    content: contentInicial,
    editorProps: {
      attributes: {
        class:
          'sd-rich-editor outline-none min-h-[240px] prose prose-sm max-w-none',
      },
    },
    onUpdate: ({ editor: ed }) => {
      const next = ed.getHTML()
      htmlRef.current = next
      dirtyRef.current = true
      setStatus('dirty')
      if (saveTimer.current) clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(() => {
        void flushSave()
      }, debounceMs)
    },
  })

  const flushSave = useCallback(async () => {
    if (!dirtyRef.current) return
    const html = htmlRef.current || editor?.getHTML() || ''
    dirtyRef.current = false
    setStatus('saving')
    try {
      await onSaveRef.current(html)
      setSalvoEm(new Date())
      setStatus('saved')
    } catch {
      dirtyRef.current = true
      setStatus('error')
    }
  }, [editor])

  useEffect(() => {
    if (!editor) return
    const next = contentInicial
    if (next === editor.getHTML()) return
    editor.commands.setContent(next, { emitUpdate: false })
    htmlRef.current = next
  }, [contentInicial, editor])

  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
      if (dirtyRef.current) {
        void onSaveRef.current(htmlRef.current)
      }
    }
  }, [])

  useEffect(() => {
    function onVis() {
      if (document.visibilityState === 'hidden') {
        void flushSave()
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [flushSave])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const mod = e.ctrlKey || e.metaKey
      if (!mod || !editor) return
      const k = e.key.toLowerCase()
      if (k === 's') {
        e.preventDefault()
        void flushSave()
      } else if (k === 'f') {
        e.preventDefault()
        setReplaceMode(false)
        setFindOpen(true)
      } else if (k === 'h') {
        e.preventDefault()
        setReplaceMode(true)
        setFindOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editor, flushSave])

  const wordCount = contarPalavras(editor?.getText() || '')

  const statusLabel =
    status === 'saving'
      ? 'Salvando…'
      : status === 'saved' && salvoEm
        ? `Salvo às ${formatHora(salvoEm)}`
        : status === 'dirty'
          ? 'Alterações não salvas'
          : status === 'error'
            ? 'Erro ao salvar'
            : salvoEm
              ? `Salvo às ${formatHora(salvoEm)}`
              : '—'

  const muted = isLight ? '#6B7280' : '#9CA3AF'
  const ink = isLight ? '#111827' : '#F5F5F5'

  function aplicarFind(substituirTodos: boolean) {
    if (!editor || !findQ) return
    const text = editor.getText()
    if (!text.includes(findQ)) return
    if (substituirTodos && replaceMode) {
      const html = editor.getHTML().split(findQ).join(replaceQ)
      editor.commands.setContent(html)
      return
    }
    // Seleciona a 1ª ocorrência no texto plano (aproximação)
    const idx = text.indexOf(findQ)
    if (idx < 0) return
    editor.commands.setTextSelection({
      from: idx + 1,
      to: idx + 1 + findQ.length,
    })
    editor.commands.focus()
  }

  return (
    <div className={`flex h-full min-h-0 flex-col ${className}`}>
      <div className="flex-shrink-0 space-y-2 px-2 pt-2 sm:px-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold" style={{ color: ink }}>
            Editar documento — {label}
          </p>
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: muted }}>
              <input
                type="checkbox"
                checked={mostrarEstrutura}
                onChange={(e) => onMostrarEstruturaChange?.(e.target.checked)}
              />
              Mostrar estrutura
            </label>
            <span
              className="text-[11px] tabular-nums"
              style={{
                color:
                  status === 'error'
                    ? '#B91C1C'
                    : status === 'dirty'
                      ? '#B45309'
                      : muted,
              }}
              aria-live="polite"
            >
              {statusLabel}
            </span>
          </div>
        </div>
        <SdEditorToolbar
          editor={editor}
          wordCount={wordCount}
          onFind={() => {
            setReplaceMode(false)
            setFindOpen(true)
          }}
          onReplace={() => {
            setReplaceMode(true)
            setFindOpen(true)
          }}
        />
        {findOpen ? (
          <div
            className="flex flex-wrap items-center gap-2 rounded-lg border border-black/10 bg-white p-2"
          >
            <input
              autoFocus
              value={findQ}
              onChange={(e) => setFindQ(e.target.value)}
              placeholder="Localizar"
              className="h-8 min-w-[120px] flex-1 rounded border border-black/15 px-2 text-xs text-black"
            />
            {replaceMode ? (
              <input
                value={replaceQ}
                onChange={(e) => setReplaceQ(e.target.value)}
                placeholder="Substituir por"
                className="h-8 min-w-[120px] flex-1 rounded border border-black/15 px-2 text-xs text-black"
              />
            ) : null}
            <button
              type="button"
              className="h-8 rounded bg-black/5 px-2 text-xs font-semibold text-black"
              onClick={() => aplicarFind(false)}
            >
              Localizar
            </button>
            {replaceMode ? (
              <button
                type="button"
                className="h-8 rounded bg-amber-500/20 px-2 text-xs font-semibold text-amber-900"
                onClick={() => aplicarFind(true)}
              >
                Substituir tudo
              </button>
            ) : null}
            <button
              type="button"
              className="h-8 rounded px-2 text-xs text-black/60"
              onClick={() => setFindOpen(false)}
            >
              Fechar
            </button>
          </div>
        ) : null}
      </div>

      <div className="folha-mesa mt-2 min-h-0 flex-1 overflow-auto px-2 pb-4 sm:px-4">
        <div className="folha-pagina sd-folha-editor mx-auto">
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  )
}

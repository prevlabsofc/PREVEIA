'use client'

/**
 * Barra Word-like do editor Seguro-Defeso.
 * Rola na horizontal no mobile.
 */

import { useEffect, useState } from 'react'
import type { Editor } from '@tiptap/react'
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Highlighter,
  Indent,
  Italic,
  List,
  ListOrdered,
  Outdent,
  Redo2,
  Replace,
  Search,
  Table,
  Underline,
  Undo2,
} from 'lucide-react'

const FONTES = [
  'Times New Roman',
  'Arial',
  'Georgia',
  'Courier New',
  'Calibri',
  'Verdana',
]

const TAMANHOS = [
  { label: '10', value: '10pt' },
  { label: '11', value: '11pt' },
  { label: '12', value: '12pt' },
  { label: '14', value: '14pt' },
  { label: '16', value: '16pt' },
  { label: '18', value: '18pt' },
  { label: '24', value: '24pt' },
]

const ESPACAMENTOS = [
  { label: '1,0', value: '1' },
  { label: '1,15', value: '1.15' },
  { label: '1,5', value: '1.5' },
  { label: '2,0', value: '2' },
]

type Props = {
  editor: Editor | null
  onFind?: () => void
  onReplace?: () => void
  wordCount?: number
}

type EditorCmdChain = {
  focus: () => EditorCmdChain
  undo: () => EditorCmdChain
  redo: () => EditorCmdChain
  toggleBold: () => EditorCmdChain
  toggleItalic: () => EditorCmdChain
  toggleUnderline: () => EditorCmdChain
  toggleHighlight: () => EditorCmdChain
  toggleBulletList: () => EditorCmdChain
  toggleOrderedList: () => EditorCmdChain
  setTextAlign: (align: string) => EditorCmdChain
  setFontFamily: (font: string) => EditorCmdChain
  unsetFontFamily: () => EditorCmdChain
  setFontSize: (size: string) => EditorCmdChain
  unsetFontSize: () => EditorCmdChain
  setColor: (color: string) => EditorCmdChain
  toggleHeading: (opts: { level: 1 | 2 | 3 }) => EditorCmdChain
  insertTable: (opts: {
    rows: number
    cols: number
    withHeaderRow?: boolean
  }) => EditorCmdChain
  addRowAfter: () => EditorCmdChain
  addColumnAfter: () => EditorCmdChain
  deleteRow: () => EditorCmdChain
  deleteColumn: () => EditorCmdChain
  deleteTable: () => EditorCmdChain
  setHorizontalRule: () => EditorCmdChain
  sinkListItem: (type: string) => EditorCmdChain
  liftListItem: (type: string) => EditorCmdChain
  updateAttributes: (type: string, attrs: Record<string, unknown>) => EditorCmdChain
  setLineHeight: (value: string) => EditorCmdChain
  run: () => boolean
}

type EditorCan = {
  undo: () => boolean
  redo: () => boolean
}

function chainOf(editor: Editor): EditorCmdChain {
  return editor.chain() as unknown as EditorCmdChain
}

function canOf(editor: Editor): EditorCan {
  return editor.can() as unknown as EditorCan
}

function Btn({
  active,
  disabled,
  onClick,
  title,
  children,
}: {
  active?: boolean
  disabled?: boolean
  onClick: () => void
  title: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded transition-colors disabled:opacity-40 ${
        active
          ? 'bg-amber-500/20 text-amber-900'
          : 'text-black/70 hover:bg-black/5'
      }`}
    >
      {children}
    </button>
  )
}

function Sep() {
  return (
    <span
      className="mx-0.5 h-5 w-px flex-shrink-0 bg-black/10"
      aria-hidden
    />
  )
}

export function SdEditorToolbar({
  editor,
  onFind,
  onReplace,
  wordCount = 0,
}: Props) {
  const [, setTick] = useState(0)

  useEffect(() => {
    if (!editor) return
    const bump = () => setTick((n) => n + 1)
    editor.on('selectionUpdate', bump)
    editor.on('transaction', bump)
    return () => {
      editor.off('selectionUpdate', bump)
      editor.off('transaction', bump)
    }
  }, [editor])

  if (!editor) return null
  const chain = () => chainOf(editor)
  const can = canOf(editor)

  return (
    <div className="flex items-center gap-1 overflow-x-auto overscroll-x-contain rounded-lg border border-black/10 bg-white p-1.5 scrollbar-thin">
      <Btn
        title="Desfazer (Ctrl+Z)"
        disabled={!can.undo()}
        onClick={() => chain().focus().undo().run()}
      >
        <Undo2 className="h-4 w-4" />
      </Btn>
      <Btn
        title="Refazer (Ctrl+Y)"
        disabled={!can.redo()}
        onClick={() => chain().focus().redo().run()}
      >
        <Redo2 className="h-4 w-4" />
      </Btn>

      <Sep />

      <select
        title="Fonte"
        className="h-8 max-w-[130px] flex-shrink-0 rounded border border-black/10 bg-transparent px-1.5 text-xs"
        value={editor.getAttributes('textStyle').fontFamily || ''}
        onChange={(e) => {
          const v = e.target.value
          if (!v) chain().focus().unsetFontFamily().run()
          else chain().focus().setFontFamily(v).run()
        }}
      >
        <option value="">Fonte</option>
        {FONTES.map((f) => (
          <option key={f} value={f} style={{ fontFamily: f }}>
            {f}
          </option>
        ))}
      </select>

      <select
        title="Tamanho"
        className="h-8 flex-shrink-0 rounded border border-black/10 bg-transparent px-1.5 text-xs"
        value={editor.getAttributes('textStyle').fontSize || ''}
        onChange={(e) => {
          const v = e.target.value
          if (!v) chain().focus().unsetFontSize().run()
          else chain().focus().setFontSize(v).run()
        }}
      >
        <option value="">Tam.</option>
        {TAMANHOS.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </select>

      <Sep />

      <Btn
        title="Negrito (Ctrl+B)"
        active={editor.isActive('bold')}
        onClick={() => chain().focus().toggleBold().run()}
      >
        <Bold className="h-4 w-4" />
      </Btn>
      <Btn
        title="Itálico (Ctrl+I)"
        active={editor.isActive('italic')}
        onClick={() => chain().focus().toggleItalic().run()}
      >
        <Italic className="h-4 w-4" />
      </Btn>
      <Btn
        title="Sublinhado (Ctrl+U)"
        active={editor.isActive('underline')}
        onClick={() => chain().focus().toggleUnderline().run()}
      >
        <Underline className="h-4 w-4" />
      </Btn>

      <label
        title="Cor do texto"
        className="inline-flex h-8 w-8 flex-shrink-0 cursor-pointer items-center justify-center rounded hover:bg-black/5"
      >
        <span className="text-[10px] font-bold leading-none">A</span>
        <input
          type="color"
          className="sr-only"
          value={editor.getAttributes('textStyle').color || '#000000'}
          onChange={(e) => chain().focus().setColor(e.target.value).run()}
        />
      </label>

      <Btn
        title="Realce"
        active={editor.isActive('highlight')}
        onClick={() => chain().focus().toggleHighlight().run()}
      >
        <Highlighter className="h-4 w-4" />
      </Btn>

      <Sep />

      <Btn
        title="Alinhar à esquerda"
        active={editor.isActive({ textAlign: 'left' })}
        onClick={() => chain().focus().setTextAlign('left').run()}
      >
        <AlignLeft className="h-4 w-4" />
      </Btn>
      <Btn
        title="Centralizar"
        active={editor.isActive({ textAlign: 'center' })}
        onClick={() => chain().focus().setTextAlign('center').run()}
      >
        <AlignCenter className="h-4 w-4" />
      </Btn>
      <Btn
        title="Alinhar à direita"
        active={editor.isActive({ textAlign: 'right' })}
        onClick={() => chain().focus().setTextAlign('right').run()}
      >
        <AlignRight className="h-4 w-4" />
      </Btn>
      <Btn
        title="Justificar"
        active={editor.isActive({ textAlign: 'justify' })}
        onClick={() => chain().focus().setTextAlign('justify').run()}
      >
        <AlignJustify className="h-4 w-4" />
      </Btn>

      <Sep />

      <Btn
        title="Lista com marcadores"
        active={editor.isActive('bulletList')}
        onClick={() => chain().focus().toggleBulletList().run()}
      >
        <List className="h-4 w-4" />
      </Btn>
      <Btn
        title="Lista numerada"
        active={editor.isActive('orderedList')}
        onClick={() => chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="h-4 w-4" />
      </Btn>
      <Btn
        title="Aumentar recuo"
        onClick={() => chain().focus().sinkListItem('listItem').run()}
      >
        <Indent className="h-4 w-4" />
      </Btn>
      <Btn
        title="Diminuir recuo"
        onClick={() => chain().focus().liftListItem('listItem').run()}
      >
        <Outdent className="h-4 w-4" />
      </Btn>

      <Sep />

      <select
        title="Espaçamento de linha"
        className="h-8 flex-shrink-0 rounded border border-black/10 bg-transparent px-1.5 text-xs"
        defaultValue="1.5"
        onChange={(e) => {
          const v = e.target.value
          chain().focus().setLineHeight(v).run()
        }}
      >
        {ESPACAMENTOS.map((e) => (
          <option key={e.value} value={e.value}>
            {e.label}
          </option>
        ))}
      </select>

      <select
        title="Título"
        className="h-8 flex-shrink-0 rounded border border-black/10 bg-transparent px-1.5 text-xs"
        value={
          editor.isActive('heading', { level: 1 })
            ? '1'
            : editor.isActive('heading', { level: 2 })
              ? '2'
              : editor.isActive('heading', { level: 3 })
                ? '3'
                : ''
        }
        onChange={(e) => {
          const v = e.target.value
          if (!v) return
          const level = Number(v) as 1 | 2 | 3
          chain().focus().toggleHeading({ level }).run()
        }}
      >
        <option value="">Texto</option>
        <option value="1">Título 1</option>
        <option value="2">Título 2</option>
        <option value="3">Título 3</option>
      </select>

      <Sep />

      <Btn
        title="Inserir tabela"
        onClick={() =>
          chain()
            .focus()
            .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
            .run()
        }
      >
        <Table className="h-4 w-4" />
      </Btn>
      <button
        type="button"
        title="Linha na tabela"
        className="h-8 flex-shrink-0 rounded px-1.5 text-[10px] font-semibold text-black/70 hover:bg-black/5"
        onClick={() => chain().focus().addRowAfter().run()}
      >
        +lin
      </button>
      <button
        type="button"
        title="Coluna na tabela"
        className="h-8 flex-shrink-0 rounded px-1.5 text-[10px] font-semibold text-black/70 hover:bg-black/5"
        onClick={() => chain().focus().addColumnAfter().run()}
      >
        +col
      </button>

      <Sep />

      <button
        type="button"
        title="Quebra de página"
        className="h-8 flex-shrink-0 rounded px-1.5 text-[10px] font-semibold text-black/70 hover:bg-black/5"
        onClick={() => chain().focus().setHorizontalRule().run()}
      >
        ¶página
      </button>

      <Btn title="Localizar (Ctrl+F)" onClick={() => onFind?.()}>
        <Search className="h-4 w-4" />
      </Btn>
      <Btn title="Substituir (Ctrl+H)" onClick={() => onReplace?.()}>
        <Replace className="h-4 w-4" />
      </Btn>

      <Sep />

      <span
        className="flex-shrink-0 px-1.5 text-[10px] tabular-nums text-black/50"
        title="Contagem de palavras"
      >
        {wordCount} palav.
      </span>
    </div>
  )
}

'use client'

import type { Editor } from '@tiptap/react'
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Redo2,
  Underline,
  Undo2,
} from 'lucide-react'

const FONTES = [
  'Arial',
  'Times New Roman',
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

type Props = {
  editor: Editor | null
}

/** Chain tipado com comandos das extensões (TipTap não amplia ChainedCommands sem module augmentation). */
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
      className={`inline-flex h-8 w-8 items-center justify-center rounded transition-colors disabled:opacity-40 ${
        active
          ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
          : 'text-black/70 hover:bg-black/5 dark:text-white/70 dark:hover:bg-white/10'
      }`}
    >
      {children}
    </button>
  )
}

export function EditorToolbar({ editor }: Props) {
  if (!editor) return null
  const chain = () => chainOf(editor)
  const can = canOf(editor)

  return (
    <div className="flex flex-wrap items-center gap-1 rounded-lg border border-black/10 bg-white/70 p-1.5 dark:border-white/10 dark:bg-white/5">
      <Btn
        title="Desfazer"
        disabled={!can.undo()}
        onClick={() => chain().focus().undo().run()}
      >
        <Undo2 className="h-4 w-4" />
      </Btn>
      <Btn
        title="Refazer"
        disabled={!can.redo()}
        onClick={() => chain().focus().redo().run()}
      >
        <Redo2 className="h-4 w-4" />
      </Btn>

      <Sep />

      <Btn
        title="Negrito"
        active={editor.isActive('bold')}
        onClick={() => chain().focus().toggleBold().run()}
      >
        <Bold className="h-4 w-4" />
      </Btn>
      <Btn
        title="Itálico"
        active={editor.isActive('italic')}
        onClick={() => chain().focus().toggleItalic().run()}
      >
        <Italic className="h-4 w-4" />
      </Btn>
      <Btn
        title="Sublinhado"
        active={editor.isActive('underline')}
        onClick={() => chain().focus().toggleUnderline().run()}
      >
        <Underline className="h-4 w-4" />
      </Btn>
      <Btn
        title="Grifar / marcar"
        active={editor.isActive('highlight')}
        onClick={() => chain().focus().toggleHighlight().run()}
      >
        <Highlighter className="h-4 w-4" />
      </Btn>

      <Sep />

      <Btn
        title="Lista"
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

      <select
        title="Fonte"
        className="h-8 max-w-[140px] rounded border border-black/10 bg-transparent px-1.5 text-xs dark:border-white/15"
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
        className="h-8 rounded border border-black/10 bg-transparent px-1.5 text-xs dark:border-white/15"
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
    </div>
  )
}

function Sep() {
  return <span className="mx-0.5 h-5 w-px bg-black/10 dark:bg-white/15" aria-hidden />
}

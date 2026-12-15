/**
 * Lista canônica de extensões TipTap do editor de petição (paridade com prévia).
 */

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
import {
  CampoDadoMark,
  CompletarNode,
  PeticaoBlockDiv,
  PeticaoImage,
  PeticaoInlineSpan,
  PeticaoParagraph,
} from '@/lib/editor/peticao-tiptap-extensions'

export function extensoesEditorPeticao(opts?: { placeholder?: string }) {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      paragraph: false,
    }),
    PeticaoParagraph,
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
    PeticaoBlockDiv,
    PeticaoImage,
    CompletarNode,
    CampoDadoMark,
    PeticaoInlineSpan,
    Placeholder.configure({
      placeholder: opts?.placeholder || 'Clique no texto e edite como no Word…',
    }),
  ]
}

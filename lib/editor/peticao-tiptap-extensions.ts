/**
 * Extensões TipTap para preservar blocos da petição montada
 * (cabeçalho, timeline, quadro, provas, faixas, imagens, [COMPLETAR]).
 * Sem dependência nova: Image/Div/Completar/CampoDado locais.
 */

import { Mark, Node, mergeAttributes } from '@tiptap/core'
import { Paragraph } from '@tiptap/extension-paragraph'

const ATTRS_COMUNS = {
  class: { default: null as string | null },
  style: { default: null as string | null },
  id: { default: null as string | null },
  role: { default: null as string | null },
  'data-pdf-block': { default: null as string | null },
  'data-pdf-nome': { default: null as string | null },
  'data-pdf-keep-with-next': { default: null as string | null },
  'data-pdf-quebra': { default: null as string | null },
  'data-pdf-prova': { default: null as string | null },
  'data-campo': { default: null as string | null },
  'data-editado-mao': { default: null as string | null },
  'data-bloco': { default: null as string | null },
  'aria-label': { default: null as string | null },
} as const

function attrsDeElemento(el: HTMLElement): Record<string, string | null> {
  const out: Record<string, string | null> = {}
  for (const key of Object.keys(ATTRS_COMUNS)) {
    out[key] = el.getAttribute(key)
  }
  return out
}

const CLASSES_BLOCO =
  /\b(sm-timeline|sm-header|sm-table-wrap|sm-provas|sm-provas-bloco|sm-anexo|sm-anexo-bloco|sm-nota|sm-endereco|sm-main-title|sm-sub-title|sm-section-bar|sm-body|sm-sheet|sm-fecho-bloco|sm-secao-vi|sm-meta-box|sm-prioridade|keep-together|pdf-page|sm-rural|seguro-defeso|sm-sign|sm-local-data|sm-tl-title|sm-table-caption|sm-anexo-title)\b/i

/** Div estrutural da petição — TipTap não descarta. */
export const PeticaoBlockDiv = Node.create({
  name: 'peticaoBlockDiv',
  group: 'block',
  content: 'block*',
  defining: true,
  isolating: false,
  addAttributes() {
    return { ...ATTRS_COMUNS }
  },
  parseHTML() {
    return [
      {
        tag: 'div',
        getAttrs: (node) => {
          if (!(node instanceof HTMLElement)) return false
          const cls = node.getAttribute('class') || ''
          if (
            CLASSES_BLOCO.test(cls) ||
            node.hasAttribute('data-pdf-block') ||
            node.hasAttribute('data-bloco') ||
            node.hasAttribute('data-pdf-nome')
          ) {
            return attrsDeElemento(node)
          }
          // div genérico com style de borda/quadro
          const st = node.getAttribute('style') || ''
          if (/border\s*:/i.test(st) && /padding/i.test(st)) {
            return attrsDeElemento(node)
          }
          return false
        },
      },
    ]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes), 0]
  },
})

/** Imagem (logo, figura) sem pacote extra. */
export const PeticaoImage = Node.create({
  name: 'peticaoImage',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: null as string | null },
      alt: { default: '' },
      title: { default: null as string | null },
      class: { default: null as string | null },
      style: { default: null as string | null },
      width: { default: null as string | null },
      height: { default: null as string | null },
    }
  },
  parseHTML() {
    return [{ tag: 'img[src]' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['img', mergeAttributes(HTMLAttributes)]
  },
})

/** Caixa amarela [COMPLETAR: campo] — editável. */
export const CompletarNode = Node.create({
  name: 'completarCampo',
  group: 'inline',
  inline: true,
  atom: false,
  content: 'text*',
  addAttributes() {
    return {
      campo: { default: 'dado' },
      class: { default: 'sm-completar' },
    }
  },
  parseHTML() {
    return [
      {
        tag: 'span[data-completar]',
        getAttrs: (node) => {
          if (!(node instanceof HTMLElement)) return false
          return {
            campo: node.getAttribute('data-completar') || 'dado',
            class: node.getAttribute('class') || 'sm-completar',
          }
        },
      },
    ]
  },
  renderHTML({ HTMLAttributes }) {
    const campo = String(HTMLAttributes.campo || 'dado')
    return [
      'span',
      mergeAttributes(
        {
          'data-completar': campo,
          class: 'sm-completar',
          style:
            'background:#FEF08A;border:1px dashed #CA8A04;padding:0 3px;font-weight:600;color:#854D0E;',
          title: `Completar: ${campo}`,
        },
        HTMLAttributes,
      ),
      0,
    ]
  },
})

/** Marca de campo vindo dos dados (atualizável sem apagar edição manual). */
export const CampoDadoMark = Mark.create({
  name: 'campoDado',
  inclusive: false,
  addAttributes() {
    return {
      campo: { default: null as string | null },
      editadoMao: { default: false },
    }
  },
  parseHTML() {
    return [
      {
        tag: 'span[data-campo]',
        getAttrs: (node) => {
          if (!(node instanceof HTMLElement)) return false
          return {
            campo: node.getAttribute('data-campo'),
            editadoMao: node.getAttribute('data-editado-mao') === '1',
          }
        },
      },
    ]
  },
  renderHTML({ HTMLAttributes }) {
    const editado = Boolean(HTMLAttributes.editadoMao)
    return [
      'span',
      mergeAttributes({
        'data-campo': HTMLAttributes.campo,
        'data-editado-mao': editado ? '1' : null,
        class: editado ? 'sm-campo-editado-mao' : 'sm-campo-dado',
        title: editado ? 'Editado à mão — não atualiza automaticamente' : undefined,
      }),
      0,
    ]
  },
})

/** Parágrafo preserva class/style/data-* da petição. */
export const PeticaoParagraph = Paragraph.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...ATTRS_COMUNS,
    }
  },
})

/** Span genérico com atributos (subtítulos inline, checks). */
export const PeticaoInlineSpan = Node.create({
  name: 'peticaoInlineSpan',
  group: 'inline',
  inline: true,
  content: 'inline*',
  addAttributes() {
    return {
      class: { default: null as string | null },
      style: { default: null as string | null },
      'data-campo': { default: null as string | null },
      'data-editado-mao': { default: null as string | null },
    }
  },
  parseHTML() {
    return [
      {
        tag: 'span',
        getAttrs: (node) => {
          if (!(node instanceof HTMLElement)) return false
          if (node.hasAttribute('data-completar')) return false
          if (node.hasAttribute('data-campo')) return false
          const cls = node.getAttribute('class') || ''
          const st = node.getAttribute('style') || ''
          if (!cls && !st) return false
          if (/sm-completar|sm-campo/.test(cls)) return false
          return {
            class: cls || null,
            style: st || null,
            'data-campo': node.getAttribute('data-campo'),
            'data-editado-mao': node.getAttribute('data-editado-mao'),
          }
        },
      },
    ]
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes), 0]
  },
})

/**
 * Projeção ConteudoSeguroDefeso ↔ texto editável com markers.
 * Storage permanece MARKER + JSON; o editor nunca mostra JSON cru.
 * Os 3 textos do advogado e blocos estruturais ficam travados.
 */

import { MARKER_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'
import type {
  BlocoSeguroDefeso,
  ConteudoSeguroDefeso,
} from '@/lib/seguro-defeso/tipos'
import {
  isSeguroDefesoStructured,
  parseConteudoSeguroDefeso,
  serializarConteudoSeguroDefeso,
} from '@/lib/seguro-defeso/montar-conteudo'

export const MARKER_PROJ_PREFIX = 'SD_'

/** Tags de texto do advogado — nunca editáveis pela IA/editor. */
export const LOCK_TAGS = {
  entrevista: 'SD_LOCK_ENTREVISTA',
  teses: 'SD_LOCK_TESES',
  sintese: 'SD_LOCK_SINTESE',
} as const

/** Fallback textual se o editor TipTap (HTML) não estiver ativo. */
function formatarTimelineTexto(
  titulo: string,
  eventos: { data: string; titulo: string; detalhe?: string }[],
): string {
  const linhas = eventos.map(
    (ev, i) => `${i + 1}. ${ev.data} — ${ev.titulo}${ev.detalhe ? ` (${ev.detalhe})` : ''}`,
  )
  return `${titulo}\n${linhas.join('\n')}`.trim()
}

function formatarQuadroTexto(
  titulo: string,
  rows: { campo: string; valor: string }[],
): string {
  const linhas = rows.map((r) => `${r.campo}: ${r.valor}`)
  return `${titulo}\n${linhas.join('\n')}`.trim()
}

export function isProjecaoEditorSeguroDefeso(text: string): boolean {
  return /<<<\s*SD_[A-Z0-9_]+\s*>>>/i.test(text || '')
}

export function isTagLockAdvogado(tag: string): boolean {
  const u = tag.replace(/^\//, '').toUpperCase()
  return (
    u === LOCK_TAGS.entrevista ||
    u === LOCK_TAGS.teses ||
    u === LOCK_TAGS.sintese
  )
}

export function isTagEstrutural(tag: string): boolean {
  const u = tag.replace(/^\//, '').toUpperCase()
  return u.startsWith('SD_STRUCT_')
}

function pushMarker(parts: string[], tag: string, body: string) {
  parts.push(`<<<${tag}>>>\n${body.trim()}\n`)
}

/**
 * Identifica os 3 blocos do advogado no cap. VI:
 * primeira entrevista + 2 parágrafos seguintes (teses / síntese).
 */
function classificarBlocosVi(blocos: BlocoSeguroDefeso[]): Array<{
  bloco: BlocoSeguroDefeso
  lock?: keyof typeof LOCK_TAGS
}> {
  let vistoEntrevista = false
  let nParasApos = 0
  return blocos.map((bloco) => {
    if (bloco.tipo === 'entrevista' && !vistoEntrevista) {
      vistoEntrevista = true
      return { bloco, lock: 'entrevista' as const }
    }
    if (
      vistoEntrevista &&
      bloco.tipo === 'paragrafo' &&
      nParasApos < 2
    ) {
      nParasApos += 1
      return {
        bloco,
        lock: (nParasApos === 1 ? 'teses' : 'sintese') as keyof typeof LOCK_TAGS,
      }
    }
    return { bloco }
  })
}

function projetarBloco(
  parts: string[],
  item: { bloco: BlocoSeguroDefeso; lock?: keyof typeof LOCK_TAGS },
  secaoId: string,
  idx: number,
  c: ConteudoSeguroDefeso,
) {
  const { bloco, lock } = item
  if (lock) {
    const tag = LOCK_TAGS[lock]
    const texto =
      bloco.tipo === 'entrevista' || bloco.tipo === 'paragrafo'
        ? bloco.texto
        : ''
    pushMarker(parts, tag, texto)
    return
  }
  switch (bloco.tipo) {
    case 'subtitulo':
      pushMarker(parts, `SD_SUB_${secaoId}_${idx}`, bloco.texto)
      break
    case 'paragrafo':
      pushMarker(parts, `SD_P_${secaoId}_${idx}`, bloco.texto)
      break
    case 'citacao':
      pushMarker(parts, `SD_CIT_${secaoId}_${idx}`, bloco.texto)
      break
    case 'entrevista':
      pushMarker(parts, `SD_P_${secaoId}_${idx}`, bloco.texto)
      break
    case 'timeline': {
      const tl = bloco.qual === '01' ? c.timeline01 : c.timeline02
      pushMarker(
        parts,
        `SD_STRUCT_TIMELINE_${bloco.qual}`,
        formatarTimelineTexto(tl.titulo, tl.eventos),
      )
      break
    }
    case 'quadro': {
      const q = bloco.qual === '01' ? c.quadro01 : c.quadro02
      pushMarker(
        parts,
        `SD_STRUCT_QUADRO_${bloco.qual}`,
        formatarQuadroTexto(q.titulo, q.rows),
      )
      break
    }
    case 'figura': {
      const fig = c.figuras[bloco.index]
      pushMarker(
        parts,
        `SD_STRUCT_FIGURA_${bloco.index}`,
        fig
          ? `${fig.titulo}\n${fig.legenda || fig.avisoSemAnexo || ''}`.trim()
          : `[Figura ${bloco.index + 1}]`,
      )
      break
    }
    case 'demonstrativo':
      pushMarker(
        parts,
        'SD_STRUCT_DEMONSTRATIVO',
        c.demonstrativo?.titulo || '[Demonstrativo de cálculo]',
      )
      break
    default:
      break
  }
}

/** Conteúdo estruturado → texto com markers para o rich editor. */
export function conteudoParaTextoEditavel(c: ConteudoSeguroDefeso): string {
  const parts: string[] = []
  pushMarker(parts, 'SD_ENDERECO', c.enderecamento)
  pushMarker(parts, 'SD_QUALIFICACAO', c.qualificacao)
  pushMarker(parts, 'SD_TITULO', c.tituloAcao)
  pushMarker(parts, 'SD_EM_FACE', c.emFace)

  for (const secao of c.secoes) {
    pushMarker(parts, `SD_SECAO_${secao.id}`, secao.titulo)
    const itens =
      secao.id === 'VI'
        ? classificarBlocosVi(secao.blocos)
        : secao.blocos.map((bloco) => ({ bloco }))
    itens.forEach((item, idx) => projetarBloco(parts, item, secao.id, idx, c))
  }

  pushMarker(parts, 'SD_PEDIDOS_INTRO', c.pedidosIntro)
  c.pedidos.forEach((p, i) => {
    pushMarker(parts, `SD_PEDIDO_${i}`, p)
  })
  pushMarker(parts, 'SD_VALOR_CAUSA', c.valorCausaParagrafo)
  pushMarker(parts, 'SD_FECHAMENTO', c.fechamento)
  pushMarker(parts, 'SD_LOCAL_DATA', c.localDataLinha)
  pushMarker(parts, 'SD_ESCRITORIO', c.nomeEscritorio)
  c.assinaturas.forEach((a, i) => {
    pushMarker(parts, `SD_ASSIN_${i}`, `${a.nome}\n${a.oab}`.trim())
  })

  return parts.join('\n').trim() + '\n'
}

type SegmentoProj = { tag: string; texto: string }

function parseProjecao(text: string): SegmentoProj[] {
  const out: SegmentoProj[] = []
  const re = /<<<\s*(SD_[A-Z0-9_]+)\s*>>>/gi
  let last = 0
  let lastTag: string | null = null
  let m: RegExpExecArray | null
  const raw = String(text || '')
  while ((m = re.exec(raw)) !== null) {
    if (lastTag != null) {
      out.push({
        tag: lastTag,
        texto: raw.slice(last, m.index).replace(/^\n/, '').replace(/\n$/, ''),
      })
    }
    lastTag = m[1]!.toUpperCase()
    last = m.index + m[0].length
  }
  if (lastTag != null) {
    out.push({
      tag: lastTag,
      texto: raw.slice(last).replace(/^\n/, '').replace(/\n$/, ''),
    })
  }
  return out
}

function mapaPorTag(segs: SegmentoProj[]): Map<string, string> {
  const map = new Map<string, string>()
  for (const s of segs) map.set(s.tag, s.texto)
  return map
}

function aplicarTextoBloco(
  bloco: BlocoSeguroDefeso,
  texto: string | undefined,
  lock?: boolean,
): BlocoSeguroDefeso {
  if (lock || texto == null) return bloco
  switch (bloco.tipo) {
    case 'subtitulo':
    case 'paragrafo':
    case 'citacao':
    case 'entrevista':
      return { ...bloco, texto }
    default:
      return bloco
  }
}

/**
 * Texto editável + base → ConteudoSeguroDefeso (locks/estruturas preservados da base).
 */
export function textoEditavelParaConteudo(
  text: string,
  base: ConteudoSeguroDefeso,
): ConteudoSeguroDefeso {
  const map = mapaPorTag(parseProjecao(text))
  const next: ConteudoSeguroDefeso = {
    ...base,
    enderecamento: map.get('SD_ENDERECO') ?? base.enderecamento,
    qualificacao: map.get('SD_QUALIFICACAO') ?? base.qualificacao,
    tituloAcao: map.get('SD_TITULO') ?? base.tituloAcao,
    emFace: map.get('SD_EM_FACE') ?? base.emFace,
    pedidosIntro: map.get('SD_PEDIDOS_INTRO') ?? base.pedidosIntro,
    valorCausaParagrafo: map.get('SD_VALOR_CAUSA') ?? base.valorCausaParagrafo,
    fechamento: map.get('SD_FECHAMENTO') ?? base.fechamento,
    localDataLinha: map.get('SD_LOCAL_DATA') ?? base.localDataLinha,
    nomeEscritorio: map.get('SD_ESCRITORIO') ?? base.nomeEscritorio,
    pedidos: base.pedidos.map(
      (p, i) => map.get(`SD_PEDIDO_${i}`) ?? p,
    ),
    assinaturas: base.assinaturas.map((a, i) => {
      const raw = map.get(`SD_ASSIN_${i}`)
      if (raw == null) return a
      const lines = raw.split(/\n/).map((l) => l.trim()).filter(Boolean)
      return {
        nome: lines[0] || a.nome,
        oab: lines.slice(1).join(' ') || a.oab,
      }
    }),
    secoes: base.secoes.map((secao) => {
      const titulo = map.get(`SD_SECAO_${secao.id}`) ?? secao.titulo
      type ItemBloco = {
        bloco: BlocoSeguroDefeso
        lock?: keyof typeof LOCK_TAGS
      }
      const classificados: ItemBloco[] =
        secao.id === 'VI'
          ? classificarBlocosVi(secao.blocos)
          : secao.blocos.map((bloco) => ({ bloco }))
      const blocos = classificados.map((item, idx) => {
        if (item.lock) {
          // Nunca sobrescrever textos do advogado a partir do editor
          return item.bloco
        }
        const b = item.bloco
        if (
          b.tipo === 'timeline' ||
          b.tipo === 'quadro' ||
          b.tipo === 'figura' ||
          b.tipo === 'demonstrativo'
        ) {
          return b
        }
        let tag = `SD_P_${secao.id}_${idx}`
        if (b.tipo === 'subtitulo') tag = `SD_SUB_${secao.id}_${idx}`
        if (b.tipo === 'citacao') tag = `SD_CIT_${secao.id}_${idx}`
        return aplicarTextoBloco(b, map.get(tag))
      })
      return { ...secao, titulo, blocos }
    }),
  }
  return next
}

/** Se o draft é storage estruturado, devolve projeção; senão o próprio texto. */
export function draftParaEditor(text: string): string {
  if (isProjecaoEditorSeguroDefeso(text)) return text
  if (!isSeguroDefesoStructured(text)) return text
  const c = parseConteudoSeguroDefeso(text)
  if (!c) return text
  return conteudoParaTextoEditavel(c)
}

/** Editor → storage serializado (preserva base se houver). */
export function textoEditavelParaSerializado(
  textoEditor: string,
  storageOriginal: string,
): string {
  if (isSeguroDefesoStructured(textoEditor) && !isProjecaoEditorSeguroDefeso(textoEditor)) {
    return textoEditor
  }
  const base =
    parseConteudoSeguroDefeso(storageOriginal) ||
    (isProjecaoEditorSeguroDefeso(storageOriginal)
      ? null
      : parseConteudoSeguroDefeso(
          storageOriginal.includes(MARKER_SEGURO_DEFESO)
            ? storageOriginal
            : '',
        ))
  if (!base) {
    // Sem base: se já for projeção sem storage, não inventar — devolve original
    if (isSeguroDefesoStructured(storageOriginal)) return storageOriginal
    return storageOriginal || textoEditor
  }
  if (!isProjecaoEditorSeguroDefeso(textoEditor)) {
    // Usuário colou storage cru de volta
    if (isSeguroDefesoStructured(textoEditor)) return textoEditor
    return storageOriginal
  }
  const merged = textoEditavelParaConteudo(textoEditor, base)
  return serializarConteudoSeguroDefeso(merged)
}

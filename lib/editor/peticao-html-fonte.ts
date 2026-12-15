/**
 * Fonte única do editor = HTML montado final (mesmo da prévia/.docx).
 * Prepara HTML para TipTap, atualiza campos sem regerar, extrai parágrafos
 * para teste de paridade e remove marcadores internos.
 */

import { montarHtmlPeticao } from '@/lib/montar-html-peticao'
import type { DadosAdvogadoPeticao, EstiloPeticao } from '@/lib/peticao-export'
import { htmlCorpoParaEditor } from '@/lib/seguro-defeso/edicao-manual'
import { listarCamposCompletar } from '@/lib/peticao/completar'

const MARCADOR_INTERNO_RE = /<<<\s*\/?[A-Z0-9_]+\s*>>>/g
const LIXO_EDITOR_RE =
  /\bSD\s+P(?:et)?(?:icao)?\s*[IVXLC\d]+(?:\s*\d+)?\b|\{\{|\}\}|\[\[|\]\]|\blib\/[\w./-]+\.ts\b|\bundefined\b|\bnull\b|\bTODO\b|\bFIXME\b/gi

/** Extrai HTML interno balanceando divs a partir de uma abertura. */
function extrairDivPorClasse(html: string, classe: string): string | null {
  const re = new RegExp(
    `<div\\b[^>]*class="[^"]*\\b${classe}\\b[^"]*"[^>]*>`,
    'i',
  )
  const m = re.exec(html)
  if (!m || m.index == null) return null
  const start = m.index + m[0].length
  let depth = 1
  let i = start
  const lower = html
  while (i < lower.length && depth > 0) {
    const nextOpen = lower.indexOf('<div', i)
    const nextClose = lower.indexOf('</div>', i)
    if (nextClose < 0) break
    if (nextOpen >= 0 && nextOpen < nextClose) {
      depth += 1
      i = nextOpen + 4
    } else {
      depth -= 1
      if (depth === 0) return html.slice(start, nextClose).trim()
      i = nextClose + 6
    }
  }
  return null
}

/** Extrai corpo utilizável no TipTap a partir do HTML completo da prévia. */
export function corpoHtmlPeticao(html: string): string {
  let raw = String(html || '').trim()
  if (!raw) return '<p></p>'
  raw = raw.replace(/<script[\s\S]*?<\/script>/gi, '')
  raw = raw.replace(/<style[\s\S]*?<\/style>/gi, '')
  // Preferir .sm-body interno (balanceando divs aninhadas)
  const body = extrairDivPorClasse(raw, 'sm-body')
  if (body?.trim()) return limparMarcadoresVisiveis(body.trim())
  const page = extrairDivPorClasse(raw, 'pdf-page')
  if (page?.trim()) {
    const sheet = extrairDivPorClasse(page, 'sm-sheet')
    if (sheet?.trim()) {
      const innerBody = extrairDivPorClasse(sheet, 'sm-body')
      if (innerBody?.trim()) return limparMarcadoresVisiveis(innerBody.trim())
      return limparMarcadoresVisiveis(sheet.trim())
    }
    return limparMarcadoresVisiveis(htmlCorpoParaEditor(page))
  }
  return limparMarcadoresVisiveis(htmlCorpoParaEditor(raw))
}

export function limparMarcadoresVisiveis(html: string): string {
  return String(html || '')
    .replace(MARCADOR_INTERNO_RE, '')
    .replace(/\bSD\s+P(?:et)?(?:icao)?\s*[IVXLC\d]+(?:\s*\d+)?\b/gi, '')
    .replace(/\bSD\s+[A-Z](?:\s+\d+){1,3}\b/g, '')
}

/**
 * Timeline SVG → tabela vertical editável (TipTap não parseia SVG).
 * Mantém data + descrição editáveis.
 */
export function timelineSvgParaTabelaEditavel(html: string): string {
  return String(html || '').replace(
    /<div([^>]*class="[^"]*sm-timeline(?![^"]*vertical)[^"]*"[^>]*)>[\s\S]*?<svg[\s\S]*?<\/svg>[\s\S]*?<\/div>/gi,
    (full, attrs: string) => {
      const title =
        /aria-label="([^"]*)"/i.exec(full)?.[1] ||
        /<text[^>]*font-weight="700"[^>]*>([^<]+)<\/text>/i.exec(full)?.[1] ||
        'LINHA DO TEMPO'
      const eventos: { n: string; data: string; titulo: string; detalhe: string }[] =
        []
      // Heurística: textos do SVG — difícil; fallback: um bloco editável com o título
      const datas = [...full.matchAll(/<text[^>]*fill="#555"[^>]*>([^<]*)<\/text>/gi)]
      const titulos = [
        ...full.matchAll(
          /<text[^>]*fill="#0A2540"[^>]*font-weight="700"[^>]*>[\s\S]*?<\/text>/gi,
        ),
      ]
      const max = Math.max(datas.length, Math.floor(titulos.length / 2))
      for (let i = 0; i < Math.min(max, 12); i++) {
        const data = datas[i]?.[1]?.trim() || '—'
        const blocoTitulo = titulos[i + 1] || titulos[i]
        const tspans = blocoTitulo
          ? [...blocoTitulo[0].matchAll(/<tspan[^>]*>([^<]*)<\/tspan>/gi)].map(
              (m) => m[1],
            )
          : []
        const titulo = tspans.join(' ').trim() || 'Evento'
        eventos.push({ n: String(i + 1), data, titulo, detalhe: '' })
      }
      if (eventos.length === 0) {
        return `<div class="sm-timeline sm-timeline-vertical keep-together" data-pdf-block="atomic" data-pdf-nome="linha do tempo" data-bloco="timeline"><div class="sm-tl-title">${escapeHtml(decodeEntities(title))}</div><p>—</p></div>`
      }
      const rows = eventos
        .map(
          (ev) =>
            `<tr><td class="sm-tl-num">${ev.n}</td><td class="sm-tl-data">${escapeHtml(decodeEntities(ev.data))}</td><td class="sm-tl-body"><div class="sm-tl-titulo">${escapeHtml(decodeEntities(ev.titulo))}</div></td></tr>`,
        )
        .join('')
      return `<div class="sm-timeline sm-timeline-vertical keep-together" data-pdf-block="atomic" data-pdf-nome="linha do tempo" data-bloco="timeline"${attrs.includes('style') ? '' : ''}><div class="sm-tl-title">${escapeHtml(decodeEntities(title))}</div><table class="sm-tl-table" cellpadding="0" cellspacing="0"><tbody>${rows}</tbody></table></div>`
    },
  )
}

/** Converte [COMPLETAR: x] em span TipTap. */
export function completarTextoParaSpans(html: string): string {
  return String(html || '').replace(
    /\[(?:COMPLETAR|PENDENTE):\s*([^\]]+)\]/gi,
    (_m, campo: string) => {
      const c = String(campo || 'dado').trim()
      return `<span data-completar="${escapeAttr(c)}" class="sm-completar" style="background:#FEF08A;border:1px dashed #CA8A04;padding:0 3px;font-weight:600;color:#854D0E;">[COMPLETAR: ${escapeHtml(c)}]</span>`
    },
  )
}

/** Spans completar → texto canônico [COMPLETAR: x] no HTML persistido. */
export function spansCompletarParaTexto(html: string): string {
  return String(html || '').replace(
    /<span[^>]*data-completar="([^"]*)"[^>]*>[\s\S]*?<\/span>/gi,
    (_m, campo: string) => `[COMPLETAR: ${decodeEntities(campo)}]`,
  )
}

/**
 * Marca valores de dados do caso no HTML (só 1ª ocorrência de cada valor longo).
 * Não envolve se já estiver em data-campo / data-completar.
 */
export function marcarCamposDadosNoHtml(
  html: string,
  dados: Record<string, string>,
): string {
  let out = String(html || '')
  const entries = Object.entries(dados)
    .map(([k, v]) => [k, String(v || '').trim()] as const)
    .filter(([, v]) => v.length >= 3 && !/^\[(?:COMPLETAR|PENDENTE):/i.test(v))
    .sort((a, b) => b[1].length - a[1].length)

  for (const [campo, valor] of entries) {
    if (out.includes(`data-campo="${campo}"`)) continue
    const esc = valor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(
      `(?![^<]*>)(?![^<]*data-campo)(${esc})`,
      'i',
    )
    out = out.replace(
      re,
      `<span data-campo="${escapeAttr(campo)}" class="sm-campo-dado">$1</span>`,
    )
  }
  return out
}

/** Atualiza spans data-campo (respeita data-editado-mao=1). */
export function atualizarCamposNoHtml(
  html: string,
  updates: Record<string, string>,
): string {
  let out = String(html || '')
  for (const [campo, valor] of Object.entries(updates)) {
    const v = String(valor || '').trim()
    if (!v) continue
    const re = new RegExp(
      `<span([^>]*data-campo="${escapeRegExp(campo)}"[^>]*)>([\\s\\S]*?)<\\/span>`,
      'gi',
    )
    out = out.replace(re, (full, attrs: string, _inner: string) => {
      if (/data-editado-mao\s*=\s*["']?1["']?/i.test(attrs)) return full
      return `<span${attrs}>${escapeHtml(v)}</span>`
    })
    // Completar preenchido
    const reComp = new RegExp(
      `<span([^>]*data-completar="[^"]*${escapeRegExp(campo)}[^"]*"[^>]*)>[\\s\\S]*?<\\/span>`,
      'gi',
    )
    out = out.replace(
      reComp,
      `<span data-campo="${escapeAttr(campo)}" class="sm-campo-dado">${escapeHtml(v)}</span>`,
    )
    out = out.replace(
      new RegExp(`\\[(?:COMPLETAR|PENDENTE):\\s*${escapeRegExp(campo)}\\]`, 'gi'),
      escapeHtml(v),
    )
  }
  return out
}

/** Prepara HTML montado para abrir no TipTap. */
export function prepararHtmlParaEditor(htmlMontado: string): string {
  let h = corpoHtmlPeticao(htmlMontado)
  h = timelineSvgParaTabelaEditavel(h)
  h = completarTextoParaSpans(h)
  h = limparMarcadoresVisiveis(h)
  if (!h.trim()) return '<p></p>'
  return h
}

/** Monta HTML final a partir do storage (content) — mesma fonte da prévia. */
export function montarHtmlFonteUnica(opts: {
  text: string
  adv: DadosAdvogadoPeticao
  estilo: EstiloPeticao
  agentType?: string | null
  contentHtmlSalvo?: string | null
  sexoParteAutora?: string | null
  nomeCliente?: string | null
}): string {
  const salvo = String(opts.contentHtmlSalvo || '').trim()
  if (salvo) return prepararHtmlParaEditor(salvo)
  const montado = montarHtmlPeticao({
    text: opts.text,
    adv: opts.adv,
    estilo: opts.estilo,
    agentType: opts.agentType,
    comMargens: false,
    sexoParteAutora: opts.sexoParteAutora,
    nomeCliente: opts.nomeCliente,
  })
  return prepararHtmlParaEditor(montado)
}

/** Texto plano / parágrafos para paridade editor ↔ docx. */
export function paragrafosDeHtml(html: string): string[] {
  const plain = String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<\/(p|div|h[1-6]|li|tr|table|br)\s*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\u00a0/g, ' ')
  return plain
    .split(/\n+/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 0)
}

export function contemLixoDesenvolvedor(texto: string): string[] {
  const hits: string[] = []
  const t = String(texto || '')
  if (/<<<\s*[A-Z0-9_]+\s*>>>/i.test(t)) hits.push('<<<marcador>>>')
  if (/\bSD\s+P\b/i.test(t)) hits.push('SD P')
  if (/\{\{|\}\}/.test(t)) hits.push('{{ }}')
  if (/\[\[|\]\]/.test(t)) hits.push('[[ ]]')
  if (/\blib\/[\w./-]+\.ts\b/i.test(t)) hits.push('lib/…ts')
  if (/\bundefined\b/i.test(t)) hits.push('undefined')
  if (/\bnull\b/i.test(t)) hits.push('null')
  if (/\bTODO\b/.test(t)) hits.push('TODO')
  if (LIXO_EDITOR_RE.test(t)) {
    /* already covered */
  }
  return hits
}

export function contarCompletarNoHtml(html: string): number {
  return listarCamposCompletar(spansCompletarParaTexto(html)).length
}

/**
 * Atualiza/insere lista de provas no HTML (bloco sm-provas / IV).
 * Não remove provas manuais já presentes com o mesmo texto.
 */
export function atualizarProvasNoHtml(
  html: string,
  provas: string[],
): string {
  const itens = provas.map((p) => String(p || '').trim()).filter(Boolean)
  if (itens.length === 0) return html
  const rows = itens
    .map(
      (p) =>
        `<tr><td class="sm-check">✓</td><td class="sm-prova-txt">${escapeHtml(p)}</td></tr>`,
    )
    .join('')
  const bloco = `<div class="sm-provas" data-bloco="provas"><table class="sm-provas-table" cellpadding="0" cellspacing="0" width="100%"><tbody>${rows}</tbody></table></div>`
  let out = String(html || '')
  if (/class="[^"]*sm-provas[^"]*"/.test(out)) {
    out = out.replace(
      /<div[^>]*class="[^"]*sm-provas[^"]*"[^>]*>[\s\S]*?<\/div>/i,
      bloco,
    )
  } else if (/IV\s*[–—-]\s*DAS?\s+PROVAS/i.test(out)) {
    out = out.replace(
      /(IV\s*[–—-]\s*DAS?\s+PROVAS[^\n<]*)/i,
      `$1${bloco}`,
    )
  } else {
    out = `${out}${bloco}`
  }
  return out
}

function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/'/g, '&#39;')
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function decodeEntities(s: string): string {
  return String(s)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

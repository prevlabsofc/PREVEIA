/**
 * HTML Custódio para Seguro-Defeso (modelo fixo V3).
 * Reusa CSS/layout do SM rural; texto vem de montarConteudoSeguroDefeso.
 */

import {
  type DadosAdvogadoPeticao,
  formatarLocalData,
} from '@/lib/peticao-export'
import { ASSINATURA_ESPACO_CM, ASSINATURA_MAX_ALTURA_CM } from '@/lib/assinatura-escritorio'
import {
  AGENT_SEGURO_DEFESO,
  type ConteudoSeguroDefeso,
  isSeguroDefesoStructured,
  parseConteudoSeguroDefeso,
} from '@/lib/seguro-defeso'
import { cssSmRural, textoRodapeSm } from '@/lib/peticao-sm-rural'

export { AGENT_SEGURO_DEFESO, isSeguroDefesoStructured }

function escapar(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function paraHtml(texto: string, cls = 'sm-para'): string {
  const parts = String(texto || '')
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
  if (!parts.length) return ''
  return parts
    .map(
      (p) =>
        `<p class="${cls}" data-pdf-block="1">${escapar(p).replace(/\n/g, '<br/>')}</p>`,
    )
    .join('')
}

function sectionBar(title: string): string {
  return `<div class="sm-section-bar keep-together" data-pdf-block="1" data-pdf-keep-with-next="1">${escapar(title)}</div>`
}

function subhead(title: string): string {
  return `<div class="sm-subhead keep-together" data-pdf-block="1" data-pdf-keep-with-next="1">${escapar(title)}</div>`
}

function cabecalho(adv: DadosAdvogadoPeticao): string {
  const nome = String(adv.office_name || adv.name || '').trim()
  const oabUf = String(adv.oab_uf || adv.estado || '').trim().toUpperCase()
  const oabNum = String(adv.oab_sociedade || adv.oab_number || '').trim()
  const email = String(adv.email || '').trim()
  const logoSrc = String(adv.logo_url || '').trim()
  const logoOk =
    logoSrc.length > 64 &&
    !/^data:image\/(?:gif|png|jpeg|jpg|webp|svg\+xml);base64,R0lGODlhAQABAIAAAAAAAP/i.test(
      logoSrc,
    )
  const logo = logoOk
    ? `<img src="${logoSrc}" class="sm-logo" alt="" style="height:auto;max-height:76px;max-width:180px;width:auto;display:block;border:0;margin:0 auto;"/>`
    : ''
  const alignCenter = logo && String(adv.logo_align || '') === 'center'
  const mailLine = email
    ? `<br/><span style="font-size:9px;color:#1d4ed8;line-height:1.4;">${escapar(email)}</span>`
    : ''
  // Sem OAB cadastrada: não inventar placeholder — oculta a linha
  const oabLinha = oabNum
    ? `<br/><span style="font-size:9px;color:#444;line-height:1.4;">${
        oabUf ? `OAB/${escapar(oabUf)}` : 'OAB'
      } n° ${escapar(oabNum)}</span>`
    : ''
  const nomeBlock = (align: 'right' | 'center') => `
    <p align="${align}" style="margin:0;padding:0;text-align:${align};font-family:'Times New Roman',Times,serif;">
      <span style="font-weight:bold;font-size:11.5px;text-transform:uppercase;line-height:1.35;color:#0A2540;">${escapar(nome)}</span>${oabLinha}${mailLine}
    </p>`
  let row: string
  if (!logo) {
    row = `<tr><td valign="middle" align="right" style="vertical-align:middle;text-align:right;padding:0;">${nomeBlock('right')}</td></tr>`
  } else if (alignCenter) {
    row = `<tr><td align="center" style="padding:0 0 8px;">${logo}</td></tr>
      <tr><td align="center">${nomeBlock('center')}</td></tr>`
  } else {
    row = `<colgroup><col style="width:160px;"/><col style="width:auto;"/></colgroup>
      <tr>
        <td width="160" valign="middle" align="left" style="width:160px;padding:0;">${logo}</td>
        <td valign="middle" align="right" style="padding:0 0 0 10px;">${nomeBlock('right')}</td>
      </tr>`
  }
  return `<div class="sm-header"><table class="sm-header-table" cellpadding="0" cellspacing="0" width="100%" border="0" style="width:100%;border-collapse:collapse;table-layout:fixed;">${row}</table><div class="sm-header-line"></div></div>`
}

function timelineHtml(
  titulo: string,
  eventos: { data: string; titulo: string; detalhe?: string }[],
): string {
  if (!eventos.length) return ''
  const rows = eventos
    .map(
      (ev, i) => `
      <tr>
        <td class="sm-tl-num">${i + 1}</td>
        <td class="sm-tl-data">${escapar(ev.data)}</td>
        <td><div class="sm-tl-titulo">${escapar(ev.titulo)}</div>${ev.detalhe ? `<div class="sm-tl-detalhe">${escapar(ev.detalhe)}</div>` : ''}</td>
      </tr>`,
    )
    .join('')
  return `
    <div class="sm-timeline sm-timeline-vertical keep-together" data-pdf-block="atomic">
      <div class="sm-tl-title">${escapar(titulo)}</div>
      <table class="sm-tl-table" cellpadding="0" cellspacing="0" width="100%">${rows}</table>
    </div>`
}

function quadroHtml(
  titulo: string,
  rows: { campo: string; valor: string }[],
  fonte?: string,
): string {
  const body = rows
    .map(
      (r, i) => `
      <tr class="${i % 2 === 0 ? 'even' : 'odd'}">
        <td class="campo">${escapar(r.campo)}</td>
        <td class="valor">${escapar(r.valor)}</td>
      </tr>`,
    )
    .join('')
  return `
    <div class="sm-table-wrap keep-together" data-pdf-block="atomic">
      <div class="sm-table-caption">${escapar(titulo)}</div>
      <table class="sm-quadro" cellpadding="0" cellspacing="0" width="100%" border="1">
        <tbody>${body}</tbody>
      </table>
      ${fonte ? `<p class="sm-nota">${escapar(fonte)}</p>` : ''}
    </div>`
}

function figuraHtml(fig: ConteudoSeguroDefeso['figuras'][number]): string {
  if (!fig.src) {
    return `
      <div class="sm-table-wrap" data-pdf-block="1">
        <div class="sm-tl-title">${escapar(fig.titulo)}</div>
        <p class="sm-nota">${escapar(fig.avisoSemAnexo || 'Figura não anexada.')}</p>
        <p class="sm-nota">${escapar(fig.legenda)}</p>
      </div>`
  }
  return `
    <div class="sm-table-wrap keep-together" data-pdf-block="atomic">
      <div class="sm-tl-title">${escapar(fig.titulo)}</div>
      <img src="${fig.src}" alt="" style="max-width:100%;height:auto;display:block;margin:8px auto;border:1px solid #c5d0e0;"/>
      <p class="sm-nota">${escapar(fig.legenda)}</p>
    </div>`
}

function demonstrativoHtml(c: ConteudoSeguroDefeso): string {
  const d = c.demonstrativo
  const meta = d.meta
    .map((m) => `<strong>${escapar(m.campo)}:</strong> ${escapar(m.valor)}`)
    .join(' &nbsp; ')
  const body = d.rows
    .map((r, i) => {
      const total = /^total$/i.test(r.parcela)
      return `<tr class="${total ? 'total' : i % 2 === 0 ? 'even' : 'odd'}">
        <td>${escapar(r.parcela)}</td>
        <td class="num">${escapar(r.valorDevido)}</td>
        <td class="num">${escapar(r.valorRecebido)}</td>
        <td class="num">${escapar(r.saldoDevedor)}</td>
      </tr>`
    })
    .join('')
  const notas = d.notas.map((n) => paraHtml(n)).join('')
  const fund = d.fundamentacao
    .map((f) => `<p class="sm-para" data-pdf-block="1" style="text-indent:0;">${escapar(f)}</p>`)
    .join('')
  // Tabela quebrável por linhas (cabeçalho repetido): o anexo costuma passar de 1 página;
  // nunca marcar o wrapper inteiro como atomic indivisível (gera página em branco).
  return `
    <div class="sm-anexo">
      <div class="sm-anexo-title keep-together" data-pdf-block="1" data-pdf-keep-with-next="1">${escapar(d.titulo)}</div>
      <p class="sm-para" data-pdf-block="1" style="text-indent:0;">${meta}</p>
      <div class="sm-table-wrap keep-together" data-pdf-block="atomic" data-pdf-quebra="linhas" data-pdf-nome="sm-anexo">
        <table class="sm-planilha" cellpadding="0" cellspacing="0" width="100%" border="1">
          <thead>
            <tr>
              <td class="campo">Parcela</td>
              <td class="num">Valor devido</td>
              <td class="num">Valor recebido</td>
              <td class="num">Saldo devedor</td>
            </tr>
          </thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      ${notas}
      <p class="sm-para" data-pdf-block="1" style="text-indent:0;font-weight:bold;">Fundamentação legal:</p>
      ${fund}
    </div>`
}

function assinaturasHtml(c: ConteudoSeguroDefeso, adv: DadosAdvogadoPeticao): string {
  const pxPorCm = 96 / 2.54
  const espacoPx = Math.round(ASSINATURA_ESPACO_CM * pxPorCm * 100) / 100
  const maxAssPx = ASSINATURA_MAX_ALTURA_CM * pxPorCm
  const ass =
    adv.assinatura && adv.assinatura.dataUrl.startsWith('data:image/')
      ? adv.assinatura
      : null
  let imgAss = ''
  if (ass) {
    const escala = Math.min(1, maxAssPx / ass.heightPx)
    const w = Math.round(ass.widthPx * escala * 100) / 100
    const h = Math.round(ass.heightPx * escala * 100) / 100
    imgAss = `<img class="sm-assinatura-img" src="${ass.dataUrl}" alt="" width="${Math.round(w)}" height="${Math.round(h)}" style="display:block;width:${w}px;height:${h}px;max-width:none;margin:0 auto;">`
  }
  const cards = c.assinaturas
    .map(
      (a, i) => `
      <td class="sm-sign-card" style="width:${Math.floor(100 / Math.max(1, c.assinaturas.length))}%;">
        <div class="sm-assinatura-espaco" style="height:${espacoPx}px;">${i === 0 ? imgAss : ''}</div>
        <div class="sm-sign-line"></div>
        <div class="sm-sign-name">${escapar(a.nome)}</div>
        <div class="sm-sign-oab">${escapar(a.oab)}</div>
      </td>`,
    )
    .join('')
  const localLinha = c.localDataLinha || formatarLocalData(adv)
  return `
    <div class="sm-fechamento">
      ${paraHtml(c.fechamento)}
      <div class="sm-assinatura-bloco keep-together" data-pdf-block="1" data-pdf-keep="1">
        <p class="sm-local-data">${escapar(localLinha)}</p>
        ${c.nomeEscritorio ? `<p class="sm-para" style="text-indent:0;text-align:center;font-weight:bold;text-transform:uppercase;">${escapar(c.nomeEscritorio)}</p>` : ''}
        <table class="sm-sign-row" cellpadding="0" cellspacing="0" width="100%"><tr>${cards}</tr></table>
      </div>
    </div>`
}

function renderBlocos(c: ConteudoSeguroDefeso): string {
  let html = ''
  for (const secao of c.secoes) {
    html += sectionBar(secao.titulo)
    for (const b of secao.blocos) {
      if (b.tipo === 'subtitulo') html += subhead(b.texto)
      else if (b.tipo === 'paragrafo') html += paraHtml(b.texto)
      else if (b.tipo === 'entrevista') html += paraHtml(b.texto)
      else if (b.tipo === 'citacao') {
        html += `<p class="sm-para" style="text-indent:0;font-style:italic;">${escapar(b.texto)}</p>`
      } else if (b.tipo === 'timeline') {
        const tl = b.qual === '01' ? c.timeline01 : c.timeline02
        html += timelineHtml(tl.titulo, tl.eventos)
      } else if (b.tipo === 'quadro') {
        if (b.qual === '01') html += quadroHtml(c.quadro01.titulo, c.quadro01.rows)
        else html += quadroHtml(c.quadro02.titulo, c.quadro02.rows, c.quadro02.fonte)
      } else if (b.tipo === 'figura') {
        const fig = c.figuras[b.index]
        if (fig) html += figuraHtml(fig)
      } else if (b.tipo === 'demonstrativo') {
        html += demonstrativoHtml(c)
      }
    }
  }
  return html
}

export function montarHtmlSeguroDefeso(opts: {
  text?: string
  conteudo?: ConteudoSeguroDefeso | null
  adv: DadosAdvogadoPeticao
  comMargens?: boolean
}): string | null {
  const c =
    opts.conteudo ||
    (opts.text ? parseConteudoSeguroDefeso(opts.text) : null)
  if (!c) return null

  const avisos =
    c.avisos.length > 0
      ? `<div class="sm-nota" style="border:1px dashed #b45309;padding:8px;margin-bottom:12px;color:#92400e;">${c.avisos.map(escapar).join('<br/>')}</div>`
      : ''

  const corpo = `
    <div data-pdf-block="1">${cabecalho(opts.adv)}</div>
    ${avisos}
    <div class="sm-endereco" data-pdf-block="1">${escapar(c.enderecamento)}</div>
    ${paraHtml(c.qualificacao, 'sm-para-qualif')}
    <div class="sm-main-title" data-pdf-block="1" data-pdf-keep-with-next="1">${escapar(c.tituloAcao)}</div>
    ${paraHtml(c.emFace)}
    ${renderBlocos(c)}
    ${assinaturasHtml(c, opts.adv)}
  `

  const comMargens = opts.comMargens !== false
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>${cssSmRural(comMargens)}
    .sm-sign-row { width:100%; border-collapse:collapse; margin-top:8px; }
    .sm-sign-card { text-align:center; vertical-align:top; padding:0 8px; }
    .sm-sign-line { border-top:1px solid #333; width:80%; margin:0 auto 6px; }
    .sm-sign-name { font-weight:bold; font-size:11px; }
    .sm-sign-oab { font-size:10px; color:#444; }
    .sm-local-data { text-align:center; margin:16px 0 8px; font-size:12px; }
  </style></head><body>
    <div class="pdf-page sm-rural seguro-defeso">
      <div class="sm-sheet"><div class="sm-body">${corpo}</div></div>
    </div>
  </body></html>`
}

export function textoRodapeSeguroDefeso(adv: DadosAdvogadoPeticao): string {
  return textoRodapeSm(adv)
}

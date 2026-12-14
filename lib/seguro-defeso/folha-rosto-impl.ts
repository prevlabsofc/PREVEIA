/**
 * Implementação da folha de rosto (fs/path/pizzip).
 * Usada por folha-rosto.ts (com server-only) e por scripts/test via tsx.
 * Não importar em components/ — use a API /api/seguro-defeso/folha-rosto.
 */

import fs from 'fs'
import path from 'path'
import PizZip from 'pizzip'
import {
  LABELS_PROVAS_FOLHA,
  type EntradaFolhaRosto,
  type MapaPlaceholdersFolha,
  type ProvasFolhaRosto,
  type ResultadoValoresFolha,
  conferirFolhaComPeticao,
  montarValoresFolhaRosto,
} from '@/lib/seguro-defeso/folha-rosto-valores'

const W_P = /<w:p\b[\s\S]*?<\/w:p>/g
const W_T = /<w:t(\s[^>]*)?>([^<]*)<\/w:t>/g

const CUSTODIO_FIXOS = [
  'Fernando Custódio da Silva',
  'OAB/PA 22.305-B | OAB/AM A2179',
  'Fábio Custódio de Moraes',
  'OAB/PA 18.791-B | OAB/AM A2398',
  'Rua Floriano Peixoto, 358, 1º andar, Centro, Santarém/PA – CEP 68005-060.',
  '(93) 99148-6170 | (93) 99129-2471 | custodioadvpush@gmail.com',
] as const

/** Textos fixos que devem permanecer idênticos ao modelo. */
export const TEXTOS_FIXOS_FOLHA_ROSTO = [
  'FOLHA DE ROSTO PROCESSUAL',
  'Quadro Sinóptico da Petição Inicial',
  'Concessão de Seguro-Defeso 2025/2026',
  'Defeso: 15/11/25 a 15/03/26',
  'Circunstância superveniente: O MPA anunciou a suspensão das entrevistas no ciclo então vigente (22/10/2026) para aperfeiçoamento, sem efeito retroativo presumido.',
  '02 — INFORMAÇÕES PARA TRAMITAÇÃO',
] as const

export const CAMINHO_MODELO_FOLHA_ROSTO = path.join(
  process.cwd(),
  'assets',
  'modelos',
  'folha-rosto-seguro-defeso-v1.docx',
)

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function unescapeXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function textoDoParagrafoXml(pXml: string): string {
  const parts: string[] = []
  for (const m of pXml.matchAll(W_T)) {
    parts.push(unescapeXml(m[2] || ''))
  }
  return parts.join('')
}

/**
 * Normaliza runs do parágrafo: todo o texto no 1º <w:t>, demais vazios,
 * preservando rPr do primeiro run (placeholders partidos em vários <w:r>).
 */
function substituirTextoParagrafoXml(pXml: string, novoTexto: string): string {
  const runs = Array.from(pXml.matchAll(W_T))
  if (!runs.length) {
    const paraEsc = escapeXml(novoTexto)
    if (/<\/w:p>/.test(pXml)) {
      return pXml.replace(
        /<\/w:p>/,
        `<w:r><w:t xml:space="preserve">${paraEsc}</w:t></w:r></w:p>`,
      )
    }
    return pXml
  }
  let out = pXml
  for (let i = runs.length - 1; i >= 0; i--) {
    const m = runs[i]!
    const attrs = m[1] || ''
    const attrsComSpace =
      /\bxml:space=/.test(attrs) || i > 0
        ? attrs
        : `${attrs} xml:space="preserve"`
    const texto = i === 0 ? escapeXml(novoTexto) : ''
    const replacement = `<w:t${attrsComSpace}>${texto}</w:t>`
    const start = m.index ?? 0
    out = out.slice(0, start) + replacement + out.slice(start + m[0].length)
  }
  return out
}

function aplicarMapaNoTexto(
  texto: string,
  mapa: MapaPlaceholdersFolha,
): string {
  let out = texto
  // Placeholders mais longos primeiro (evita colisão parcial)
  const keys = Object.keys(mapa).sort((a, b) => b.length - a.length)
  for (const k of keys) {
    const token = `[${k}]`
    const val = mapa[k as keyof MapaPlaceholdersFolha]
    if (out.includes(token)) {
      out = out.split(token).join(val)
    }
  }
  return out
}

function paragrafoTemPlaceholder(texto: string): boolean {
  return /\[[^\]]{2,80}\]/.test(texto)
}

function substituirPlaceholdersNoXml(
  xml: string,
  mapa: MapaPlaceholdersFolha,
): string {
  return xml.replace(W_P, (pXml) => {
    const texto = textoDoParagrafoXml(pXml)
    if (!paragrafoTemPlaceholder(texto)) return pXml
    const novo = aplicarMapaNoTexto(texto, mapa)
    if (novo === texto) return pXml
    return substituirTextoParagrafoXml(pXml, novo)
  })
}

/** Marca [x]/[ ] no quadro 05: troca o drawing do checkbox pelo texto. */
function aplicarCheckboxesProvas(
  xml: string,
  provas: ProvasFolhaRosto,
): string {
  return xml.replace(W_P, (pXml) => {
    if (!/<w:drawing\b/.test(pXml)) return pXml
    const texto = textoDoParagrafoXml(pXml)
    const item = LABELS_PROVAS_FOLHA.find(({ label }) =>
      texto.includes(label),
    )
    if (!item) return pXml
    const mark = provas[item.key] ? '[x]' : '[ ]'
    const semDrawing = pXml.replace(/<w:drawing\b[\s\S]*?<\/w:drawing>/g, '')
    // Insere marcação textual no início do conteúdo do parágrafo
    if (/<w:r\b/.test(semDrawing)) {
      return semDrawing.replace(
        /<w:r\b/,
        `<w:r><w:t xml:space="preserve">${mark} </w:t></w:r><w:r`,
      )
    }
    return substituirTextoParagrafoXml(semDrawing, `${mark} ${texto.trim()}`)
  })
}

/**
 * Bloco 07: substitui textos fixos do Custódio pelos dados do escritório,
 * mantendo o layout (mesmos parágrafos).
 */
function aplicarBloco07Escritorio(
  xml: string,
  escritorio: EntradaFolhaRosto['escritorio'],
): string {
  const advs = escritorio.advogados.filter((a) => a.nome.trim())
  const linha1Nome = advs[0]?.nome || ''
  const linha1Oab = advs[0]?.oab || ''
  const linha2Nome = advs[1]?.nome || ''
  const linha2Oab = advs[1]?.oab || ''
  const endereco = escritorio.endereco || ''
  const contatos = [escritorio.telefones, escritorio.email]
    .filter((s) => s.trim())
    .join(' | ')

  const substitutos: Record<string, string> = {
    [CUSTODIO_FIXOS[0]]: linha1Nome,
    [CUSTODIO_FIXOS[1]]: linha1Oab,
    [CUSTODIO_FIXOS[2]]: linha2Nome,
    [CUSTODIO_FIXOS[3]]: linha2Oab,
    [CUSTODIO_FIXOS[4]]: endereco,
    [CUSTODIO_FIXOS[5]]: contatos,
  }

  return xml.replace(W_P, (pXml) => {
    const texto = textoDoParagrafoXml(pXml)
    for (const [fixo, novo] of Object.entries(substitutos)) {
      if (texto.includes(fixo)) {
        return substituirTextoParagrafoXml(pXml, texto.split(fixo).join(novo))
      }
      // Parágrafo pode ser só o texto fixo
      if (texto.trim() === fixo.trim()) {
        return substituirTextoParagrafoXml(pXml, novo)
      }
    }
    return pXml
  })
}

export type ResultadoGeracaoFolha = {
  buffer: Buffer
  valores: ResultadoValoresFolha
  divergencias: string[]
  modeloDisponivel: boolean
  avisos: string[]
}

export function modeloFolhaRostoDisponivel(
  caminho: string = CAMINHO_MODELO_FOLHA_ROSTO,
): boolean {
  try {
    return fs.existsSync(caminho)
  } catch {
    return false
  }
}

export function carregarModeloFolhaRosto(
  caminho: string = CAMINHO_MODELO_FOLHA_ROSTO,
): Buffer {
  if (!fs.existsSync(caminho)) {
    throw new Error(
      'Modelo oficial de folha de rosto não disponível. Sinalizar pendência; não inventar substituto.',
    )
  }
  return fs.readFileSync(caminho)
}

/**
 * Gera a folha individualizada partindo do DOCX modelo (zip/XML).
 */
export function gerarFolhaRostoDocx(
  entrada: EntradaFolhaRosto,
  opts?: { caminhoModelo?: string; modeloBuffer?: Buffer },
): ResultadoGeracaoFolha {
  const avisos: string[] = []
  const valores = montarValoresFolhaRosto(entrada)
  const divergencias = conferirFolhaComPeticao(valores.mapa, entrada.dados)

  let modelo: Buffer
  try {
    modelo =
      opts?.modeloBuffer ||
      carregarModeloFolhaRosto(opts?.caminhoModelo || CAMINHO_MODELO_FOLHA_ROSTO)
  } catch (err) {
    return {
      buffer: Buffer.alloc(0),
      valores,
      divergencias,
      modeloDisponivel: false,
      avisos: [
        err instanceof Error
          ? err.message
          : 'Modelo oficial de folha de rosto não disponível',
      ],
    }
  }

  const zip = new PizZip(modelo)
  const docFile = zip.file('word/document.xml')
  if (!docFile) {
    return {
      buffer: Buffer.alloc(0),
      valores,
      divergencias,
      modeloDisponivel: true,
      avisos: ['document.xml ausente no modelo'],
    }
  }

  let docXml = docFile.asText()
  docXml = substituirPlaceholdersNoXml(docXml, valores.mapa)
  docXml = aplicarCheckboxesProvas(docXml, valores.provas)
  docXml = aplicarBloco07Escritorio(docXml, entrada.escritorio)
  zip.file('word/document.xml', docXml)

  const headerFile = zip.file('word/header1.xml')
  if (headerFile) {
    let hdr = headerFile.asText()
    hdr = substituirPlaceholdersNoXml(hdr, valores.mapa)
    zip.file('word/header1.xml', hdr)
  }

  // TODO-INTEGRACAO: injetar logo do escritório no header1.xml (hoje o header do modelo está vazio).

  const buffer = Buffer.from(
    zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }),
  )

  // Sanidade: placeholders crus restantes
  const zip2 = new PizZip(buffer)
  const checkXml = zip2.file('word/document.xml')?.asText() || ''
  const plain = textoPlanoDeXml(checkXml)
  for (const k of Object.keys(valores.mapa)) {
    if (plain.includes(`[${k}]`)) {
      avisos.push(`Placeholder não substituído: [${k}]`)
    }
  }

  return {
    buffer,
    valores,
    divergencias,
    modeloDisponivel: true,
    avisos,
  }
}

function textoPlanoDeXml(xml: string): string {
  const parts: string[] = []
  for (const m of xml.matchAll(W_T)) {
    parts.push(unescapeXml(m[2] || ''))
  }
  return parts.join('')
}

/** Extrai texto plano do document.xml de um .docx (para testes). */
export function textoPlanoFolhaDocx(buffer: Buffer): string {
  const zip = new PizZip(buffer)
  const doc = zip.file('word/document.xml')
  if (!doc) return ''
  return textoPlanoDeXml(doc.asText())
}

/** Confere textos fixos do modelo vs folha gerada. */
export function conferirTextosFixosFolha(
  modeloBuffer: Buffer,
  geradoBuffer: Buffer,
): { ok: boolean; faltando: string[] } {
  const modeloTxt = textoPlanoFolhaDocx(modeloBuffer)
  const geradoTxt = textoPlanoFolhaDocx(geradoBuffer)
  const faltando: string[] = []
  for (const fixo of TEXTOS_FIXOS_FOLHA_ROSTO) {
    if (modeloTxt.includes(fixo) && !geradoTxt.includes(fixo)) {
      faltando.push(fixo)
    }
  }
  return { ok: faltando.length === 0, faltando }
}

/** Preview HTML simples (mesmos valores; não substitui o .docx). */
export function montarHtmlPreviewFolhaRosto(
  valores: ResultadoValoresFolha,
  escritorio: EntradaFolhaRosto['escritorio'],
): string {
  const m = valores.mapa
  const mark = (v: string) => {
    const esc = escapeHtml(v)
    if (v.startsWith('[PENDENTE:')) {
      return `<mark style="background:#fef08a;padding:0 2px;">${esc}</mark>`
    }
    return esc
  }
  const provasRows = LABELS_PROVAS_FOLHA.map(({ key, label }) => {
    const x = valores.provas[key] ? '[x]' : '[ ]'
    return `<li><code>${x}</code> ${escapeHtml(label)}</li>`
  }).join('')

  const advs = escritorio.advogados
    .map((a) => `<div>${escapeHtml(a.nome)} — ${escapeHtml(a.oab)}</div>`)
    .join('')

  return `<div class="folha-rosto-preview" style="font-family:Georgia,serif;font-size:13px;line-height:1.45;color:#111;">
  <h2 style="text-align:center;margin:0 0 4px;">FOLHA DE ROSTO PROCESSUAL</h2>
  <p style="text-align:center;margin:0 0 12px;font-size:12px;">Quadro Sinóptico da Petição Inicial<br/>Concessão de Seguro-Defeso 2025/2026</p>
  <h3>01 — Identificação</h3>
  <p>Competência: JEF – ${mark(m['SUBSEÇÃO – UF'])}</p>
  <p>Parte autora: ${mark(m.NOME)} ${mark(m.NASCIMENTO)} (${mark(m.IDADE)}) CPF: ${mark(m.CPF)}</p>
  <p>Perfil: Pescador(a) artesanal ribeirinho(a) rural – ${mark(m['PERFIL DE ESCOLARIDADE'])}</p>
  <p>Domicílio: ${mark(m.DOMICÍLIO)}</p>
  <p>Valor da causa: ${mark(m['VALOR DA CAUSA'])} · Parcelas: ${mark(m.PARCELAS)}</p>
  <p>Defeso: 15/11/25 a 15/03/26</p>
  <h3>02 — Tramitação</h3>
  <p>Renúncia ao excedente: ${mark(m['RENÚNCIA AO EXCEDENTE'])}</p>
  <p>Destaque de honorários: ${mark(m['DESTAQUE CONFORME CONTRATO'])}</p>
  <h3>03 — Administrativo</h3>
  <p>Protocolo: ${mark(m.PROTOCOLO)} · DER: ${mark(m.DER)}</p>
  <p>Recurso: ${mark(m.RECURSO)} · Data recurso: ${mark(m['DATA RECURSO'])}</p>
  <p>Indeferimento: ${mark(m['DATA INDEFERIMENTO'])} · Decisão recursal: ${mark(m['DATA DECISÃO RECURSAL'])}</p>
  <h3>04 — Controvérsia</h3>
  <p>RGP desde ${mark(m['ANO RGP'])}; concessões em ${mark(m['PERÍODOS ANTERIORES'])}. ${mark(m['SÍNTESE DOS INDEFERIMENTOS'])}</p>
  <h3>05 — Provas</h3>
  <ul>${provasRows}</ul>
  <h3>07 — Representação</h3>
  ${advs || '<p><em>(sem advogados)</em></p>'}
  <p>Poderes: ${mark(m['PODERES CONFORME PROCURAÇÃO'])}</p>
  <p>Honorários: ${mark(m['DESTAQUE CONFORME CONTRATO E PEDIDO'])}</p>
  <p>${escapeHtml(escritorio.endereco)}</p>
  <p>${escapeHtml([escritorio.telefones, escritorio.email].filter(Boolean).join(' | '))}</p>
</div>`
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function nomeArquivoFolhaRosto(nomeCliente: string): string {
  const base = String(nomeCliente || 'Cliente')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 60) || 'Cliente'
  return `Folha_de_Rosto_${base}.docx`
}

export function nomeArquivoPeticaoInicial(nomeCliente: string): string {
  const base = String(nomeCliente || 'Cliente')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 60) || 'Cliente'
  return `Peticao_Inicial_${base}.docx`
}

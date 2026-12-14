/**
 * Implementação da folha de rosto (fs/path/pizzip).
 * Usada por folha-rosto.ts (com server-only) e por scripts/test via tsx.
 * Não importar em components/ — use a API /api/seguro-defeso/folha-rosto.
 */

import fs from 'fs'
import path from 'path'
import PizZip from 'pizzip'
import {
  assertSemColchetesMaiusculos,
  assertSemShadingPlaceholder,
  colapsarTextoParagrafoXml,
  limparShadingAmareloMantidos,
  limparShadingsPlaceholderRestantes,
  reP,
  substituirPlaceholdersNoXml,
  substituirTextoNoRunXml,
  textoDoParagrafoXml,
  textoPlanoDeXml,
  unescapeXml,
} from '@/lib/seguro-defeso/docx-xml'
import {
  LABELS_PROVAS_FOLHA,
  type EntradaFolhaRosto,
  type MapaPlaceholdersFolha,
  type ProvasFolhaRosto,
  type ResultadoValoresFolha,
  conferirFolhaComPeticao,
  montarValoresFolhaRosto,
} from '@/lib/seguro-defeso/folha-rosto-valores'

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

export const CAMINHO_MODELO_FOLHA_ROSTO = (() => {
  const oficial = path.join(
    process.cwd(),
    'templates',
    'Folha_de_Rosto_Matriz_Marple_Rural_V1.docx',
  )
  if (fs.existsSync(oficial)) return oficial
  return path.join(
    process.cwd(),
    'assets',
    'modelos',
    'folha-rosto-seguro-defeso-v1.docx',
  )
})()

/**
 * Seção 05: documento apresentado → mantém item (texto + ícone drawing).
 * Não apresentado → remove só aquele item (parágrafo/célula), sem [x]/[ ]
 * e sem desmontar a tabela. NÃO altera media/rels.
 */
function aplicarCheckboxesProvas(
  xml: string,
  provas: ProvasFolhaRosto,
): string {
  return xml.replace(reP(), (pXml) => {
    if (!/<w:drawing\b/.test(pXml)) return pXml
    const texto = textoDoParagrafoXml(pXml)
    const item = LABELS_PROVAS_FOLHA.find(({ label }) =>
      texto.includes(label),
    )
    if (!item) return pXml
    if (provas[item.key]) return pXml
    return ''
  })
}

/**
 * Bloco 07: NOME de cada advogado no lugar de Fernando/Fábio (não nome do escritório).
 * Preserva <w:br/> entre nome e OAB (mesmos runs da matriz).
 */
function aplicarBloco07Escritorio(
  xml: string,
  escritorio: EntradaFolhaRosto['escritorio'],
): string {
  const advs = escritorio.advogados.filter((a) => a.nome.trim())
  const linha1Nome = advs[0]?.nome?.trim() || ''
  const linha1Oab = advs[0]?.oab?.trim() || ''
  const linha2Nome = advs[1]?.nome?.trim() || ''
  const linha2Oab = advs[1]?.oab?.trim() || ''
  const endereco = escritorio.endereco || ''
  const contatos = [escritorio.telefones, escritorio.email]
    .filter((s) => s.trim())
    .join(' | ')

  const substitutos: [string, string][] = [
    [CUSTODIO_FIXOS[0], linha1Nome],
    [CUSTODIO_FIXOS[1], linha1Oab],
    [CUSTODIO_FIXOS[2], linha2Nome],
    [CUSTODIO_FIXOS[3], linha2Oab],
    [CUSTODIO_FIXOS[4], endereco],
    [CUSTODIO_FIXOS[5], contatos],
  ]

  return xml.replace(reP(), (pXml) => {
    let out = pXml
    let texto = textoDoParagrafoXml(out)
    for (const [fixo, novo] of substitutos) {
      if (!fixo || !texto.includes(fixo)) continue
      // Substitui dentro de cada run (preserva br entre nome e OAB)
      let mudouRun = false
      out = out.replace(/<w:r\b[\s\S]*?<\/w:r>/g, (runXml) => {
        const tMatch = runXml.match(/<w:t(\s[^>]*)?>([^<]*)<\/w:t>/)
        if (!tMatch) return runXml
        const t = unescapeXml(tMatch[2] || '')
        if (!t.includes(fixo)) return runXml
        mudouRun = true
        return substituirTextoNoRunXml(runXml, t.split(fixo).join(novo), {
          removerShadingAzul: false,
        })
      })
      if (!mudouRun) {
        out = colapsarTextoParagrafoXml(out, texto.split(fixo).join(novo))
      }
      texto = textoDoParagrafoXml(out)
    }
    return out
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
 * Logo: `opts.logoDataUrl` (data-URL) ou ausente → aviso, sem bloquear.
 */
export function gerarFolhaRostoDocx(
  entrada: EntradaFolhaRosto,
  opts?: {
    caminhoModelo?: string
    modeloBuffer?: Buffer
    /** Data-URL da logo do escritório (offices.logo_url resolvida). */
    logoDataUrl?: string | null
  },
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
  try {
    docXml = substituirPlaceholdersNoXml(
      docXml,
      valores.mapa as Record<string, string>,
    )
    docXml = aplicarCheckboxesProvas(docXml, valores.provas)
    docXml = aplicarBloco07Escritorio(docXml, entrada.escritorio)
    docXml = limparShadingAmareloMantidos(docXml)
    docXml = limparShadingsPlaceholderRestantes(docXml)
    assertSemColchetesMaiusculos(docXml)
    assertSemShadingPlaceholder(docXml)
  } catch (err) {
    return {
      buffer: Buffer.alloc(0),
      valores,
      divergencias,
      modeloDisponivel: true,
      avisos: [err instanceof Error ? err.message : String(err)],
    }
  }

  // SOMENTE document.xml — header1.xml / footer / media byte a byte iguais à matriz
  zip.file('word/document.xml', docXml)
  void opts?.logoDataUrl

  const buffer = Buffer.from(
    zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }),
  )

  const zip2 = new PizZip(buffer)
  const checkXml = zip2.file('word/document.xml')?.asText() || ''
  const plain = textoPlanoDeXml(checkXml)
  if (/\[[xX ]\]/.test(plain)) {
    avisos.push('Marcadores textuais [x]/[ ] no quadro 05 (deveriam ser drawings)')
  }
  const hdrCheck = zip2.file('word/header1.xml')?.asText() || ''
  if (/<w:drawing\b/.test(hdrCheck)) {
    avisos.push('header1.xml não deveria conter logo/drawing')
  }

  return {
    buffer,
    valores,
    divergencias,
    modeloDisponivel: true,
    avisos,
  }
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
  opts?: {
    pendenciasQuestionario?: string[]
    /** Data-URL da logo do escritório; se ausente, marcador neutro. */
    logoDataUrl?: string | null
  },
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

  const logoHtml = opts?.logoDataUrl?.startsWith('data:image/')
    ? `<div style="text-align:center;margin:0 0 10px;"><img src="${escapeHtml(opts.logoDataUrl)}" alt="" style="max-height:48px;max-width:160px;object-fit:contain;"/></div>`
    : `<div style="text-align:center;margin:0 0 10px;"><span style="display:inline-block;width:48px;height:48px;border:1px dashed #ccc;border-radius:6px;vertical-align:middle;" title="Logo do escritório"></span></div>`

  return `<div class="folha-rosto-preview" style="font-family:Georgia,serif;font-size:13px;line-height:1.45;color:#111;">
  ${logoHtml}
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
  ${
    (opts?.pendenciasQuestionario || []).length
      ? `<h3>Anexo §6 — campos opcionais vazios</h3><ul>${(
          opts?.pendenciasQuestionario || []
        )
          .map(
            (p) =>
              `<li><mark style="background:#fef08a;padding:0 2px;">[PENDENTE: ${escapeHtml(p)}]</mark></li>`,
          )
          .join('')}</ul>`
      : ''
  }
</div>`
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export {
  nomeArquivoFolhaRosto,
  nomeArquivoPeticaoInicial,
  tituloDocumentoSeguroDefeso,
} from '@/lib/seguro-defeso/nomes'

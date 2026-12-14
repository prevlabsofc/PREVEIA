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
  type ProvasFolhaRosto,
  type ResultadoValoresFolha,
  conferirFolhaComPeticao,
  formatarLinhaParteAutoraFolha,
  montarValoresFolhaRosto,
  periodosAnterioresInformativos,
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

/** Resolve o modelo em runtime (cwd/NFT podem diferir do momento do build). */
export function resolverCaminhoModeloFolhaRosto(): string {
  const oficial = path.join(
    process.cwd(),
    'templates',
    'Folha_de_Rosto_Matriz_Marple_Rural_V1.docx',
  )
  if (fs.existsSync(oficial)) return oficial
  const fallback = path.join(
    process.cwd(),
    'assets',
    'modelos',
    'folha-rosto-seguro-defeso-v1.docx',
  )
  if (fs.existsSync(fallback)) return fallback
  return oficial
}

/**
 * Caminho preferencial (templates/). Preferir `resolverCaminhoModeloFolhaRosto()`
 * em runtime — esta constante aponta ao oficial para scripts locais.
 */
export const CAMINHO_MODELO_FOLHA_ROSTO = path.join(
  process.cwd(),
  'templates',
  'Folha_de_Rosto_Matriz_Marple_Rural_V1.docx',
)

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
 * Formata a linha "Parte autora" sem alterar o arquivo-modelo
 * (só o document.xml gerado).
 */
function aplicarParteAutoraFormatada(
  xml: string,
  linha: string,
): string {
  const linhaLimpa = linha.replace(/\s+/g, ' ').trim()
  return xml.replace(reP(), (pXml) => {
    const texto = textoDoParagrafoXml(pXml)
    if (!texto.includes('Parte autora:')) return pXml
    return colapsarTextoParagrafoXml(pXml, `Parte autora: ${linhaLimpa}.`)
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
  const nomeEsc = (escritorio.nome || '').trim().toLowerCase()
  const advs = escritorio.advogados
    .filter((a) => a.nome.trim())
    .filter(
      (a) => !nomeEsc || a.nome.trim().toLowerCase() !== nomeEsc,
    )
    .slice(0, 2)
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
  caminho?: string,
): boolean {
  try {
    const p = caminho || resolverCaminhoModeloFolhaRosto()
    return fs.existsSync(p)
  } catch {
    return false
  }
}

export function carregarModeloFolhaRosto(
  caminho?: string,
): Buffer {
  const p = caminho || resolverCaminhoModeloFolhaRosto()
  if (!fs.existsSync(p)) {
    throw new Error(
      'Modelo oficial de folha de rosto não disponível. Sinalizar pendência; não inventar substituto.',
    )
  }
  return fs.readFileSync(p)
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
      carregarModeloFolhaRosto(opts?.caminhoModelo)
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
    docXml = aplicarParteAutoraFormatada(
      docXml,
      formatarLinhaParteAutoraFolha(entrada.dados, valores.mapa),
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

/**
 * Prévia HTML das 7 seções (mesmos dados do .docx).
 * // TODO-INTEGRACAO: converter o .docx preenchido para PDF/imagem no servidor
 * (LibreOffice/headless ou serviço) quando a runtime Vercel permitir; até lá
 * esta prévia HTML é a fonte da aba "Folha de rosto".
 */
export function montarHtmlPreviewFolhaRosto(
  valores: ResultadoValoresFolha,
  escritorio: EntradaFolhaRosto['escritorio'],
  opts?: {
    pendenciasQuestionario?: string[]
    /** Data-URL da logo do escritório; se ausente, omite (sem caixa vazia). */
    logoDataUrl?: string | null
    /** Dados para concordância de "nascido(a)" na linha da parte autora. */
    dadosParteAutora?: EntradaFolhaRosto['dados']
  },
): string {
  const m = valores.mapa
  const mark = (v: string) => {
    const esc = escapeHtml(v)
    if (v.includes('[PENDENTE:')) {
      return esc.replace(
        /\[PENDENTE: ([^\]]+)\]/g,
        '<mark style="background:#fef08a;padding:0 2px;">[PENDENTE: $1]</mark>',
      )
    }
    return esc
  }
  const provasRows = LABELS_PROVAS_FOLHA.map(({ key, label }) => {
    const x = valores.provas[key] ? '[x]' : '[ ]'
    return `<li style="margin:2px 0;"><code>${x}</code> ${escapeHtml(label)}</li>`
  }).join('')

  const nomeEscNorm = (escritorio.nome || '').trim().toLowerCase()
  const advs = escritorio.advogados
    .filter((a) => a.nome.trim())
    .filter(
      (a) => !nomeEscNorm || a.nome.trim().toLowerCase() !== nomeEscNorm,
    )
    .slice(0, 2)
    .map((a) => {
      const oab = (a.oab || '').trim()
      return `<div>${escapeHtml(a.nome)}${oab ? ` — ${escapeHtml(oab)}` : ''}</div>`
    })
    .join('')

  const logoHtml = opts?.logoDataUrl?.startsWith('data:image/')
    ? `<div style="text-align:center;margin:0 0 10px;"><img src="${escapeHtml(opts.logoDataUrl)}" alt="" style="max-height:48px;max-width:160px;object-fit:contain;"/></div>`
    : ''

  const nomeEscritorioHtml = escritorio.nome
    ? `<p style="text-align:center;margin:0 0 8px;font-size:12px;color:#334155;">${escapeHtml(escritorio.nome)}</p>`
    : ''

  const parteAutora = opts?.dadosParteAutora
    ? formatarLinhaParteAutoraFolha(opts.dadosParteAutora, m)
    : `${m.NOME}, nascido(a) em ${m.NASCIMENTO} (${m.IDADE}), CPF nº ${m.CPF}`

  const periodosTxt = m['PERÍODOS ANTERIORES']
  const periodosOk =
    !periodosTxt.startsWith('[PENDENTE:') &&
    periodosAnterioresInformativos(periodosTxt)
  const sintese04 = periodosOk
    ? `Parte autora exerce pesca artesanal com RGP desde ${mark(m['ANO RGP'])} e concessões em ${mark(periodosTxt)}. Apesar das provas apresentadas, ${mark(m['SÍNTESE DOS INDEFERIMENTOS'])} por respostas consideradas incompatíveis na entrevista, sem individualização do quesito impeditivo.`
    : `Parte autora exerce pesca artesanal com RGP desde ${mark(m['ANO RGP'])}. Períodos anteriores: ${mark(periodosTxt)}. Apesar das provas apresentadas, ${mark(m['SÍNTESE DOS INDEFERIMENTOS'])} por respostas consideradas incompatíveis na entrevista, sem individualização do quesito impeditivo.`

  return `<div class="folha-rosto-preview" style="font-family:Georgia,'Times New Roman',serif;font-size:13px;line-height:1.45;color:#111;background:#fff;padding:20px 22px;border:1px solid #e5e7eb;border-radius:4px;">
  <!-- TODO-INTEGRACAO: prévia pixel-perfect via conversão .docx → PDF/imagem -->
  ${logoHtml}
  ${nomeEscritorioHtml}
  <h2 style="text-align:center;margin:0 0 4px;font-size:16px;">FOLHA DE ROSTO PROCESSUAL</h2>
  <p style="text-align:center;margin:0 0 14px;font-size:12px;color:#334155;">Quadro Sinóptico da Petição Inicial<br/>Concessão de Seguro-Defeso 2025/2026</p>
  <h3 style="font-size:13px;margin:14px 0 6px;">01 — Identificação</h3>
  <p style="margin:4px 0;">Competência: Juizado Especial Federal – ${mark(m['SUBSEÇÃO – UF'])}.</p>
  <p style="margin:4px 0;">Parte autora: ${mark(parteAutora)}.</p>
  <p style="margin:4px 0;">Perfil: Pescador(a) artesanal ribeirinho(a) rural – ${mark(m['PERFIL DE ESCOLARIDADE'])}</p>
  <p style="margin:4px 0;">Domicílio: ${mark(m.DOMICÍLIO)}.</p>
  <p style="margin:4px 0;">Valor da causa: ${mark(m['VALOR DA CAUSA'])} · Parcelas: ${mark(m.PARCELAS)}</p>
  <p style="margin:4px 0;">Defeso: 15/11/25 a 15/03/26</p>
  <h3 style="font-size:13px;margin:14px 0 6px;">02 — Tramitação</h3>
  <p style="margin:4px 0;">Renúncia ao excedente: ${mark(m['RENÚNCIA AO EXCEDENTE'])}</p>
  <p style="margin:4px 0;">Destaque de honorários: ${mark(m['DESTAQUE CONFORME CONTRATO'])}</p>
  <h3 style="font-size:13px;margin:14px 0 6px;">03 — Administrativo</h3>
  <p style="margin:4px 0;">Protocolo: ${mark(m.PROTOCOLO)} · DER: ${mark(m.DER)}</p>
  <p style="margin:4px 0;">Recurso: ${mark(m.RECURSO)} · Data recurso: ${mark(m['DATA RECURSO'])}</p>
  <p style="margin:4px 0;">Indeferimento: ${mark(m['DATA INDEFERIMENTO'])} · Decisão recursal: ${mark(m['DATA DECISÃO RECURSAL'])}</p>
  <h3 style="font-size:13px;margin:14px 0 6px;">04 — Controvérsia</h3>
  <p style="margin:4px 0;">${sintese04}</p>
  <h3 style="font-size:13px;margin:14px 0 6px;">05 — Principais elementos probatórios</h3>
  <ul style="margin:4px 0;padding-left:1.2em;">${provasRows}</ul>
  <h3 style="font-size:13px;margin:14px 0 6px;">06 — Pretensão jurídica</h3>
  <p style="margin:4px 0;">Pedido principal: Concessão judicial do seguro-defeso 2025/2026, independentemente de nova entrevista quando comprovados os requisitos legais, com condenação da União ao pagamento das parcelas devidas e acréscimos legais.</p>
  <p style="margin:4px 0;">Pedido subsidiário: Anulação das decisões e reprocessamento em 30 dias, ou prazo judicial, com entrevista acessível, acompanhamento por pessoa de confiança e preservação da DER e dos efeitos financeiros.</p>
  <h3 style="font-size:13px;margin:14px 0 6px;">07 — Representação</h3>
  ${advs || '<p style="margin:4px 0;"><em>(sem advogados)</em></p>'}
  <p style="margin:4px 0;">Poderes: ${mark(m['PODERES CONFORME PROCURAÇÃO'])}</p>
  <p style="margin:4px 0;">Honorários: ${mark(m['DESTAQUE CONFORME CONTRATO E PEDIDO'])}</p>
  <p style="margin:4px 0;">${escapeHtml(escritorio.endereco)}</p>
  <p style="margin:4px 0;">${escapeHtml([escritorio.telefones, escritorio.email].filter(Boolean).join(' | '))}</p>
  ${
    (opts?.pendenciasQuestionario || []).length
      ? `<h3 style="font-size:13px;margin:14px 0 6px;">Anexo §6 — campos opcionais vazios</h3><ul>${(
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

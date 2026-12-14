/**
 * Gera Peticao_Inicial_*.docx a partir da matriz V3 (modo híbrido).
 * Edita document.xml + header/footer/logo do escritório.
 * styles/numbering/settings/theme permanecem iguais ao template.
 */

import fs from 'fs'
import path from 'path'
import PizZip from 'pizzip'
import { PERCENTUAL_HONORARIOS_PADRAO_V3 } from '@/lib/seguro-defeso/constantes'
import {
  assertSemColchetesMaiusculos,
  assertSemColorPlaceholder,
  assertSemShadingPlaceholder,
  colapsarTextoParagrafoXml,
  encurtarDatasTimeline02,
  exigirAncora,
  limparColorPlaceholderRestante,
  limparShadingAmareloMantidos,
  limparShadingsPlaceholderRestantes,
  reP,
  removerColunasTabelaPorAncora,
  removerLinhasTabelaPorAncora,
  removerParagrafosXml,
  substituirAncoraPorParagrafos,
  substituirPlaceholdersNoXml,
  substituirTextoNoRunXml,
  textoDoParagrafoXml,
  textoPlanoDeXml,
} from '@/lib/seguro-defeso/docx-xml'
import { formatarLinhaAdvogadoAssinatura } from '@/lib/seguro-defeso/folha-rosto-entrada'
import type { ProvasFolhaRosto } from '@/lib/seguro-defeso/folha-rosto-valores'
import {
  inferirProvasFolha,
  periodosAnterioresInformativos,
} from '@/lib/seguro-defeso/folha-rosto-valores'
import {
  extrairPeriodosEParcelasBeneficio,
  formatarListaPeriodosBeneficio,
} from '@/lib/seguro-defeso/normalizar-campos-chat'
import type {
  ConteudoSeguroDefeso,
  DadosSeguroDefeso,
} from '@/lib/seguro-defeso/tipos'
import { calcularValorCausaDefeso } from '@/lib/seguro-defeso/valor-causa'
import { parseDataLocal } from '@/lib/validar-form-peticao'

const TEMPLATES_DIR = path.join(process.cwd(), 'templates')
const ASSETS_DIR = path.join(process.cwd(), 'assets', 'modelos')

/** Preferência: templates/ com nome oficial; fallback assets/modelos. */
export const CAMINHO_MODELO_PETICAO_MATRIZ = (() => {
  const oficial = path.join(
    TEMPLATES_DIR,
    'Peticao_Matriz_Aprendizagem_Marple_Rural_V3.docx',
  )
  if (fs.existsSync(oficial)) return oficial
  return path.join(ASSETS_DIR, 'peticao-matriz-seguro-defeso-v3.docx')
})()

const CUSTODIO_NOME_ESCRITORIO = 'CUSTÓDIO ADVOGADOS & CONSULTORES ASSOCIADOS'

const AVISO_TESE_LABORAL =
  'Tese laboral exige análise individual' as const

export type EscritorioPeticaoMatriz = {
  enderecoRodape?: string
  telefones?: string
  email?: string
  logoDataUrl?: string | null
}

function t(s: string | undefined | null): string {
  return String(s || '').trim()
}

function valorData(valor: string | undefined | null): string {
  const v = t(valor)
  return v && parseDataLocal(v) ? v : ''
}

function valorAno(valor: string | undefined | null): string {
  const v = t(valor)
  if (/^\d{4}$/.test(v)) {
    const y = Number(v)
    if (y >= 1900 && y <= 2100) return v
  }
  return ''
}

function temCicloAnterior(d: DadosSeguroDefeso): boolean {
  return Boolean(
    t(d.numeroParcelasCicloAnterior) &&
      t(d.valorUnitarioCicloAnterior) &&
      t(d.valorTotalCicloAnterior),
  )
}

export function modeloPeticaoMatrizDisponivel(
  caminho: string = CAMINHO_MODELO_PETICAO_MATRIZ,
): boolean {
  try {
    return fs.existsSync(caminho)
  } catch {
    return false
  }
}

export function carregarModeloPeticaoMatriz(
  caminho: string = CAMINHO_MODELO_PETICAO_MATRIZ,
): Buffer {
  if (!fs.existsSync(caminho)) {
    throw new Error(
      'Matriz V3 de petição Seguro-Defeso não disponível em templates/ ou assets/modelos.',
    )
  }
  return fs.readFileSync(caminho)
}

/**
 * Mapa tipado [PLACEHOLDER] → valor (nomes exatamente como na matriz V3).
 * Só inclui chaves com valor; tokens obrigatórios vazios permanecem e falham no assert final.
 * Opcionais vazios entram como '' para limpar o token.
 */
export function montarMapaPlaceholdersMatriz(
  d: DadosSeguroDefeso,
): Record<string, string> {
  const put = (mapa: Record<string, string>, k: string, v: string) => {
    if (v !== '') mapa[k] = v
  }
  const putOpt = (mapa: Record<string, string>, k: string, v: string) => {
    mapa[k] = v
  }

  const mapa: Record<string, string> = {}
  put(mapa, 'SUBSEÇÃO – UF', t(d.subsecaoJudiciariaUf))
  put(mapa, 'NOME', t(d.nome))
  put(mapa, 'NACIONALIDADE', t(d.nacionalidade))
  put(mapa, 'ESTADO CIVIL', t(d.estadoCivil))
  put(mapa, 'PROFISSÃO', t(d.profissao))
  {
    const g = t(d.nascidoA).toLowerCase()
    put(
      mapa,
      'NASCIDO/A',
      g === 'nascido' || g === 'nascida' ? g : '',
    )
  }
  put(mapa, 'NASCIMENTO', valorData(d.nascimento))
  put(mapa, 'RG', t(d.rg))
  put(mapa, 'CPF', t(d.cpf))
  put(mapa, 'ENDEREÇO COMPLETO', t(d.enderecoCompleto))
  put(mapa, 'PROTOCOLO', t(d.protocolo))
  put(mapa, 'DER', valorData(d.der))
  put(mapa, 'RECURSO', t(d.numeroRecurso))
  put(mapa, 'DATA RECURSO', valorData(d.dataRecurso))
  put(mapa, 'DATA INDEFERIMENTO', valorData(d.dataIndeferimento))
  put(mapa, 'DATA DECISÃO RECURSAL', valorData(d.dataDecisaoRecursal))
  put(mapa, 'DATA EXTRATO', valorData(d.dataExtratoPortal))
  {
    const periodosOk = periodosAnterioresInformativos(d.periodosBeneficiosAnteriores)
    let periodosValor = 'não registra concessões anteriores'
    if (periodosOk) {
      const { textoPeriodos, periodos } = extrairPeriodosEParcelasBeneficio(
        d.periodosBeneficiosAnteriores,
      )
      periodosValor =
        textoPeriodos ||
        formatarListaPeriodosBeneficio(periodos) ||
        t(d.periodosBeneficiosAnteriores)
    }
    put(mapa, 'PERÍODOS DE BENEFÍCIOS ANTERIORES', periodosValor)
    put(mapa, 'PERÍODOS ANTERIORES', periodosValor)
  }
  putOpt(mapa, 'NÚMERO DE PARCELAS', t(d.numeroParcelasCicloAnterior))
  putOpt(mapa, 'VALOR UNITÁRIO', t(d.valorUnitarioCicloAnterior))
  putOpt(mapa, 'VALOR TOTAL', t(d.valorTotalCicloAnterior))
  put(mapa, 'ANO ELEITORAL', valorAno(d.anosDomicilioEleitoral))
  put(mapa, 'ANO COLÔNIA', valorAno(d.anosColonia))
  put(mapa, 'ANO CEI', valorAno(d.anosCei))
  put(mapa, 'ANO RGP', valorAno(d.anosRgp))
  put(mapa, 'COLÔNIA', t(d.colonia))
  put(mapa, 'DATA CERTIFICADO', valorData(d.dataCertificadoMpa))
  put(mapa, 'DATA CADÚNICO', valorData(d.dataCadUnico))
  put(mapa, 'DATA CEI', valorData(d.dataCei))
  put(mapa, 'DATA RGP', valorData(d.dataRgp))
  put(mapa, 'RGP', t(d.numeroRgp))
  put(mapa, 'MUNICÍPIO/UF E COMUNIDADE RURAL', t(d.municipioComunidade))
  put(mapa, 'MUNICÍPIO/UF', t(d.municipioUfEleitoral))
  put(mapa, 'NOME DA COMUNIDADE', t(d.nomeComunidade))
  put(mapa, 'DATA DOMICÍLIO ELEITORAL', valorData(d.dataDomicilioEleitoral))
  put(
    mapa,
    'JUSTIFICATIVA INFORMADA NO QUESTIONÁRIO',
    t(d.justificativaQuestionario33),
  )
  putOpt(
    mapa,
    'COMPLEMENTO TERRITORIAL CONFORME PROVAS',
    t(d.complementoTerritorial),
  )
  put(mapa, 'DATA FIM VÍNCULO', valorData(d.dataFimVinculo))
  put(mapa, 'DATA RETORNO', valorData(d.dataRetorno))
  put(
    mapa,
    'DATA NOTIFICAÇÃO ORÇAMENTÁRIA',
    valorData(d.dataNotificacaoOrcamentaria),
  )
  return mapa
}

function ehInstrucaoMatriz(texto: string): boolean {
  const s = texto.trim()
  if (!s) return false
  if (
    /^\[ENTREVISTA INTEGRAL/.test(s) ||
    /^\[TESES INDIVIDUALIZADAS/.test(s) ||
    /^\[SÍNTESE DAS RESPOSTAS FAVORÁVEIS/.test(s)
  ) {
    return false
  }
  if (/^MATRIZ DE APRENDIZAGEM/.test(s)) return true
  if (/Azul:\s*dados concretos/i.test(s)) return true
  if (/^COMPLEMENTO COMUM\s*—/.test(s)) return true
  if (/^[AB]\s*—\s/.test(s)) return true
  if (
    /^\[(Confirmar|Selecionar|Conferir|Colar|Inserir|Manter|INSERIR|Se não houve|Relacionar)/i.test(
      s,
    )
  ) {
    return true
  }
  return false
}

function adaptarParagrafosCondicionais(
  xml: string,
  d: DadosSeguroDefeso,
  ia4?: string,
): string {
  const statusRecurso =
    d.houveRecurso === true ? 'sim' : d.houveRecurso === false ? 'nao' : 'pendente'
  const ciclo = temCicloAnterior(d)

  return xml.replace(reP(), (pXml) => {
    const texto = textoDoParagrafoXml(pXml)

    // B1 — 1.3 Interesse de agir
    if (
      texto.includes('O requerimento nº') &&
      (texto.includes('[PROTOCOLO]') || texto.includes('foi apresentado em')) &&
      texto.includes('interesse processual')
    ) {
      if (statusRecurso === 'sim') return pXml
      const novo =
        'O requerimento nº [PROTOCOLO] foi apresentado em [DER], dentro do período de defeso. O indeferimento de [DATA INDEFERIMENTO] configura resistência administrativa e interesse processual.'
      return colapsarTextoParagrafoXml(pXml, novo)
    }

    // B2 — ciclo anterior / períodos (variante sem benefício quando não há concessões)
    if (
      texto.includes('Portal da Transparência') &&
      texto.includes('[DATA EXTRATO]')
    ) {
      const periodosOk = periodosAnterioresInformativos(d.periodosBeneficiosAnteriores)
      const base = periodosOk
        ? `O histórico oficial de parcelas pagas de SDPA, extraído do Portal da Transparência em [DATA EXTRATO] e juntado em anexo, registra concessões nos períodos [PERÍODOS DE BENEFÍCIOS ANTERIORES], corroborando a continuidade da atividade pesqueira.`
        : `O histórico oficial de parcelas pagas de SDPA, extraído do Portal da Transparência em [DATA EXTRATO] e juntado em anexo, não registra concessões anteriores, sendo o presente requerimento o primeiro pedido do benefício pela parte autora.`
      const extra =
        periodosOk && ciclo
          ? ` No ciclo imediatamente anterior, a parte autora recebeu [NÚMERO DE PARCELAS] parcelas de [VALOR UNITÁRIO], totalizando [VALOR TOTAL], conforme histórico oficial de pagamentos, reforçando a continuidade da atividade pesqueira reconhecida pela própria Administração Pública.`
          : ''
      return colapsarTextoParagrafoXml(pXml, base + extra)
    }

    if (
      texto.includes('Portal Emprega Brasil relaciona') &&
      texto.includes('impedimento relacionado')
    ) {
      if (statusRecurso === 'nao') {
        return colapsarTextoParagrafoXml(pXml, texto.replace(', no recurso,', ''))
      }
      return pXml
    }

    if (
      texto.includes('[COMPLEMENTO TERRITORIAL CONFORME PROVAS]') &&
      !t(d.complementoTerritorial)
    ) {
      const novo = texto
        .replace(/\s*\[COMPLEMENTO TERRITORIAL CONFORME PROVAS\]\.?/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim()
      return colapsarTextoParagrafoXml(pXml, novo)
    }

    // B6 — limpa marcador inline do título 6.3
    if (texto.includes('Possibilidade de equívoco de compreensão')) {
      const novo = texto
        .replace(
          /\s*\[APLICAR CONFORME PERFIL DE ESCOLARIDADE E COMPREENSÃO CONFIRMADO NO QUESTIONÁRIO\]/g,
          '',
        )
        .trim()
      return colapsarTextoParagrafoXml(pXml, novo)
    }

    // B7 — contextualizar auxílio de terceiros (IA4)
    if (texto.includes('Eventual uso de celular')) {
      const token =
        '[CONTEXTUALIZAR AUXÍLIO DE TERCEIROS E LIMITAÇÕES DE ACESSO, SE CONFIRMADOS]'
      const novo = t(ia4)
        ? texto.replace(token, t(ia4))
        : texto.replace(` ${token}`, '').replace(token, '')
      return colapsarTextoParagrafoXml(pXml, novo.trim())
    }

    // Sem benefício anterior: exclui parágrafo de histórico de concessões (3.4)
    if (
      !periodosAnterioresInformativos(d.periodosBeneficiosAnteriores) &&
      texto.includes('O histórico de concessões do seguro-defeso entre')
    ) {
      return ''
    }

    if (
      texto.includes('A parte autora compareceu, requereu, recorreu') &&
      statusRecurso === 'nao'
    ) {
      return colapsarTextoParagrafoXml(
        pXml,
        texto.replace('compareceu, requereu, recorreu e', 'compareceu, requereu e'),
      )
    }

    if (
      texto.includes('íntegra do requerimento e do recurso apresentado') &&
      statusRecurso === 'nao'
    ) {
      return colapsarTextoParagrafoXml(
        pXml,
        texto.replace(
          'requerimento e do recurso apresentado',
          'requerimento apresentado',
        ),
      )
    }

    if (texto.includes('destaque dos honorários contratuais de')) {
      const pctRaw = d.percentualHonorariosContratuais
      const pct =
        pctRaw != null && Number.isFinite(pctRaw) && pctRaw > 0
          ? pctRaw
          : PERCENTUAL_HONORARIOS_PADRAO_V3
      const novo = texto.replace(
        /honorários contratuais de \d+%/,
        `honorários contratuais de ${pct}%`,
      )
      if (novo !== texto) return colapsarTextoParagrafoXml(pXml, novo)
    }

    if (texto === 'Santarém/PA, data do protocolo.') {
      const local = t(d.subsecaoJudiciariaUf) || 'Santarém/PA'
      return colapsarTextoParagrafoXml(pXml, `${local}, data do protocolo.`)
    }

    return pXml
  })
}

/** B3 / B4 — variantes A/B territoriais e laborais. */
function aplicarVariantesAB(xml: string, d: DadosSeguroDefeso): string {
  const v33 = d.variante33 === 'B' ? 'B' : 'A'
  const v34 = d.variante34 === 'B' ? 'B' : 'A'

  return removerParagrafosXml(xml, (texto) => {
    if (texto.startsWith('A — Mora e vota')) return true
    if (texto.startsWith('B — Mora na comunidade')) return true
    if (
      v33 === 'A' &&
      texto.includes('[MUNICÍPIO/UF]') &&
      texto.includes('[NOME DA COMUNIDADE]') &&
      texto.includes('sede urbana')
    ) {
      return true
    }
    if (
      v33 === 'A' &&
      texto.startsWith('Tal circunstância é compatível com a realidade territorial')
    ) {
      return true
    }
    if (
      v33 === 'B' &&
      texto.includes('[MUNICÍPIO/UF E COMUNIDADE RURAL]') &&
      texto.includes('corroborando o vínculo territorial')
    ) {
      return true
    }

    if (texto.startsWith('A — Sem vínculos')) return true
    if (texto.startsWith('B — Vínculos pretéritos')) return true
    if (
      v34 === 'A' &&
      texto.includes('[DATA FIM VÍNCULO]') &&
      texto.includes('[DATA RETORNO]')
    ) {
      return true
    }
    if (
      v34 === 'B' &&
      texto.includes('A CTPS Digital não registra contratos de trabalho')
    ) {
      return true
    }

    return false
  })
}

/** B8 — Cap. X condicional + renumeração XI/XII/XIII. */
function aplicarCapituloX(xml: string, d: DadosSeguroDefeso): string {
  if (d.temNotificacaoOrcamentaria) {
    exigirAncora(xml, 'X – DA NOTIFICAÇÃO', { includes: true })
    return xml
  }

  let out = removerParagrafosXml(xml, (texto) => {
    if (/^X\s*[–—-]/.test(texto) && /NOTIFICAÇÃO SOBRE LIMITAÇÃO/.test(texto)) {
      return true
    }
    if (texto.includes('[DATA NOTIFICAÇÃO ORÇAMENTÁRIA]')) return true
    if (
      texto.includes(
        'compete à União comprovar eventual circunstância jurídica ou orçamentária',
      )
    ) {
      return true
    }
    if (texto.startsWith('Fontes oficiais: Senado Federal')) return true
    return false
  })

  out = out.replace(reP(), (pXml) => {
    const texto = textoDoParagrafoXml(pXml)
    if (/^XI\s*[–—-]/.test(texto)) {
      return colapsarTextoParagrafoXml(pXml, texto.replace(/^XI/, 'X'))
    }
    if (/^XII\s*[–—-]/.test(texto)) {
      return colapsarTextoParagrafoXml(pXml, texto.replace(/^XII/, 'XI'))
    }
    if (/^XIII\s*[–—-]/.test(texto)) {
      return colapsarTextoParagrafoXml(pXml, texto.replace(/^XIII/, 'XII'))
    }
    if (/^11\.(1|2)\./.test(texto)) {
      return colapsarTextoParagrafoXml(pXml, texto.replace(/^11\./, '10.'))
    }
    return pXml
  })
  return out
}

/** B6 — remove 6.3 se sem limitação; renumera 6.4→6.3 e 6.5→6.4. */
function aplicarPerfilCompreensao(xml: string, d: DadosSeguroDefeso): string {
  if (d.perfilCompreensao) {
    exigirAncora(xml, '6.3. Possibilidade de equívoco', { includes: true })
    return xml
  }

  let out = removerParagrafosXml(xml, (texto) => {
    if (texto.includes('Possibilidade de equívoco de compreensão')) return true
    if (
      texto.startsWith(
        'As limitações de leitura e interpretação da parte autora',
      )
    ) {
      return true
    }
    return false
  })

  out = out.replace(reP(), (pXml) => {
    const texto = textoDoParagrafoXml(pXml)
    if (/^6\.4\./.test(texto.trim())) {
      return colapsarTextoParagrafoXml(pXml, texto.replace(/^6\.4\./, '6.3.'))
    }
    if (/^6\.5\./.test(texto.trim())) {
      return colapsarTextoParagrafoXml(pXml, texto.replace(/^6\.5\./, '6.4.'))
    }
    return pXml
  })
  return out
}

/** Sem recurso: remove colunas Recurso (2) e Decisão recursal (5) da LINHA DO TEMPO 02. */
function limparTimelineRecurso(xml: string, d: DadosSeguroDefeso): string {
  if (d.houveRecurso !== false) return xml
  // Título "LINHA DO TEMPO 02" fica fora da tabela — âncora interna:
  return removerColunasTabelaPorAncora(xml, 'Início do defeso', [2, 5])
}

/** Sem concessões anteriores: remove coluna "Benefícios anteriores" da LINHA DO TEMPO 01. */
function limparTimelineBeneficiosAnteriores(
  xml: string,
  d: DadosSeguroDefeso,
): string {
  if (periodosAnterioresInformativos(d.periodosBeneficiosAnteriores)) return xml
  return removerColunasTabelaPorAncora(xml, 'Benefícios anteriores', [4])
}

/** Sem recurso: remove FIGURA 02. */
function aplicarFiguras(xml: string, d: DadosSeguroDefeso): string {
  if (d.houveRecurso === true) return xml

  let removing = false
  return xml.replace(reP(), (pXml) => {
    const texto = textoDoParagrafoXml(pXml)
    if (/FIGURA 02/.test(texto)) {
      removing = true
      return ''
    }
    if (removing) {
      if (/<w:drawing\b/.test(pXml)) return ''
      if (/Fonte: Portal Emprega Brasil/.test(texto) && /recursal/i.test(texto)) {
        removing = false
        return ''
      }
      if (texto.includes('A decisão recursal remete')) return ''
      if (/^5\.2/.test(texto) || texto.startsWith('O art. 50')) {
        removing = false
        return pXml
      }
    }
    return pXml
  })
}

/** B5 — Quadro 01: remove linhas de documentos não apresentados. */
function aplicarQuadro01(
  xml: string,
  provas: ProvasFolhaRosto,
  d: DadosSeguroDefeso,
): string {
  const temCertificado = Boolean(t(d.dataCertificadoMpa))
  // Título "QUADRO 01" fica fora da tabela — âncora interna:
  return removerLinhasTabelaPorAncora(
    xml,
    'Requisito ou aspecto',
    (textoLinha) => {
      if (textoLinha.startsWith('Condição artesanal')) {
        return !(provas.rgp || provas.cei)
      }
      if (textoLinha.startsWith('Regularidade profissional')) {
        return !temCertificado
      }
      if (textoLinha.startsWith('Exercício da pesca')) {
        return !provas.reapDaes
      }
      if (textoLinha.startsWith('Recolhimentos exigíveis')) {
        return !provas.reapDaes
      }
      if (textoLinha.startsWith('Histórico laboral')) {
        return !provas.cnisCtps
      }
      if (textoLinha.startsWith('Vínculo territorial')) {
        return !(provas.eleitoralTerritorial || provas.cadUnico)
      }
      if (textoLinha.startsWith('Continuidade profissional')) {
        return !provas.historicoSd
      }
      if (textoLinha.startsWith('Requisitos cadastrais')) {
        return !provas.cadUnico
      }
      return false
    },
  )
}

/** IA1–IA3 — pontos exclusivos de texto da IA. */
function aplicarPontosIa(xml: string, d: DadosSeguroDefeso): string {
  const linhasEntrevista = t(d.entrevistaIntegral)
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)

  if (!linhasEntrevista.length) {
    throw new Error('Campos não preenchidos na matriz: [ENTREVISTA INTEGRAL]')
  }
  let out = substituirAncoraPorParagrafos(
    xml,
    (texto) => /^\[ENTREVISTA INTEGRAL/.test(texto),
    linhasEntrevista,
  )

  const tesesLinhas = t(d.tesesIndividualizadas)
    .split(/\n+/)
    .map((l) =>
      l
        .trim()
        .replace(/^Tese\s*\d+\s*[:.\-–—]\s*/i, '')
        .replace(/<w:br\b[^>]*\/>/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean)
  out = substituirAncoraPorParagrafos(
    out,
    (texto) => /^\[TESES INDIVIDUALIZADAS/.test(texto),
    tesesLinhas,
  )

  const sintese = t(d.sinteseRespostasFavoraveis)
  out = substituirAncoraPorParagrafos(
    out,
    (texto) => /^\[SÍNTESE DAS RESPOSTAS FAVORÁVEIS/.test(texto),
    sintese ? [sintese] : [],
  )

  return out
}

function aplicarAssinaturas(xml: string, d: DadosSeguroDefeso): string {
  const nomeEsc = t(d.nomeEscritorio)
  const nomeEscNorm = nomeEsc.toLowerCase()
  const advs = (d.advogadosAssinatura || [])
    .filter((a) => t(a.nome))
    .filter(
      (a) => !nomeEscNorm || t(a.nome).toLowerCase() !== nomeEscNorm,
    )

  // Linhas da matriz: escritório + até 2 advogados Custódio.
  const ancoraEscritorio = (texto: string) =>
    texto.includes('CUSTÓDIO ADVOGADOS') || texto === CUSTODIO_NOME_ESCRITORIO
  const ancoraAdv1 = (texto: string) =>
    texto.includes('Fernando Custódio da Silva')
  const ancoraAdv2 = (texto: string) =>
    texto.includes('Fábio Custódio de Moraes')

  let out = xml.replace(reP(), (pXml) => {
    const texto = textoDoParagrafoXml(pXml)
    if (ancoraEscritorio(texto)) {
      if (!nomeEsc) return ''
      return colapsarTextoParagrafoXml(pXml, nomeEsc.toUpperCase())
    }
    if (ancoraAdv1(texto)) {
      const a = advs[0]
      if (!a) return ''
      return colapsarTextoParagrafoXml(
        pXml,
        formatarLinhaAdvogadoAssinatura(a.nome, a.oab),
      )
    }
    if (ancoraAdv2(texto)) {
      const a = advs[1]
      if (!a) return ''
      return colapsarTextoParagrafoXml(
        pXml,
        formatarLinhaAdvogadoAssinatura(a.nome, a.oab),
      )
    }
    return pXml
  })

  // Advogados além dos 2 slots da matriz: clona o estilo do 1º slot.
  if (advs.length > 2) {
    const extras = advs.slice(2).map((a) =>
      formatarLinhaAdvogadoAssinatura(a.nome, a.oab),
    )
    let inseriu = false
    out = out.replace(reP(), (pXml) => {
      const texto = textoDoParagrafoXml(pXml)
      if (inseriu) return pXml
      if (!advs[1] || !texto.includes(formatarLinhaAdvogadoAssinatura(advs[1].nome, advs[1].oab))) {
        if (
          advs[0] &&
          texto.includes(formatarLinhaAdvogadoAssinatura(advs[0].nome, advs[0].oab))
        ) {
          inseriu = true
          return (
            pXml +
            extras
              .map((linha) => colapsarTextoParagrafoXml(pXml, linha))
              .join('')
          )
        }
        return pXml
      }
      inseriu = true
      return (
        pXml +
        extras.map((linha) => colapsarTextoParagrafoXml(pXml, linha)).join('')
      )
    })
  }

  return out
}

const LOGO_MAX_CX = 1332000
const LOGO_MAX_CY = 782434

function dataUrlParaImagem(dataUrl: string): {
  bytes: Buffer
  ext: 'png' | 'jpeg'
} | null {
  const m = dataUrl.match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/i)
  if (!m) return null
  const kind = (m[1] || '').toLowerCase()
  if (kind === 'webp') return null
  const ext: 'png' | 'jpeg' = kind === 'png' ? 'png' : 'jpeg'
  try {
    const bytes = Buffer.from(m[2] || '', 'base64')
    if (bytes.length < 32) return null
    return { bytes, ext }
  } catch {
    return null
  }
}

function dimensoesPng(bytes: Buffer): { w: number; h: number } | null {
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    const w =
      (bytes[16]! << 24) | (bytes[17]! << 16) | (bytes[18]! << 8) | bytes[19]!
    const h =
      (bytes[20]! << 24) | (bytes[21]! << 16) | (bytes[22]! << 8) | bytes[23]!
    if (w > 0 && h > 0) return { w, h }
  }
  return null
}

function ajustarExtentNoMaximo(
  wPx: number,
  hPx: number,
  maxCx: number,
  maxCy: number,
): { cx: number; cy: number } {
  const ratio = wPx > 0 && hPx > 0 ? wPx / hPx : maxCx / maxCy
  let cx = maxCx
  let cy = Math.round(cx / ratio)
  if (cy > maxCy) {
    cy = maxCy
    cx = Math.round(cy * ratio)
  }
  return { cx, cy }
}

/** Substitui logo Custódio (image3) pelo do escritório; sem logo → remove só o drawing. */
export function aplicarLogoCabecalhoPeticao(
  zip: PizZip,
  logoDataUrl?: string | null,
): void {
  const headerPath = 'word/header1.xml'
  const relsPath = 'word/_rels/header1.xml.rels'
  const headerFile = zip.file(headerPath)
  if (!headerFile) return
  let header = headerFile.asText()

  const img = logoDataUrl ? dataUrlParaImagem(logoDataUrl) : null
  if (!img) {
    header = header.replace(/<w:drawing\b[\s\S]*?<\/w:drawing>/g, '')
    zip.file(headerPath, header)
    return
  }

  const mediaName =
    img.ext === 'png' ? 'word/media/image3.png' : 'word/media/image3.jpeg'
  zip.file(mediaName, img.bytes)

  const relsFile = zip.file(relsPath)
  if (relsFile) {
    let rels = relsFile.asText()
    const target = mediaName.replace(/^word\//, '')
    if (/Target="media\/image3\.(png|jpeg|jpg)"/i.test(rels)) {
      rels = rels.replace(
        /Target="media\/image3\.(png|jpeg|jpg)"/i,
        `Target="${target}"`,
      )
    } else {
      rels = rels.replace(
        /<\/Relationships>/,
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${target}"/></Relationships>`,
      )
    }
    zip.file(relsPath, rels)
  }

  const dim = img.ext === 'png' ? dimensoesPng(img.bytes) : null
  const { cx, cy } = ajustarExtentNoMaximo(
    dim?.w || 400,
    dim?.h || 200,
    LOGO_MAX_CX,
    LOGO_MAX_CY,
  )
  header = header.replace(
    /<wp:extent\b[^>]*\/>/g,
    `<wp:extent cx="${cx}" cy="${cy}"/>`,
  )
  header = header.replace(
    /<a:ext\b[^>]*cx="\d+"[^>]*cy="\d+"[^>]*\/>/g,
    `<a:ext cx="${cx}" cy="${cy}"/>`,
  )
  zip.file(headerPath, header)

  const ctFile = zip.file('[Content_Types].xml')
  if (ctFile && img.ext === 'jpeg') {
    let ct = ctFile.asText()
    if (!/Extension="jpeg"/i.test(ct)) {
      ct = ct.replace(
        '</Types>',
        '<Default Extension="jpeg" ContentType="image/jpeg"/></Types>',
      )
      zip.file('[Content_Types].xml', ct)
    }
  }
}

/** Rodapé: endereço + telefones|e-mail do escritório, preservando rPr. */
export function aplicarRodapeEscritorioPeticao(
  zip: PizZip,
  escritorio?: EscritorioPeticaoMatriz | null,
): void {
  const footerPath = 'word/footer1.xml'
  const footerFile = zip.file(footerPath)
  if (!footerFile || !escritorio) return
  const endereco = t(escritorio.enderecoRodape)
  const contatos = [t(escritorio.telefones), t(escritorio.email)]
    .filter(Boolean)
    .join(' | ')
  if (!endereco && !contatos) return

  let footer = footerFile.asText()
  let paraIdx = 0
  footer = footer.replace(reP(), (pXml) => {
    const i = paraIdx++
    if (i !== 0) return pXml
    const runs = [...pXml.matchAll(/<w:r\b[\s\S]*?<\/w:r>/g)]
    if (!runs.length) return pXml
    let out = pXml
    // Run 0 = endereço; run 1 = telefones | e-mail (estrutura da matriz).
    if (runs[0] && endereco) {
      out = out.replace(runs[0][0], substituirTextoNoRunXml(runs[0][0], endereco, {
        removerShadingPlaceholder: false,
      }))
    }
    if (runs[1] && contatos) {
      // Re-lê runs após 1ª troca
      const runs2 = [...out.matchAll(/<w:r\b[\s\S]*?<\/w:r>/g)]
      if (runs2[1]) {
        out = out.replace(
          runs2[1][0],
          substituirTextoNoRunXml(runs2[1][0], contatos, {
            removerShadingPlaceholder: false,
          }),
        )
      }
    } else if (runs[1] && !contatos) {
      const runs2 = [...out.matchAll(/<w:r\b[\s\S]*?<\/w:r>/g)]
      if (runs2[1]) {
        out = out.replace(
          runs2[1][0],
          substituirTextoNoRunXml(runs2[1][0], '', {
            removerShadingPlaceholder: false,
          }),
        )
      }
    }
    return out
  })
  zip.file(footerPath, footer)
}

function atualizarValorCausa(
  xml: string,
  d: DadosSeguroDefeso,
  conteudo?: ConteudoSeguroDefeso | null,
): string {
  const vc = calcularValorCausaDefeso({ valorJaRecebido: d.valorJaRecebido })
  const saldoFmt = conteudo?.valorCausaFmt || vc.saldoFmt
  const extenso =
    conteudo?.valorCausaExtenso ||
    vc.saldoExtenso.replace(/^reais?\s*/i, '') ||
    vc.saldoExtenso

  return xml.replace(reP(), (pXml) => {
    const texto = textoDoParagrafoXml(pXml)
    if (
      texto.includes(
        'proveito econômico nominal pretendido corresponde a R$ 6.484,00',
      ) ||
      texto.includes(
        'proveito econômico nominal perseguido corresponde, portanto, a R$ 6.484,00',
      )
    ) {
      return colapsarTextoParagrafoXml(
        pXml,
        texto
          .replace(/R\$ 6\.484,00/g, saldoFmt)
          .replace(
            /seis mil quatrocentos e oitenta e quatro reais/g,
            extenso.replace(/^reais?\s*/i, '') || extenso,
          ),
      )
    }
    return pXml
  })
}

export type ResultadoGeracaoPeticaoMatriz = {
  buffer: Buffer
  modeloDisponivel: boolean
  avisos: string[]
  /** Quando true, buffer vazio e aviso explica (ex.: tese laboral OUTRA). */
  bloqueado?: boolean
}

/**
 * Copia a matriz V3 e individualiza document.xml (+ header/footer/logo).
 */
export function gerarPeticaoMatrizDocx(
  d: DadosSeguroDefeso,
  opts?: {
    caminhoModelo?: string
    modeloBuffer?: Buffer
    escritorio?: EscritorioPeticaoMatriz
    conteudo?: ConteudoSeguroDefeso | null
    provas?: Partial<ProvasFolhaRosto>
    /** IA4 — texto puro para contextualizar auxílio de terceiros. */
    textoAuxilioTerceiros?: string
  },
): ResultadoGeracaoPeticaoMatriz {
  const avisos: string[] = []

  // B4 — outra situação laboral: não gera
  const v34 = String(d.variante34 || '').toUpperCase()
  if (v34 && v34 !== 'A' && v34 !== 'B') {
    return {
      buffer: Buffer.alloc(0),
      modeloDisponivel: true,
      avisos: [AVISO_TESE_LABORAL],
      bloqueado: true,
    }
  }

  let modelo: Buffer
  try {
    modelo =
      opts?.modeloBuffer ||
      carregarModeloPeticaoMatriz(
        opts?.caminhoModelo || CAMINHO_MODELO_PETICAO_MATRIZ,
      )
  } catch (err) {
    return {
      buffer: Buffer.alloc(0),
      modeloDisponivel: false,
      avisos: [
        err instanceof Error ? err.message : 'Matriz V3 indisponível',
      ],
    }
  }

  const zip = new PizZip(modelo)
  const docFile = zip.file('word/document.xml')
  if (!docFile) {
    return {
      buffer: Buffer.alloc(0),
      modeloDisponivel: true,
      avisos: ['document.xml ausente na matriz'],
    }
  }

  let docXml = docFile.asText()
  const ia4 =
    t(opts?.textoAuxilioTerceiros) || t(d.textoAuxilioTerceiros)

  try {
    // Âncoras críticas
    exigirAncora(docXml, 'MATRIZ DE APRENDIZAGEM')
    exigirAncora(docXml, 'O requerimento nº', { includes: true })
    exigirAncora(docXml, 'LINHA DO TEMPO 02', { includes: true })
    exigirAncora(docXml, 'QUADRO 01', { includes: true })

    // 1) Remover instruções / rótulos A— B—
    docXml = removerParagrafosXml(docXml, (texto) => ehInstrucaoMatriz(texto))

    // 2) Variantes A/B
    docXml = aplicarVariantesAB(docXml, d)

    // 3) Cap. X / compreensão / figuras
    docXml = aplicarCapituloX(docXml, d)
    docXml = aplicarPerfilCompreensao(docXml, d)
    docXml = aplicarFiguras(docXml, d)

    // 4) Adaptações textuais (B1/B2/B7…)
    docXml = adaptarParagrafosCondicionais(docXml, d, ia4)

    // 5) Pontos IA
    docXml = aplicarPontosIa(docXml, d)

    // 6) Timeline — remove colunas condicionais
    docXml = limparTimelineRecurso(docXml, d)
    docXml = limparTimelineBeneficiosAnteriores(docXml, d)

    // 7) Quadro 01 — só filtra linhas se provas forem informadas
    if (opts?.provas) {
      const provas = inferirProvasFolha(d, opts.provas)
      docXml = aplicarQuadro01(docXml, provas, d)
    }

    // 8) Placeholders
    const mapa = montarMapaPlaceholdersMatriz(d)
    docXml = substituirPlaceholdersNoXml(docXml, mapa)

    // 8b) Datas da Linha do Tempo 02 em dd/mm/aa
    docXml = encurtarDatasTimeline02(docXml)

    // 9) Valor da causa
    docXml = atualizarValorCausa(docXml, d, opts?.conteudo)

    // 10) Assinaturas no corpo
    docXml = aplicarAssinaturas(docXml, d)

    // 11) Limpar amarelo/azul/cor placeholder residual
    docXml = limparShadingAmareloMantidos(docXml)
    docXml = limparShadingsPlaceholderRestantes(docXml)
    docXml = limparColorPlaceholderRestante(docXml)

    assertSemColchetesMaiusculos(docXml)
    assertSemShadingPlaceholder(docXml)
    assertSemColorPlaceholder(docXml)
    if (/\(a\)/.test(textoPlanoDeXml(docXml))) {
      throw new Error('Documento contém "(a)" — use nascido/nascida')
    }
  } catch (err) {
    return {
      buffer: Buffer.alloc(0),
      modeloDisponivel: true,
      avisos: [err instanceof Error ? err.message : String(err)],
      bloqueado: true,
    }
  }

  zip.file('word/document.xml', docXml)

  aplicarLogoCabecalhoPeticao(zip, opts?.escritorio?.logoDataUrl)
  aplicarRodapeEscritorioPeticao(zip, opts?.escritorio)

  const buffer = Buffer.from(
    zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }),
  )

  return { buffer, modeloDisponivel: true, avisos }
}

export { AVISO_TESE_LABORAL }

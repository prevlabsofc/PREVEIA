/**
 * Transformações no document.xml da folha (preserva rPr/runs quando possível).
 */

import {
  configFolhaPorTipo,
  TEXTO_TEMPLATE_LINHA_DEFESO,
  TEXTO_TEMPLATE_OBJETO_SD,
  TEXTO_TEMPLATE_PERFIL_SD,
  TEXTO_TEMPLATE_REU_SD,
  TEXTO_TEMPLATE_TITULO_SD,
  TRECHO_SINTESE_SD_PERIODOS,
  TRECHO_SINTESE_SD_SEM_PERIODOS,
} from '@/lib/folha-rosto/config-por-tipo'
import type {
  EntradaFolhaRostoGenerica,
  EscritorioFolhaRosto,
  ProvasFolhaRosto,
  ResultadoValoresFolha,
} from '@/lib/folha-rosto/tipos'
import { generoFeminino, labelsProvasPorTipo } from '@/lib/folha-rosto/valores'
import {
  reP,
  reTc,
  reTbl,
  reTr,
  substituirTextoNoRunXml,
  substituirTrechoNoParagrafoXml,
  textoDoParagrafoXml,
  textoPlanoDeXml,
  unescapeXml,
} from '@/lib/seguro-defeso/docx-xml'

const CUSTODIO_FIXOS = [
  'Fernando Custódio da Silva',
  'OAB/PA 22.305-B | OAB/AM A2179',
  'Fábio Custódio de Moraes',
  'OAB/PA 18.791-B | OAB/AM A2398',
  'Rua Floriano Peixoto, 358, 1º andar, Centro, Santarém/PA – CEP 68005-060.',
  '(93) 99148-6170 | (93) 99129-2471 | custodioadvpush@gmail.com',
] as const

export function aplicarTextosConfigTipo(
  xml: string,
  entrada: EntradaFolhaRostoGenerica,
): string {
  const cfg = configFolhaPorTipo(entrada.tipo)
  const fem = generoFeminino(entrada.dados)
  const perfil = fem ? cfg.perfilFeminino : cfg.perfilMasculino
  const linhaValor = cfg.linhaValorIdentificacao({
    dib: entrada.dados.dibPretendida || entrada.dados.der,
    especie: entrada.dados.especieBeneficio,
  })

  let out = xml
  const subs: [string, string][] = [
    [TEXTO_TEMPLATE_TITULO_SD, cfg.tituloLinha3],
    [TEXTO_TEMPLATE_PERFIL_SD, perfil],
    [TEXTO_TEMPLATE_REU_SD, cfg.reu],
    [TEXTO_TEMPLATE_OBJETO_SD.replace(/\.$/, ''), cfg.objetoAcao],
    [TEXTO_TEMPLATE_LINHA_DEFESO, linhaValor],
  ]
  for (const [de, para] of subs) {
    out = out.replace(reP(), (pXml) =>
      substituirTrechoNoParagrafoXml(pXml, de, para),
    )
  }

  // Seção 06: só o rótulo em negrito; troca apenas o valor (run sem <w:b/>).
  out = out.replace(reP(), (pXml) => {
    const texto = textoDoParagrafoXml(pXml)
    if (texto.trimStart().startsWith('Pedido principal:')) {
      const antigo = texto.slice(texto.indexOf('Pedido principal:') + 'Pedido principal:'.length)
      const novo = ` ${cfg.pedidoPrincipal}`
      if (antigo === novo || antigo.trim() === cfg.pedidoPrincipal.trim()) {
        return pXml
      }
      return substituirTrechoNoParagrafoXml(pXml, antigo, novo)
    }
    if (texto.trimStart().startsWith('Pedido subsidiário:')) {
      const antigo = texto.slice(
        texto.indexOf('Pedido subsidiário:') + 'Pedido subsidiário:'.length,
      )
      const novo = ` ${cfg.pedidoSubsidiario}`
      if (antigo === novo || antigo.trim() === cfg.pedidoSubsidiario.trim()) {
        return pXml
      }
      return substituirTrechoNoParagrafoXml(pXml, antigo, novo)
    }
    return pXml
  })
  return out
}

export function aplicarSinteseSdPeriodos(xml: string): string {
  return xml.replace(reP(), (pXml) => {
    const t = textoDoParagrafoXml(pXml)
    if (!t.includes(TRECHO_SINTESE_SD_PERIODOS)) return pXml
    return substituirTrechoNoParagrafoXml(
      pXml,
      TRECHO_SINTESE_SD_PERIODOS,
      TRECHO_SINTESE_SD_SEM_PERIODOS,
    )
  })
}

export function aplicarSintese04OutrosTipos(
  xml: string,
  entrada: EntradaFolhaRostoGenerica,
  valores: ResultadoValoresFolha,
): string {
  if (entrada.tipo === 'seguro-defeso') return xml
  const sintese = valores.mapa['SÍNTESE DOS INDEFERIMENTOS'] || ''
  const ancora =
    'Parte autora exerce pesca artesanal com RGP desde'
  return xml.replace(reP(), (pXml) => {
    const t = textoDoParagrafoXml(pXml)
    if (!t.includes(ancora)) return pXml
    const novo = entrada.extras?.sintese04
      ? entrada.extras.sintese04.slice(0, 500)
      : `Parte autora requereu administrativamente o benefício previdenciário. Apesar das provas apresentadas, ${sintese}, sem fundamentação suficiente nos atos administrativos.`
    return substituirTrechoNoParagrafoXml(pXml, t.trim(), novo.trim())
  })
}

export function removerCircunstanciaSuperveniente(
  xml: string,
  remover: boolean,
): string {
  if (!remover) return xml
  return xml.replace(reP(), (pXml) => {
    const t = textoDoParagrafoXml(pXml)
    if (!t.trimStart().startsWith('Circunstância superveniente:')) return pXml
    return ''
  })
}

/** Quadro 05: mantém item com drawing; remove parágrafo inteiro se prova ausente. */
export function aplicarCheckboxesProvas(
  xml: string,
  tipo: EntradaFolhaRostoGenerica['tipo'],
  provas: ProvasFolhaRosto,
): string {
  const labels = labelsProvasPorTipo(tipo)
  const todos = new Set([
    ...labels.map((l) => l.label),
    'Registro Geral da Pesca',
    'Cadastro CEI',
    'REAP 2025 e DAEs',
    'Histórico de seguro-defeso',
    'CNIS e CTPS Digital',
    'Cadastro Único',
    'Documentação eleitoral e territorial',
    'Documentação administrativa',
    'ITR e documentos fiscais rurais',
    'Autodeclaração de segurado especial',
    'Certidão de nascimento da criança',
    'Prova de atividade rural',
    'Laudo médico / avaliação social',
    'Laudo médico',
  ])
  return xml.replace(reP(), (pXml) => {
    if (!/<w:drawing\b/.test(pXml)) return pXml
    const texto = textoDoParagrafoXml(pXml).trim()
    const item = labels.find(({ label }) => texto.includes(label))
    if (item) {
      if (!provas[item.key]) return ''
      return substituirTrechoNoParagrafoXml(pXml, texto, item.label.trim())
    }
    for (const lab of todos) {
      if (texto.includes(lab) && !labels.some((l) => l.label === lab)) {
        return ''
      }
    }
    return pXml
  })
}

export function aplicarRotulosProvasTemplate(
  xml: string,
  tipo: EntradaFolhaRostoGenerica['tipo'],
): string {
  const labels = labelsProvasPorTipo(tipo)
  let idx = 0
  const sdLabels = [
    'Registro Geral da Pesca',
    'Cadastro CEI',
    'REAP 2025 e DAEs',
    'Histórico de seguro-defeso',
    'CNIS e CTPS Digital',
    'Cadastro Único',
    'Documentação eleitoral e territorial',
    'Documentação administrativa',
  ]
  return xml.replace(reP(), (pXml) => {
    if (!/<w:drawing\b/.test(pXml)) return pXml
    const texto = textoDoParagrafoXml(pXml)
    const sd = sdLabels.find((l) => texto.includes(l))
    if (!sd) return pXml
    const novo = labels[idx]?.label
    idx++
    if (!novo || novo === sd) return pXml
    return substituirTrechoNoParagrafoXml(pXml, sd, novo)
  })
}

export function aplicarBloco07Escritorio(
  xml: string,
  escritorio: EscritorioFolhaRosto,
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

  let out = xml.replace(reP(), (pXml) => {
    let pOut = pXml
    let texto = textoDoParagrafoXml(pOut)
    for (const [fixo, novo] of substitutos) {
      if (!fixo || !texto.includes(fixo)) continue
      let mudouRun = false
      pOut = pOut.replace(/<w:r\b[\s\S]*?<\/w:r>/g, (runXml) => {
        const tMatch = runXml.match(/<w:t(\s[^>]*)?>([^<]*)<\/w:t>/)
        if (!tMatch) return runXml
        const t = unescapeXml(tMatch[2] || '')
        if (!t.includes(fixo)) return runXml
        mudouRun = true
        return substituirTextoNoRunXml(runXml, t.split(fixo).join(novo), {
          removerShadingAzul: false,
        })
      })
      texto = textoDoParagrafoXml(pOut)
    }
    return pOut
  })

  if (advs.length <= 1) {
    out = out.replace(reTbl(), (tbl) => {
      if (!textoPlanoDeXml(tbl).includes('Fernando Custódio')) {
        if (!textoPlanoDeXml(tbl).includes(linha1Nome)) return tbl
      }
      if (!/<w:tc/.test(tbl)) return tbl
      let trIdx = 0
      return tbl.replace(reTr(), (tr) => {
        trIdx++
        if (trIdx !== 1) return tr
        const cells = [...tr.matchAll(reTc())]
        if (cells.length < 2) return tr
        const cell0 = cells[0]![0]
        const open = tr.match(/^<w:tr\b[^>]*>/)?.[0] || '<w:tr>'
        const trPr = tr.match(/<w:trPr>[\s\S]*?<\/w:trPr>/)?.[0] || ''
        return `${open}${trPr}${cell0}</w:tr>`
      })
    })
  }
  return out
}
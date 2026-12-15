/**
 * Monta a peça Seguro-Defeso a partir da matriz V3.
 * Texto jurídico idêntico ao .docx — só substitui dados e escolhas A/B.
 * Marcadores [COLCHETES] e instruções da matriz NÃO entram na peça final.
 */

import {
  MARKER_SEGURO_DEFESO,
  PERCENTUAL_HONORARIOS_PADRAO_V3,
  PERIODO_DEFESO_FIM,
  PERIODO_DEFESO_INICIO,
  TITULO_ACAO_SEGURO_DEFESO,
} from '@/lib/seguro-defeso/constantes'
import { periodosAnterioresInformativos } from '@/lib/seguro-defeso/folha-rosto-valores'
import {
  extrairPeriodosEParcelasBeneficio,
  normalizarBeneficiosAnteriores,
} from '@/lib/seguro-defeso/normalizar-campos-chat'
import type {
  BlocoSeguroDefeso,
  ConteudoSeguroDefeso,
  DadosSeguroDefeso,
  DemonstrativoLinhaDefeso,
  QuadroLinhaDefeso,
} from '@/lib/seguro-defeso/tipos'
import { calcularValorCausaDefeso } from '@/lib/seguro-defeso/valor-causa'
import { parseDataLocal } from '@/lib/validar-form-peticao'

function t(s: string | undefined | null): string {
  return String(s || '').trim()
}

/** Lacuna visível na prévia/docx — nunca espaço em branco silencioso. */
export function marcadorPendente(label: string): string {
  return `[COMPLETAR: ${label}]`
}

/** Interpreta select houve_recurso do formulário. */
export function parseHouveRecursoForm(
  raw: string | undefined | null,
): boolean | null {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
  if (s === 'sim') return true
  if (s === 'nao') return false
  return null
}

function statusHouveRecurso(
  d: Pick<DadosSeguroDefeso, 'houveRecurso'>,
): 'sim' | 'nao' | 'pendente' {
  if (d.houveRecurso === true) return 'sim'
  if (d.houveRecurso === false) return 'nao'
  return 'pendente'
}

function temCicloAnterior(d: DadosSeguroDefeso): boolean {
  return Boolean(
    t(d.numeroParcelasCicloAnterior) &&
      t(d.valorUnitarioCicloAnterior) &&
      t(d.valorTotalCicloAnterior),
  )
}

function paragrafosEntrevista(raw: string): string {
  return t(raw)
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n\n')
}

/**
 * Remove vazamentos de marcadores/instruções da matriz.
 * Preserva [PENDENTE]/[COMPLETAR: …] (lacunas explícitas da peça).
 */
export function sanitizarTextoPeca(s: string): string {
  return s
    .replace(/\[(?!(?:PENDENTE|COMPLETAR):)[^\]]{1,200}\]/g, '')
    .replace(/COMPLEMENTO COMUM\s*—[^\n]*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** Labels dos campos azuis usados em montarConteudoSeguroDefeso (form keys). */
export const LABELS_CAMPOS_SEGURO_DEFESO: Record<string, string> = {
  nome: 'nome',
  nacionalidade: 'nacionalidade',
  estado_civil: 'estado civil',
  profissao: 'profissão',
  nascido_a: 'nascido/a',
  nascimento: 'nascimento',
  rg: 'RG',
  cpf: 'CPF',
  endereco_completo: 'endereço',
  subsecao_judiciaria: 'subseção judiciária',
  protocolo: 'nº do requerimento',
  der: 'DER',
  houve_recurso: 'houve recurso',
  data_indeferimento: 'data do indeferimento',
  numero_recurso: 'nº do recurso',
  data_recurso: 'data do recurso',
  data_decisao_recursal: 'data da decisão recursal',
  data_extrato_portal: 'data do extrato do Portal da Transparência',
  periodos_beneficios_anteriores: 'períodos de benefícios anteriores',
  anos_domicilio_eleitoral: 'ano do domicílio eleitoral (timeline)',
  anos_colonia: 'ano da matrícula na colônia',
  anos_cei: 'ano do CEI (timeline)',
  anos_rgp: 'ano do RGP (timeline)',
  colonia: 'colônia de pescadores',
  data_certificado_mpa: 'data do certificado MPA',
  data_cadunico: 'data do Cadastro Único',
  data_cei: 'data do CEI',
  data_rgp: 'data do RGP',
  numero_rgp: 'nº do RGP',
  municipio_comunidade: 'município/comunidade',
  municipio_uf_eleitoral: 'município/UF eleitoral',
  nome_comunidade: 'nome da comunidade',
  data_domicilio_eleitoral: 'data do domicílio eleitoral',
  justificativa_33: 'justificativa do domicílio eleitoral (3.3 B)',
  data_fim_vinculo: 'data de fim do vínculo',
  data_retorno: 'data de retorno à pesca',
  data_notificacao_orcamentaria: 'data da notificação orçamentária',
  entrevista_integral: 'entrevista integral',
  teses_individualizadas: 'teses individualizadas',
  sintese_respostas_favoraveis: 'síntese das respostas favoráveis',
}

/**
 * Campos do formulário que, vazios, geram [PENDENTE] / alerta "Confira estes pontos".
 * Condicionais conforme Anexo + variantes (não inventar).
 */
export function camposFormPendenciaSeguroDefeso(
  form: Record<string, string>,
): string[] {
  const keys: string[] = [
    'nome',
    'nacionalidade',
    'estado_civil',
    'profissao',
    'nascimento',
    'rg',
    'cpf',
    'endereco_completo',
    'subsecao_judiciaria',
    'protocolo',
    'der',
    'houve_recurso',
    'data_indeferimento',
    'data_extrato_portal',
    'periodos_beneficios_anteriores',
    'anos_domicilio_eleitoral',
    'anos_colonia',
    'anos_cei',
    'anos_rgp',
    'colonia',
    'data_certificado_mpa',
    'data_cadunico',
    'data_cei',
    'data_rgp',
    'numero_rgp',
    'municipio_comunidade',
    'data_domicilio_eleitoral',
    'entrevista_integral',
    'teses_individualizadas',
    'sintese_respostas_favoraveis',
  ]
  if (String(form.houve_recurso || '').toLowerCase() === 'sim') {
    keys.push('numero_recurso', 'data_recurso', 'data_decisao_recursal')
  }
  if (String(form.variante_33 || 'A').toUpperCase() === 'B') {
    keys.push('municipio_uf_eleitoral', 'nome_comunidade', 'justificativa_33')
  }
  if (String(form.variante_34 || 'A').toUpperCase() === 'B') {
    keys.push('data_fim_vinculo', 'data_retorno')
  }
  if (String(form.tem_notificacao_orcamentaria || '').toLowerCase() === 'sim') {
    keys.push('data_notificacao_orcamentaria')
  }
  // Opcionais (não entram como pendência): ciclo anterior, complemento territorial,
  // % honorários (padrão V3 30% no pedido p), figuras
  return keys
}

export function isSeguroDefesoStructured(text: string): boolean {
  return String(text || '').includes(MARKER_SEGURO_DEFESO)
}

export function serializarConteudoSeguroDefeso(c: ConteudoSeguroDefeso): string {
  return `${MARKER_SEGURO_DEFESO}\n${JSON.stringify(c)}`
}

export function parseConteudoSeguroDefeso(
  text: string,
): ConteudoSeguroDefeso | null {
  const raw = String(text || '')
  const idx = raw.indexOf(MARKER_SEGURO_DEFESO)
  if (idx < 0) return null
  const json = raw.slice(idx + MARKER_SEGURO_DEFESO.length).trim()
  try {
    const parsed = JSON.parse(json) as ConteudoSeguroDefeso
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.secoes)) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

function ordinalParcela(i: number): string {
  return `${i}ª parcela`
}

export function montarConteudoSeguroDefeso(
  d: DadosSeguroDefeso,
): ConteudoSeguroDefeso {
  const avisos: string[] = []
  const pendencias: string[] = []
  if (String(d.variante34 || '').toUpperCase() === 'OUTRA') {
    avisos.push('Tese laboral exige análise individual')
  }
  const campo = (valor: string | undefined | null, label: string): string => {
    const v = t(valor)
    if (v) return v
    if (!pendencias.includes(label)) pendencias.push(label)
    return marcadorPendente(label)
  }

  /** Data DD/MM/AAAA válida; inválida/vazia → [PENDENTE], nunca texto cru. */
  const campoData = (valor: string | undefined | null, label: string): string => {
    const v = t(valor)
    if (v && parseDataLocal(v)) return v
    if (!pendencias.includes(label)) pendencias.push(label)
    return marcadorPendente(label)
  }

  /** Ano com 4 dígitos; inválido/vazio → [PENDENTE]. */
  const campoAno = (valor: string | undefined | null, label: string): string => {
    const v = t(valor)
    if (/^\d{4}$/.test(v)) {
      const y = Number(v)
      if (y >= 1900 && y <= 2100) return v
    }
    if (!pendencias.includes(label)) pendencias.push(label)
    return marcadorPendente(label)
  }

  const vc = calcularValorCausaDefeso({
    valorJaRecebido: d.valorJaRecebido,
  })

  const enderecamento = `AO JUÍZO DO JUIZADO ESPECIAL FEDERAL DA SUBSEÇÃO JUDICIÁRIA DE ${campo(d.subsecaoJudiciariaUf, 'subseção judiciária')}`

  const nascidoA =
    t(d.nascidoA) === 'nascido' || t(d.nascidoA) === 'nascida'
      ? t(d.nascidoA)
      : campo(d.nascidoA, 'nascido/nascida')
  const qualificacao = `${campo(d.nome, 'nome')}, ${campo(d.nacionalidade, 'nacionalidade')}, ${campo(d.estadoCivil, 'estado civil')}, ${campo(d.profissao, 'profissão')}, ${nascidoA} em ${campoData(d.nascimento, 'nascimento')}, RG nº ${campo(d.rg, 'RG')}, CPF nº ${campo(d.cpf, 'CPF')}, residente em ${campo(d.enderecoCompleto, 'endereço')}, por seus advogados, conforme instrumento procuratório, vem propor a presente`

  const emFace =
    'em face da UNIÃO FEDERAL (Ministério do Trabalho e Emprego – MTE), inscrita no CNPJ sob o nº 23.612.685/0001-22, com sede na Esplanada dos Ministérios, Bloco F, Brasília/DF, CEP 70059-900, representada pela Advocacia-Geral da União, pelos fundamentos a seguir expostos.'

  /* —— 1.3 Interesse de agir —— */
  const statusRecurso = statusHouveRecurso(d)
  if (statusRecurso === 'pendente' && !pendencias.includes('houve recurso')) {
    pendencias.push('houve recurso')
  }
  let p13: string
  if (statusRecurso === 'sim') {
    p13 = `O requerimento nº ${campo(d.protocolo, 'nº do requerimento')} foi apresentado em ${campoData(d.der, 'DER')}, dentro do período de defeso, e o recurso nº ${campo(d.numeroRecurso, 'nº do recurso')} foi cadastrado em ${campoData(d.dataRecurso, 'data do recurso')}. O indeferimento originário de ${campoData(d.dataIndeferimento, 'data do indeferimento')} e o indeferimento recursal de ${campoData(d.dataDecisaoRecursal, 'data da decisão recursal')} configuram resistência administrativa e interesse processual.`
  } else if (statusRecurso === 'nao') {
    // Adaptação prevista na matriz: omitir cláusulas recursais do parágrafo existente.
    p13 = `O requerimento nº ${campo(d.protocolo, 'nº do requerimento')} foi apresentado em ${campoData(d.der, 'DER')}, dentro do período de defeso. O indeferimento de ${campoData(d.dataIndeferimento, 'data do indeferimento')} configura resistência administrativa e interesse processual.`
  } else {
    p13 = `O requerimento nº ${campo(d.protocolo, 'nº do requerimento')} foi apresentado em ${campoData(d.der, 'DER')}, dentro do período de defeso. ${marcadorPendente('houve recurso?')} O indeferimento de ${campoData(d.dataIndeferimento, 'data do indeferimento')} configura resistência administrativa e interesse processual.`
  }
  const p13stf =
    'Ressalte-se que o acesso à jurisdição independe do esgotamento da via administrativa (CF, art. 5º, XXXV), conforme orientação do STF no Tema 350 (RE 631.240/MG), aplicável por analogia ao caso. A negativa administrativa já caracteriza a pretensão resistida.'

  /* —— Fatos / ciclo anterior —— */
  const pFatos1 =
    'A parte autora exerce tradicionalmente a pesca artesanal em economia familiar na região amazônica. A controvérsia consiste no preenchimento dos requisitos do seguro-defeso, diante de negativas genéricas baseadas na entrevista, apesar da trajetória profissional documentada e das concessões anteriores.'

  const temPeriodosAnteriores = periodosAnterioresInformativos(
    d.periodosBeneficiosAnteriores,
  )
  let pHistorico = temPeriodosAnteriores
    ? `O histórico oficial de parcelas pagas de SDPA, extraído do Portal da Transparência em ${campoData(d.dataExtratoPortal, 'data do extrato do Portal da Transparência')} e juntado em anexo, registra concessões nos períodos ${t(d.periodosBeneficiosAnteriores)}, corroborando a continuidade da atividade pesqueira.`
    : `O histórico oficial de parcelas pagas de SDPA, extraído do Portal da Transparência em ${campoData(d.dataExtratoPortal, 'data do extrato do Portal da Transparência')} e juntado em anexo, não registra concessões anteriores, sendo o presente requerimento o primeiro pedido do benefício pela parte autora.`
  if (temPeriodosAnteriores && temCicloAnterior(d)) {
    // Ciclo anterior: opcional — só entra se completo (sem [PENDENTE]).
    pHistorico += ` No ciclo imediatamente anterior, a parte autora recebeu ${t(d.numeroParcelasCicloAnterior)} parcelas de ${t(d.valorUnitarioCicloAnterior)}, totalizando ${t(d.valorTotalCicloAnterior)}, conforme histórico oficial de pagamentos, reforçando a continuidade da atividade pesqueira reconhecida pela própria Administração Pública.`
  }

  // Adaptação prevista na matriz: omitir "no recurso" quando não houve recurso.
  const pImpedimento =
    statusRecurso === 'sim'
      ? 'Ao requerer o benefício de 2025/2026, a parte autora deparou-se com impedimento relacionado às respostas da entrevista administrativa. O Portal Emprega Brasil relaciona, no recurso, certificado de regularidade da licença, REAP, carteira da SEAP e comprovante de arrecadação DAE. A Administração manteve a negativa sem individualizar precisamente o quesito determinante nem explicitar a insuficiência desses elementos.'
      : statusRecurso === 'nao'
        ? 'Ao requerer o benefício de 2025/2026, a parte autora deparou-se com impedimento relacionado às respostas da entrevista administrativa. O Portal Emprega Brasil relaciona certificado de regularidade da licença, REAP, carteira da SEAP e comprovante de arrecadação DAE. A Administração manteve a negativa sem individualizar precisamente o quesito determinante nem explicitar a insuficiência desses elementos.'
        : `Ao requerer o benefício de 2025/2026, a parte autora deparou-se com impedimento relacionado às respostas da entrevista administrativa. ${marcadorPendente('houve recurso?')} O Portal Emprega Brasil relaciona certificado de regularidade da licença, REAP, carteira da SEAP e comprovante de arrecadação DAE. A Administração manteve a negativa sem individualizar precisamente o quesito determinante nem explicitar a insuficiência desses elementos.`

  const pResidencia =
    'Residente em comunidade rural às margens de rios e lagos da região amazônica, a parte autora tem na pesca artesanal sua principal fonte de sustento, exercendo-a em regime de economia familiar. Destina parte do pescado ao consumo familiar e comercializa o excedente para adquirir bens essenciais, como gás de cozinha, vestimentas e materiais de pesca. O núcleo familiar também mantém pequenas práticas de subsistência, a exemplo do cultivo de macaxeira e jerimum e da criação doméstica de pequenos animais, como galinhas, predominantemente para consumo próprio. Nas circunstâncias demonstradas, tais práticas não configuram fonte autônoma de renda incompatível com a atividade pesqueira artesanal.'

  /* —— 3.3 A/B —— */
  let p33: string
  if (d.variante33 === 'B') {
    p33 = `O domicílio eleitoral em ${campo(d.municipioUfEleitoral, 'município/UF eleitoral')} remonta a ${campoData(d.dataDomicilioEleitoral, 'data do domicílio eleitoral')}. Embora resida na comunidade rural ${campo(d.nomeComunidade, 'nome da comunidade')}, a parte autora mantém seu registro eleitoral na sede urbana do município, circunstância explicada pela ${campo(d.justificativaQuestionario33, 'justificativa do domicílio eleitoral (3.3 B)')}.
Tal circunstância é compatível com a realidade territorial das comunidades ribeirinhas amazônicas, nas quais a ausência atual ou pretérita de locais de votação nas próprias comunidades leva muitos moradores a manterem seus registros eleitorais nas sedes municipais. Essa particularidade, por si só, não descaracteriza a residência rural nem o exercício da atividade pesqueira artesanal na comunidade.`
  } else {
    p33 = `O domicílio eleitoral em ${campo(d.municipioComunidade, 'município/comunidade')} remonta a ${campoData(d.dataDomicilioEleitoral, 'data do domicílio eleitoral')}, corroborando o vínculo territorial da parte autora com a localidade em que reside e exerce tradicionalmente a atividade pesqueira.`
  }
  const complementoTerr = t(d.complementoTerritorial) // opcional
  const p33comp = `O Cadastro Único registra histórico familiar desde ${campoData(d.dataCadUnico, 'data do Cadastro Único')}.${complementoTerr ? ` ${complementoTerr}` : ''} A convergência dos registros territoriais, cadastrais e profissionais, associada ao histórico de concessões anteriores, evidencia vínculo territorial consolidado, corroborando a residência na região abrangida pelo defeso.`

  /* —— 3.4 A/B —— */
  let p34: string
  if (d.variante34 === 'B') {
    p34 = `O CNIS e a CTPS Digital registram vínculo laboral pretérito, encerrado em ${campoData(d.dataFimVinculo, 'data de fim do vínculo')}. A documentação profissional, cadastral e contributiva demonstra o retorno à pesca artesanal em ${campoData(d.dataRetorno, 'data de retorno à pesca')} e seu exercício habitual e exclusivo durante o período legalmente exigido. A existência de vínculo encerrado anteriormente a esse período não constitui, por si só, impedimento permanente ao seguro-defeso. À luz dos arts. 1º e 2º da Lei nº 10.779/2003, a situação contemporânea ao período de referência, comprovada pelos registros e pelo histórico pesqueiro, evidencia o preenchimento dos requisitos pertinentes.`
  } else {
    p34 =
      'A CTPS Digital não registra contratos de trabalho, e o CNIS informa a inexistência de relações previdenciárias. Esses registros oficiais, associados à documentação profissional e às informações prestadas pela parte autora, corroboram a pesca artesanal como sua atividade profissional habitual e fonte regular de sustento.'
  }
  const p34hist = temPeriodosAnteriores
    ? `O histórico de concessões do seguro-defeso entre ${t(d.periodosBeneficiosAnteriores)}, somado aos registros profissionais contemporâneos ao período pleiteado, reforça a continuidade da atividade pesqueira reiteradamente reconhecida pela própria Administração Pública.`
    : ''

  const p31 = `A matrícula na colônia de pescadores ${campo(d.colonia, 'colônia de pescadores')} remonta a ${campoAno(d.anosColonia, 'ano da matrícula na colônia')}. O cadastro de atividade econômica perante a Receita Federal registra início em ${campoData(d.dataCei, 'data do CEI')}, na condição de segurado especial. O RGP nº ${campo(d.numeroRgp, 'nº do RGP')} remonta a ${campoData(d.dataRgp, 'data do RGP')}. O certificado emitido pelo Ministério da Pesca e Aquicultura em ${campoData(d.dataCertificadoMpa, 'data do certificado MPA')} corrobora a regularidade da licença na data de emissão. A antiguidade desses registros evidencia que a documentação profissional não foi constituída exclusivamente para instruir o presente requerimento, mas decorre de trajetória pesqueira consolidada ao longo dos anos.`

  const p32 =
    'O Relatório de Exercício da Atividade Pesqueira (REAP) de 2025 integra o acervo documental e demonstra o exercício da pesca artesanal desembarcada, em regime de economia familiar, com comercialização por intermediários. Quanto à documentação fiscal e contributiva, foram apresentados comprovantes de arrecadação (DAEs). O próprio Portal Emprega Brasil registra resposta afirmativa à realização de contribuições previdenciárias. O questionário destinado à Justiça Federal descreve os instrumentos, locais e períodos de pesca, reforçando a demonstração do efetivo exercício da atividade pesqueira pela parte autora.'

  /* —— Figuras —— */
  const legendaFig =
    'Fonte: Portal Emprega Brasil'
  const fig1Src = t(d.figura01Src) || null
  const fig2Src = t(d.figura02Src) || null
  if (!fig1Src) {
    avisos.push(
      'Figura 01 (print do indeferimento) não anexada — a peça sairá sem a imagem. Anexe o print da decisão do cliente.',
    )
  }
  if (!fig2Src && statusRecurso === 'sim') {
    avisos.push(
      'Figura 02 (print da decisão recursal) não anexada — a peça sairá sem a imagem. Anexe o print da decisão recursal do cliente.',
    )
  }

  const figuras = [
    {
      titulo: 'FIGURA 01 – INDEFERIMENTO ADMINISTRATIVO',
      src: fig1Src,
      legenda: legendaFig,
      avisoSemAnexo: !fig1Src
        ? 'Print da decisão de indeferimento não juntado nesta geração.'
        : undefined,
    },
    ...(statusRecurso === 'sim'
      ? [
          {
            titulo: 'FIGURA 02 – DECISÃO RECURSAL',
            src: fig2Src,
            legenda: legendaFig,
            avisoSemAnexo: !fig2Src
              ? 'Print da decisão recursal não juntado nesta geração.'
              : undefined,
          },
        ]
      : []),
  ]

  /* —— Timelines —— */
  const timeline01 = {
    titulo: 'LINHA DO TEMPO 01 – HISTÓRICO PROFISSIONAL',
    eventos: [
      { data: campoAno(d.anosDomicilioEleitoral, 'ano do domicílio eleitoral (timeline)'), titulo: 'Domicílio eleitoral' },
      { data: campoAno(d.anosColonia, 'ano da matrícula na colônia'), titulo: 'colônia de pescadores' },
      { data: campoAno(d.anosCei, 'ano do CEI (timeline)'), titulo: 'Cadastro CEI' },
      { data: campoAno(d.anosRgp, 'ano do RGP (timeline)'), titulo: 'Registro RGP' },
      ...(temPeriodosAnteriores
        ? [
            {
              data: t(d.periodosBeneficiosAnteriores),
              titulo: 'Benefícios anteriores',
            },
          ]
        : []),
      { data: '2026', titulo: 'Demanda atual' },
    ],
  }

  const eventosT2 = [
    { data: '15/11/25', titulo: 'Início do defeso' },
    { data: campoData(d.der, 'DER'), titulo: 'DER' },
  ]
  if (statusRecurso === 'sim') {
    eventosT2.push({ data: campoData(d.dataRecurso, 'data do recurso'), titulo: 'Recurso' })
  }
  eventosT2.push({ data: '15/03/26', titulo: 'Fim do defeso' })
  eventosT2.push({ data: campoData(d.dataIndeferimento, 'data do indeferimento'), titulo: 'Indeferimento' })
  if (statusRecurso === 'sim') {
    eventosT2.push({
      data: campoData(d.dataDecisaoRecursal, 'data da decisão recursal'),
      titulo: 'Decisão recursal',
    })
  }
  const timeline02 = {
    titulo: 'LINHA DO TEMPO 02 – TRAMITAÇÃO ADMINISTRATIVA',
    eventos: eventosT2,
  }

  const quadro01Rows: QuadroLinhaDefeso[] = [
    { campo: 'Condição artesanal e antiguidade', valor: 'CEI, RGP e matrícula na colônia de pescadores' },
    { campo: 'Regularidade profissional', valor: 'Certificado MPA na data de emissão' },
    { campo: 'Exercício da pesca', valor: 'REAP 2025 e questionário informativo' },
    { campo: 'Recolhimentos exigíveis', valor: 'Comprovantes de arrecadação (DAEs)' },
    { campo: 'Histórico laboral e ausência de vínculo impeditivo', valor: 'CNIS e CTPS Digital' },
    { campo: 'Vínculo territorial', valor: 'Documentação eleitoral, CadÚnico, declaração e registros escolares' },
    ...(temPeriodosAnteriores
      ? [
          {
            campo: 'Continuidade profissional',
            valor: `Histórico de concessões ${t(d.periodosBeneficiosAnteriores)}`,
          },
        ]
      : []),
    { campo: 'Requisitos cadastrais', valor: 'CadÚnico e documentação biométrica' },
  ]

  const quadro02Rows: QuadroLinhaDefeso[] = [
    { campo: 'Respostas incompatíveis', valor: '43.122' },
    { campo: 'Não comparecimento', valor: '51.163' },
    { campo: 'Total', valor: '94.285' },
  ]

  // Alinhado ao .docx: parcelas com devido = SM; recebido/saldo no TOTAL refletem abatimento.
  const demoRowsFinais: DemonstrativoLinhaDefeso[] = Array.from(
    { length: vc.parcelas },
    (_, i) => ({
      parcela: ordinalParcela(i + 1),
      valorDevido: vc.valorParcelaFmt,
      valorRecebido: 'R$ 0,00',
      saldoDevedor: vc.valorParcelaFmt,
    }),
  )
  demoRowsFinais.push({
    parcela: 'TOTAL',
    valorDevido: vc.totalDevidoFmt,
    valorRecebido: vc.totalRecebidoFmt,
    saldoDevedor: vc.saldoFmt,
  })

  /* —— Capítulos —— */
  type Secao = ConteudoSeguroDefeso['secoes'][number]
  const secoes: Secao[] = []

  const push = (id: string, titulo: string, blocos: BlocoSeguroDefeso[]) => {
    secoes.push({ id, titulo, blocos })
  }

  push('I', 'I – DAS QUESTÕES PROCESSUAIS', [
    { tipo: 'subtitulo', texto: '1.1. Competência e legitimidade passiva' },
    {
      tipo: 'paragrafo',
      texto:
        'O seguro-defeso 2025/2026 (15/11/2025 a 15/03/2026, Portaria IBAMA nº 48, de 05/11/2007) foi processado pelo MTE. A MP nº 1.323/2025, convertida na Lei nº 15.399/2026, disciplinou a transição da gestão (arts. 2º e 3º: defesos até 31/10/2025 e a partir de 01/11/2025). A União é parte legítima e o JEF competente (CF, art. 109, I; Lei nº 10.259/2001, art. 3º).',
    },
    { tipo: 'subtitulo', texto: '1.2. Gratuidade da justiça' },
    {
      tipo: 'paragrafo',
      texto:
        'A parte autora exerce a pesca artesanal, da qual depende a subsistência familiar. Requer a gratuidade da justiça, nos termos dos arts. 98 e 99, § 3º, do CPC.',
    },
    { tipo: 'subtitulo', texto: '1.3. Interesse de agir' },
    { tipo: 'paragrafo', texto: p13 },
    { tipo: 'paragrafo', texto: p13stf },
  ])

  push('II', 'II – DOS FATOS', [
    { tipo: 'paragrafo', texto: pFatos1 },
    { tipo: 'paragrafo', texto: pHistorico },
    { tipo: 'paragrafo', texto: pImpedimento },
    { tipo: 'paragrafo', texto: pResidencia },
    { tipo: 'timeline', qual: '01' },
    { tipo: 'timeline', qual: '02' },
  ])

  push('III', 'III – DO CONJUNTO PROBATÓRIO', [
    { tipo: 'subtitulo', texto: '3.1. Antiguidade dos registros profissionais' },
    { tipo: 'paragrafo', texto: p31 },
    { tipo: 'subtitulo', texto: '3.2. Efetivo exercício da pesca' },
    { tipo: 'paragrafo', texto: p32 },
    { tipo: 'subtitulo', texto: '3.3. Vínculo territorial' },
    { tipo: 'paragrafo', texto: p33 },
    { tipo: 'paragrafo', texto: p33comp },
    { tipo: 'subtitulo', texto: '3.4. Histórico laboral e exercício atual da pesca' },
    { tipo: 'paragrafo', texto: p34 },
    ...(p34hist ? [{ tipo: 'paragrafo' as const, texto: p34hist }] : []),
    { tipo: 'quadro', qual: '01' },
  ])

  push('IV', 'IV – DO DIREITO MATERIAL AO SEGURO-DEFESO', [
    { tipo: 'subtitulo', texto: '4.1. Finalidade social e ambiental' },
    {
      tipo: 'paragrafo',
      texto:
        'A Lei nº 10.779/2003 protege a subsistência do pescador durante a interrupção obrigatória da pesca e a preservação ambiental (CF, arts. 6º, 7º, II, e 225).',
    },
    { tipo: 'subtitulo', texto: '4.2. Regime jurídico e requisitos' },
    {
      tipo: 'paragrafo',
      texto:
        'A Lei nº 10.779/2003 (art. 1º, §§ 3º, 4º, 10 e 11; art. 2º, §§ 1º, 2º, II, e 3º), a Resolução CODEFAT/MTE nº 1.027/2025 e as alterações das Leis nº 15.265/2025 e nº 15.399/2026 devem ser aplicadas conforme a vigência e a transição pertinentes. Examinam-se a condição artesanal, habitualidade, antiguidade e regularidade do RGP, ausência de renda ou benefício impeditivo, recolhimentos exigíveis, domicílio e demais requisitos cadastrais e procedimentais. O art. 9º da Lei nº 15.399/2026 prevê o REAP de 2025 para concessão em 2026.',
    },
    { tipo: 'subtitulo', texto: '4.3. Pesca como fonte de sustento' },
    {
      tipo: 'paragrafo',
      texto:
        'Nas comunidades rurais amazônicas, a captura e a comercialização do próprio pescado integram a mesma atividade profissional, assegurando alimentação e recursos para aquisição de gás, vestimentas e materiais de pesca. O cultivo doméstico de alimentos e a criação de pequenos animais destinados à manutenção familiar integram esse modo de vida, sem constituir, nas circunstâncias comprovadas, fonte autônoma de renda impeditiva. A documentação profissional e a realidade socioeconômica demonstram a dependência da pesca artesanal, justificando a proteção alimentar prevista na Lei nº 10.779/2003 durante sua interrupção obrigatória.',
    },
  ])

  const blocosV: BlocoSeguroDefeso[] = [
    { tipo: 'subtitulo', texto: '5.1. Ausência de motivação individualizada' },
    {
      tipo: 'paragrafo',
      texto:
        'A decisão refere-se genericamente a uma ou mais respostas incompatíveis com a legislação, mencionando atividade ininterrupta, ausência de outra renda e captura direta, sem individualizar o quesito impeditivo. Veja-se:',
    },
    { tipo: 'figura', index: 0 },
  ]
  if (statusRecurso === 'sim') {
    blocosV.push({
      tipo: 'paragrafo',
      texto:
        'A decisão recursal remete à entrevista confirmada digitalmente, novamente sem individualizar a resposta impeditiva:',
    })
    blocosV.push({ tipo: 'figura', index: 1 })
  } else if (statusRecurso === 'pendente') {
    blocosV.push({
      tipo: 'paragrafo',
      texto: marcadorPendente('houve recurso?'),
    })
  }
  blocosV.push({
    tipo: 'paragrafo',
    texto:
      'O art. 50, I e V, §§ 1º e 2º, da Lei nº 9.784/1999 exige motivação explícita, clara e congruente. A reprodução mecânica de fundamentos é admissível se não prejudicar direitos ou garantias. O vício não é a padronização em si, mas a falta de identificação do quesito, do requisito descumprido e das razões de insuficiência das provas apresentadas, comprometendo a defesa efetiva (CF, art. 5º, LV).',
  })
  blocosV.push({ tipo: 'subtitulo', texto: '5.2. Teoria dos motivos determinantes' })
  blocosV.push({
    tipo: 'paragrafo',
    texto:
      'Nos termos da teoria dos motivos determinantes, reconhecida pela jurisprudência do STJ, a Administração Pública vincula-se aos fundamentos fáticos e jurídicos apresentados para justificar seus atos, cuja validade pressupõe a existência, a veracidade e a adequação dos motivos invocados (STJ, AgRg no RMS 32.437/MG, Rel. Ministro Herman Benjamin, Segunda Turma, julgamento em 22/02/2011, DJe 16/03/2011). No caso concreto, a Administração fundamentou o indeferimento em respostas supostamente incompatíveis com a legislação, sem individualizar o requisito descumprido. Em sentido contrário, o conjunto probatório revela trajetória profissional consolidada, respaldada por registros oficiais e sucessivas concessões, impondo-se o controle judicial dos motivos apresentados e o reconhecimento do direito material demonstrado nos autos.',
  })
  blocosV.push({
    tipo: 'paragrafo',
    texto:
      'Fonte oficial: STJ – AgRg no RMS 32.437/MG. Consulta: https://scon.stj.jus.br/SCON/GetInteiroTeorDoAcordao?dt_publicacao=16%2F03%2F2011&num_registro=201001181913',
  })
  push('V', 'V – DA ILEGALIDADE DO INDEFERIMENTO', blocosV)

  const blocosVi: BlocoSeguroDefeso[] = [
    { tipo: 'subtitulo', texto: '6.1. Natureza instrumental e limites probatórios' },
    {
      tipo: 'paragrafo',
      texto:
        'A entrevista administrativa constitui instrumento complementar de verificação dos requisitos legais, conforme a Portaria MTE nº 1.991, de 24/11/2025, sem prevalência automática sobre os demais elementos probatórios. A parte autora compareceu à entrevista, mas teve o benefício indeferido por respostas consideradas incompatíveis com a legislação, sem identificação precisa do quesito ou requisito descumprido. Impõe-se a apreciação conjunta das respostas, documentos e histórico profissional, consideradas as particularidades de compreensão efetivamente demonstradas no caso concreto. O direito material decorre do preenchimento dos requisitos legais, e não simplesmente de resultado favorável em questionário.',
    },
    { tipo: 'subtitulo', texto: '6.2. Interpretação integral dos quesitos' },
    { tipo: 'paragrafo', texto: 'Veja abaixo a entrevista realizada:' },
    {
      tipo: 'entrevista',
      texto:
        paragrafosEntrevista(d.entrevistaIntegral) ||
        campo('', 'entrevista integral'),
    },
    {
      tipo: 'paragrafo',
      texto: campo(d.tesesIndividualizadas, 'teses individualizadas'),
    },
    {
      tipo: 'paragrafo',
      texto: campo(d.sinteseRespostasFavoraveis, 'síntese das respostas favoráveis'),
    },
    {
      tipo: 'paragrafo',
      texto:
        'Embora determinadas respostas, examinadas isoladamente, possam suscitar interpretações distintas, sua análise conjunta, contextualizada pelas circunstâncias individuais efetivamente demonstradas e confrontada com a documentação profissional, cadastral e contributiva, revela substancial coerência com a realidade da atividade pesqueira exercida. A convergência desses elementos, associada ao histórico de concessões anteriores, evidencia o preenchimento dos requisitos legais e oferece suporte probatório ao reconhecimento judicial do direito pleiteado.',
    },
  ]
  // Numeração contínua: com compreensão = 6.3/6.4/6.5; sem = 6.3 confirmação / 6.4 contexto
  let nSubVi = 3
  if (d.perfilCompreensao) {
    blocosVi.push({
      tipo: 'subtitulo',
      texto: `6.${nSubVi}. Possibilidade de equívoco de compreensão`,
    })
    blocosVi.push({
      tipo: 'paragrafo',
      texto:
        'As limitações de leitura e interpretação da parte autora permitem compreender a possibilidade de equívoco na interpretação das alternativas apresentadas durante a entrevista, especialmente quanto à distinção entre a captura e a comercialização do próprio pescado ou entre práticas familiares de subsistência e atividade profissional remunerada. Nesse contexto, eventuais imprecisões nas respostas devem ser valoradas à luz da realidade profissional demonstrada pelos documentos, dos registros oficiais e das sucessivas concessões anteriores. A consistência do conjunto probatório permite ao Juízo apreciar o efetivo preenchimento dos requisitos legais, independentemente da repetição da entrevista administrativa, quando suficientes os elementos dos autos.',
    })
    nSubVi += 1
  }
  blocosVi.push({
    tipo: 'subtitulo',
    texto: `6.${nSubVi}. Confirmação eletrônica`,
  })
  blocosVi.push({
    tipo: 'paragrafo',
    texto:
      'A confirmação eletrônica ratifica formalmente as respostas, mas não comprova, por si só, compreensão integral nem sana eventual equívoco.',
  })
  if (d.perfilCompreensao) {
    blocosVi.push({
      tipo: 'paragrafo',
      texto:
        'Eventual uso de celular não demonstra necessariamente compreensão textual.',
    })
  }
  nSubVi += 1
  blocosVi.push({
    tipo: 'subtitulo',
    texto: `6.${nSubVi}. Contexto administrativo das entrevistas e necessidade de aperfeiçoamento do procedimento`,
  })
  blocosVi.push({
    tipo: 'paragrafo',
    texto:
      'O MTE divulgou em 11/11/2026 os dados abaixo, que não equivalem a uma contagem de indeferimentos indevidos:',
  })
  blocosVi.push({ tipo: 'quadro', qual: '02' })
  blocosVi.push({
    tipo: 'paragrafo',
    texto:
      'Em reunião em Manaus/AM, em 21/10/2026, o MPA anunciou a suspensão das entrevistas no ciclo então em curso para aperfeiçoamento do procedimento, conforme publicação de 22/10/2026:',
  })
  blocosVi.push({
    tipo: 'citacao',
    texto:
      '“Outra mudança apresentada foi a suspensão das entrevistas no ciclo atual do benefício, após a identificação da necessidade de aperfeiçoar o procedimento.”',
  })
  blocosVi.push({
    tipo: 'paragrafo',
    texto:
      'Embora o anúncio se refira ao ciclo então em curso, com retomada prevista para 2027, a expressividade desses números, associada ao reconhecimento institucional da necessidade de aperfeiçoamento do procedimento, recomenda especial cautela na atribuição de força probatória absoluta às respostas coletadas, sem que isso implique a invalidação generalizada das entrevistas anteriores ou a aplicação retroativa de sua suspensão.',
  })
  blocosVi.push({
    tipo: 'paragrafo',
    texto:
      'Fonte oficial: Ministério da Pesca e Aquicultura – “No Amazonas, MPA anuncia mudanças no Seguro-Defeso e reforça apoio à pesca artesanal”, publicado em 22/10/2026. Consultar publicação oficial no Gov.br | Acesso em: 04/12/2026.',
  })
  push('VI', 'VI – DA ENTREVISTA ADMINISTRATIVA', blocosVi)

  // Cap. VII: adaptação por omissão de "recorreu" (mesmo padrão do §1.3) quando sem recurso.
  const textoViiProvas =
    statusRecurso === 'sim'
      ? 'Os arts. 2º, 29, 36, 37 e 38 da Lei nº 9.784/1999 exigem instrução adequada, verdade material, razoabilidade, motivação e eficiência. A parte autora compareceu, requereu, recorreu e apresentou documentos. O Decreto nº 6.040/2007, os arts. 215 e 216 da CF e o art. 5º da Lei nº 15.399/2026 orientam a consideração dos modos de vida tradicionais e das dificuldades de escolaridade, comunicação e acesso digital, sem dispensar requisitos. O art. 5º-A da Lei nº 10.779/2003, incluído pela Lei nº 15.399/2026, prevê meios de acesso para pescadores com restrições de transporte, internet e tecnologia. Essa disciplina deve ser considerada nos atos decisórios posteriores à sua vigência, sem presumir retroatividade à entrevista.'
      : statusRecurso === 'nao'
        ? 'Os arts. 2º, 29, 36, 37 e 38 da Lei nº 9.784/1999 exigem instrução adequada, verdade material, razoabilidade, motivação e eficiência. A parte autora compareceu, requereu e apresentou documentos. O Decreto nº 6.040/2007, os arts. 215 e 216 da CF e o art. 5º da Lei nº 15.399/2026 orientam a consideração dos modos de vida tradicionais e das dificuldades de escolaridade, comunicação e acesso digital, sem dispensar requisitos. O art. 5º-A da Lei nº 10.779/2003, incluído pela Lei nº 15.399/2026, prevê meios de acesso para pescadores com restrições de transporte, internet e tecnologia. Essa disciplina deve ser considerada nos atos decisórios posteriores à sua vigência, sem presumir retroatividade à entrevista.'
        : `${marcadorPendente('houve recurso?')} Os arts. 2º, 29, 36, 37 e 38 da Lei nº 9.784/1999 exigem instrução adequada, verdade material, razoabilidade, motivação e eficiência. A parte autora compareceu, requereu e apresentou documentos. O Decreto nº 6.040/2007, os arts. 215 e 216 da CF e o art. 5º da Lei nº 15.399/2026 orientam a consideração dos modos de vida tradicionais e das dificuldades de escolaridade, comunicação e acesso digital, sem dispensar requisitos. O art. 5º-A da Lei nº 10.779/2003, incluído pela Lei nº 15.399/2026, prevê meios de acesso para pescadores com restrições de transporte, internet e tecnologia. Essa disciplina deve ser considerada nos atos decisórios posteriores à sua vigência, sem presumir retroatividade à entrevista.`

  push('VII', 'VII – DA VERDADE MATERIAL, ACESSIBILIDADE E APRECIAÇÃO DAS PROVAS', [
    {
      tipo: 'paragrafo',
      texto: textoViiProvas,
    },
    {
      tipo: 'paragrafo',
      texto:
        'A observância da igualdade material exige que os procedimentos administrativos considerem as particularidades socioculturais e as limitações de compreensão dos pescadores artesanais, especialmente daqueles inseridos em comunidades tradicionais amazônicas, sem prejuízo da comprovação dos requisitos legais.',
    },
    {
      tipo: 'paragrafo',
      texto:
        'Nos termos dos arts. 369 e 371 do CPC, o Juízo pode apreciar conjuntamente documentos profissionais, fiscais, territoriais, cadastrais, previdenciários e prova testemunhal, sem vinculação absoluta à conclusão administrativa.',
    },
  ])

  // Cap. VIII: adaptação por omissão de "e do recurso" quando sem recurso.
  const textoViiiExibicao =
    statusRecurso === 'sim'
      ? 'O art. 11 da Lei nº 10.259/2001 e os arts. 396 a 400 do CPC fundamentam a apresentação da íntegra do requerimento e do recurso apresentado pela parte autora, incluindo registros da entrevista, data, forma de coleta e identificação dos responsáveis, quando disponíveis, identificação dos quesitos impeditivos, consultas cadastrais, registros da confirmação eletrônica, pareceres, relatórios e fundamentos das decisões.'
      : statusRecurso === 'nao'
        ? 'O art. 11 da Lei nº 10.259/2001 e os arts. 396 a 400 do CPC fundamentam a apresentação da íntegra do requerimento apresentado pela parte autora, incluindo registros da entrevista, data, forma de coleta e identificação dos responsáveis, quando disponíveis, identificação dos quesitos impeditivos, consultas cadastrais, registros da confirmação eletrônica, pareceres, relatórios e fundamentos das decisões.'
        : `${marcadorPendente('houve recurso?')} O art. 11 da Lei nº 10.259/2001 e os arts. 396 a 400 do CPC fundamentam a apresentação da íntegra do requerimento apresentado pela parte autora, incluindo registros da entrevista, data, forma de coleta e identificação dos responsáveis, quando disponíveis, identificação dos quesitos impeditivos, consultas cadastrais, registros da confirmação eletrônica, pareceres, relatórios e fundamentos das decisões.`

  push('VIII', 'VIII – DA EXIBIÇÃO DO PROCEDIMENTO ADMINISTRATIVO', [
    {
      tipo: 'paragrafo',
      texto: textoViiiExibicao,
    },
    {
      tipo: 'paragrafo',
      texto:
        'Requer-se, especialmente, a gravação audiovisual ou sonora integral da entrevista, caso existente. A finalidade é esclarecer como as informações foram coletadas, registradas, confirmadas e utilizadas.',
    },
    {
      tipo: 'paragrafo',
      texto:
        'Requer-se também esclarecimento sobre a forma de processamento da decisão: análise por agente público, processamento automatizado ou combinação de ambos, com indicação dos critérios efetivamente aplicados ao requerimento e apresentação dos registros pertinentes existentes, observadas as limitações legais de acesso. Não se presume que tenha havido decisão automatizada. Caso se confirme decisão tomada unicamente com base em tratamento automatizado de dados pessoais, requer-se a apreciação da pertinência do art. 20 da Lei nº 13.709/2018, inclusive quanto à revisão e às informações sobre critérios e procedimentos, nos limites legais.',
    },
  ])

  push('IX', 'IX – DO ÔNUS DA PROVA E DE SUA DISTRIBUIÇÃO DINÂMICA', [
    {
      tipo: 'paragrafo',
      texto:
        'Demonstrados pela parte autora os fatos constitutivos de seu direito (art. 373, I, do CPC), compete à União comprovar eventual fato impeditivo, modificativo ou extintivo (art. 373, II), inclusive alteração das circunstâncias anteriormente reconhecidas, quando alegada. Quanto aos registros internos, validações, motivos específicos e eventuais gravações sob controle da Administração, requer-se a aplicação do art. 373, § 1º, mediante decisão fundamentada e contraditório, atribuindo à União a apresentação dos elementos sob seu domínio.',
    },
  ])

  const roman = ['X', 'XI', 'XII', 'XIII'] as const
  let ri = 0
  const nextRoman = () => roman[ri++] || 'XIII'

  if (d.temNotificacaoOrcamentaria) {
    const nX = nextRoman()
    push(
      nX,
      `${nX} – DA NOTIFICAÇÃO SOBRE LIMITAÇÃO DE RECURSOS`,
      [
        {
          tipo: 'paragrafo',
          texto: `Consta do procedimento administrativo notificação datada de ${campoData(d.dataNotificacaoOrcamentaria, 'data da notificação orçamentária')} acerca da limitação de recursos destinados ao pagamento do seguro-defeso, com referência às Medidas Provisórias nº 1.303/2025 e nº 1.323/2025. A MP nº 1.303/2025 teve sua vigência encerrada em 08/10/2025, conforme Ato do Presidente da Mesa do Congresso Nacional nº 67, de 14/10/2025, publicado no DOU de 15/10/2025, anteriormente ao início do defeso objeto desta demanda. A MP nº 1.323/2025 foi convertida na Lei nº 15.399/2026, que estabeleceu limites de despesa no art. 5º da Lei nº 10.779/2003, fixando para 2026 o teto de R$ 7.909.535.000,00. Embora exista disciplina orçamentária, a comunicação genérica não demonstra esgotamento efetivo da dotação nem sua incidência concreta sobre o requerimento da parte autora.`,
        },
        {
          tipo: 'paragrafo',
          texto:
            'Demonstrado o preenchimento dos requisitos legais, compete à União comprovar eventual circunstância jurídica ou orçamentária efetivamente impeditiva do pagamento, nos termos do art. 373, II, do CPC, indicando a norma pertinente, os critérios de alocação e a situação orçamentária correspondente. Impõe-se o reconhecimento judicial do direito material demonstrado pela parte autora, com a consequente condenação ao pagamento das parcelas legalmente devidas.',
        },
        {
          tipo: 'paragrafo',
          texto:
            'Fontes oficiais: Senado Federal – Ato Declaratório nº 67/2025: https://legis.senado.leg.br/norma/41564758 | Lei nº 15.399/2026: https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/lei/l15399.htm',
        },
      ],
    )
  }

  const nPret = nextRoman()
  // No modelo original: XI.1 / XI.2 — mantém subnumeração textual 11.x quando é XI; senão adapta ao romano.
  const subPret = nPret === 'XI' ? '11' : nPret === 'X' ? '10' : '11'
  push(nPret, `${nPret} – DA PRETENSÃO PRINCIPAL E SUBSIDIÁRIA`, [
    { tipo: 'subtitulo', texto: `${subPret}.1. Concessão judicial e eficiência` },
    {
      tipo: 'paragrafo',
      texto:
        'A análise conjunta das respostas apresentadas na entrevista administrativa, dos registros profissionais, dos documentos fiscais e cadastrais e do histórico de concessões anteriores do seguro-defeso evidencia o preenchimento dos requisitos legais para a concessão do benefício pleiteado, não tendo sido individualizada pela Administração outra pendência impeditiva. As concessões anteriores, associadas às provas atuais, reforçam a continuidade profissional. Conforme o capítulo IX, incumbe à União demonstrar fatos impeditivos, modificativos ou extintivos. Requer-se a concessão judicial do benefício, independentemente de nova entrevista, quando suficiente a instrução.',
    },
    {
      tipo: 'paragrafo',
      texto:
        'Não se mostra juridicamente razoável desconsiderar uma trajetória profissional reiteradamente reconhecida pela própria Administração Pública com fundamento exclusivo em respostas supostamente incompatíveis, desacompanhadas da identificação precisa do requisito legal considerado descumprido.',
    },
    {
      tipo: 'paragrafo',
      texto:
        'Não se pretende a dispensa dos requisitos legais, mas o reconhecimento judicial de seu efetivo preenchimento quando demonstrado nos autos. A repetição desnecessária da entrevista prolonga a privação de verba alimentar e mobiliza recursos públicos, especialmente diante das dificuldades de deslocamento amazônicas. A solução definitiva prestigia a eficiência e a economicidade (CF, arts. 37 e 70), as consequências práticas e alternativas (LINDB, art. 20) e a efetividade e duração razoável do processo (CPC, art. 4º; CF, art. 5º, LXXVIII).',
    },
    { tipo: 'subtitulo', texto: `${subPret}.2. Subsidiariamente, reprocessamento administrativo` },
    {
      tipo: 'paragrafo',
      texto:
        'Somente se inviável a solução definitiva do mérito, requer-se a anulação das decisões e reabertura do requerimento originário perante o MTE, com nova entrevista acessível, oportunidade de esclarecer inconsistências, exame integral das provas e decisão individualizada e fundamentada (Lei nº 9.784/1999, art. 50).',
    },
    {
      tipo: 'paragrafo',
      texto:
        'Requer-se que a decisão judicial sirva como determinação suficiente para a reabertura e o regular processamento do requerimento administrativo originário, independentemente da apresentação de novo requerimento pela parte autora, no prazo de 30 (trinta) dias, ou outro fixado pelo Juízo, assegurado acompanhamento por pessoa de confiança da parte autora, preservando-se a data de entrada do requerimento e os respectivos efeitos financeiros, caso reconhecido o direito ao benefício.',
    },
  ])

  const nPed = nextRoman()
  // Pedido p) sempre sai (V3); campo opcional sobrescreve o padrão de 30%.
  const pctRaw = d.percentualHonorariosContratuais
  const pct =
    pctRaw != null && Number.isFinite(pctRaw) && pctRaw > 0
      ? pctRaw
      : PERCENTUAL_HONORARIOS_PADRAO_V3
  const pedidos: string[] = [
    'a) recebimento e processamento da ação;',
    'b) concessão da gratuidade da justiça;',
    'c) citação da União Federal;',
    'd) nos termos do § 5º do art. 272 do CPC, que as comunicações dos atos processuais sejam feitas com expressa indicação dos nomes de todos os advogados inscritos na OAB e constantes da inicial, sob pena de nulidade;',
    'e) apresentação integral do procedimento administrativo, conforme art. 11 da Lei nº 10.259/2001 e arts. 396 a 400 do CPC;',
    'f) identificação expressa dos quesitos e requisitos que motivaram o indeferimento, esclarecimento sobre a forma de processamento da decisão e apresentação dos registros pertinentes existentes, nos termos do capítulo VIII;',
    'g) apresentação da gravação audiovisual ou sonora integral da entrevista, caso existente, ou informação expressa de sua inexistência;',
    'h) observância do art. 373, II, do CPC quanto aos fatos impeditivos, modificativos ou extintivos alegados pela União, e distribuição dinâmica do ônus quanto aos elementos sob controle da Administração, nos termos do § 1º;',
    'i) produção de prova documental complementar, testemunhal e depoimento pessoal, caso necessário;',
    'j) reconhecimento da insuficiência da motivação administrativa e apreciação integral das provas;',
    'k) procedência da ação, com concessão judicial do seguro-defeso 2025/2026, independentemente de nova entrevista quando demonstrados os requisitos legais;',
    'l) condenação da União ao pagamento das parcelas legalmente devidas via RPV, acrescidas de atualização monetária e juros conforme o regime aplicável à Fazenda Pública;',
    'm) subsidiariamente, anulação das decisões e reabertura do requerimento original, com nova entrevista acessível, análise individualizada e motivada, preservada a DER e os efeitos financeiros, servindo a sentença como determinação de reprocessamento no prazo de 30 (trinta) dias, ou outro fixado pelo Juízo, assegurado acompanhamento por pessoa de confiança;',
    'n) honorários advocatícios nas hipóteses legalmente cabíveis.',
    'o) adesão expressa ao Juízo 100% Digital e adoção da instrução concentrada, quando aplicável;',
    `p) destaque dos honorários contratuais de ${pct}%, nos termos do art. 22, § 4º, da Lei nº 8.906/1994, conforme contrato válido a ser juntado.`,
  ]

  push(nPed, `${nPed} – DOS PEDIDOS`, [
    { tipo: 'paragrafo', texto: 'Diante do exposto, requer:' },
    ...pedidos.map((p) => ({ tipo: 'paragrafo' as const, texto: p })),
  ])

  const nValor = nextRoman()
  const valorCausaParagrafo = `O proveito econômico nominal pretendido corresponde a ${vc.saldoFmt} (${vc.saldoExtenso}), conforme demonstrativo abaixo. O valor da causa deverá refletir os acréscimos legais cabíveis até o ajuizamento, nos termos do art. 292, I, do CPC.`

  push(nValor, `${nValor} – DO VALOR DA CAUSA`, [
    { tipo: 'paragrafo', texto: valorCausaParagrafo },
    { tipo: 'demonstrativo' },
  ])

  // V3: cidade da assinatura = subseção judiciária do caso (não a cidade do escritório).
  const local = campo(d.subsecaoJudiciariaUf, 'cidade')
  const assinaturasRaw = d.advogadosAssinatura.filter((a) => t(a.nome))
  const assinaturas =
    assinaturasRaw.length > 0
      ? assinaturasRaw.map((a) => ({
          nome: t(a.nome),
          oab: t(a.oab) || marcadorPendente('OAB'),
        }))
      : [{ nome: marcadorPendente('advogado'), oab: marcadorPendente('OAB') }]
  for (const a of assinaturas) {
    if (/^\[(?:PENDENTE|COMPLETAR):/i.test(a.oab) && !pendencias.includes('OAB')) {
      pendencias.push('OAB')
    }
    if (
      /^\[(?:PENDENTE|COMPLETAR):/i.test(a.nome) &&
      !pendencias.includes('advogado')
    ) {
      pendencias.push('advogado')
    }
  }
  if (!t(d.nomeEscritorio) && !pendencias.includes('escritório')) {
    pendencias.push('escritório')
  }

  for (const p of pendencias) {
    avisos.push(`Campo pendente: ${p}`)
  }

  return {
    enderecamento,
    qualificacao,
    tituloAcao: TITULO_ACAO_SEGURO_DEFESO,
    emFace,
    secoes,
    pedidosIntro: 'Diante do exposto, requer:',
    pedidos,
    valorCausaParagrafo,
    fechamento: 'Nestes termos, pede deferimento.',
    localDataLinha: `${local}, data do protocolo.`,
    nomeEscritorio: t(d.nomeEscritorio) || marcadorPendente('escritório'),
    assinaturas,
    timeline01,
    timeline02,
    quadro01: {
      titulo: 'QUADRO 01 – SÍNTESE DO CONJUNTO PROBATÓRIO',
      rows: quadro01Rows,
    },
    quadro02: {
      titulo: 'QUADRO 02 – COLETA PRESENCIAL: DADOS DIVULGADOS PELO MTE EM 11/11/2026',
      rows: quadro02Rows,
      fonte:
        'Fonte oficial: Ministério do Trabalho e Emprego – “Novas regras do Seguro-Defeso economizam R$ 2,2 bilhões aos cofres públicos”, publicado em 11/11/2026, seção “Coleta presencial”. Consultar publicação oficial no Gov.br | Acesso em: 05/12/2026.',
    },
    demonstrativo: {
      titulo: 'DEMONSTRATIVO DE CÁLCULO DO VALOR DA CAUSA',
      meta: [
        { campo: 'Autor', valor: campo(d.nome, 'nome') },
        { campo: 'Benefício', valor: 'Seguro-defeso 2025/2026' },
        {
          campo: 'Período de defeso',
          valor: `${PERIODO_DEFESO_INICIO} a ${PERIODO_DEFESO_FIM}`,
        },
        { campo: 'DER', valor: campoData(d.der, 'DER') },
      ],
      rows: demoRowsFinais,
      notas: [
        'Nos termos do art. 1º da Lei nº 10.779/2003, o seguro-defeso corresponde a um salário mínimo mensal durante o período de suspensão da atividade pesqueira.',
        'O art. 16 da Resolução CODEFAT/MTE nº 1.027, de 10 de novembro de 2025, estabelece que o valor do benefício corresponde ao salário mínimo vigente à época do pagamento, enquanto o art. 17, § 1º, determina que a quantidade de parcelas seja equivalente à duração do período de defeso, observado o limite legal.',
        `Considerando que o período de defeso objeto da presente demanda compreende as datas de ${PERIODO_DEFESO_INICIO} a ${PERIODO_DEFESO_FIM}, totalizando quatro meses, e que o requerimento administrativo foi formulado em ${campoData(d.der, 'DER')}, adota-se como base de cálculo o salário mínimo vigente no exercício de 2026, observada a sistemática de pagamento prevista no art. 18, parágrafo único, da referida Resolução.`,
        `O salário mínimo aplicável corresponde a ${vc.valorParcelaFmt}, conforme o art. 1º do Decreto nº 12.797, de 23 de dezembro de 2025.`,
        `O proveito econômico nominal perseguido corresponde, portanto, a ${vc.saldoFmt} (${vc.saldoExtenso}), devendo o valor da causa observar o disposto no art. 292, incisos I e VIII, do Código de Processo Civil, com os acréscimos legais incidentes até a data do ajuizamento, quando cabíveis.`,
      ],
      fundamentacao: [
        'Art. 1º da Lei nº 10.779/2003;',
        'Arts. 16, 17 e 18 da Resolução CODEFAT/MTE nº 1.027/2025;',
        'Art. 1º do Decreto nº 12.797/2025;',
        'Art. 292 do Código de Processo Civil.',
      ],
    },
    figuras,
    avisos,
    valorCausaFmt: vc.saldoFmt,
    valorCausaExtenso: vc.saldoExtenso,
    dadosFonte: d,
  }
}

/** Converte Record form (UI) → DadosSeguroDefeso. */
export function dadosSeguroDefesoDoForm(
  form: Record<string, string>,
  escritorio: {
    nomeEscritorio: string
    localEscritorio: string
    advogadosAssinatura: { nome: string; oab: string }[]
    percentualHonorarios?: number | null
  },
): DadosSeguroDefeso {
  // Aceita "30", "30%" e "30,5%" — mesmo número na peça; vazio = padrão V3 via escritorio/matriz.
  const pctForm = String(form.percentual_honorarios || '').trim()
  const pctNorm = pctForm
    .replace(/%/g, '')
    .replace(/\s+/g, '')
    .replace(',', '.')
  const pctParsed = pctNorm ? Number(pctNorm) : NaN
  const pct =
    Number.isFinite(pctParsed) && pctParsed > 0
      ? pctParsed
      : escritorio.percentualHonorarios ?? null

  const valorRecebidoRaw = String(form.valor_ja_recebido || '').trim()
  const valorJaRecebido = valorRecebidoRaw
    ? Number(
        valorRecebidoRaw
          .replace(/R\$\s?/gi, '')
          .replace(/\./g, '')
          .replace(',', '.'),
      ) || 0
    : 0

  return {
    nome: t(form.nome),
    nacionalidade: t(form.nacionalidade),
    estadoCivil: t(form.estado_civil),
    profissao: t(form.profissao),
    nascidoA: (() => {
      const n = t(form.nascido_a).toLowerCase()
      if (n === 'nascido' || n === 'nascida') return n
      return t(form.nascido_a)
    })(),
    nascimento: t(form.nascimento),
    rg: t(form.rg),
    cpf: t(form.cpf),
    enderecoCompleto: t(form.endereco_completo),
    subsecaoJudiciariaUf: t(form.subsecao_judiciaria),
    protocolo: t(form.protocolo),
    der: t(form.der),
    houveRecurso: parseHouveRecursoForm(form.houve_recurso),
    numeroRecurso: t(form.numero_recurso),
    dataRecurso: t(form.data_recurso),
    dataIndeferimento: t(form.data_indeferimento),
    dataDecisaoRecursal: t(form.data_decisao_recursal),
    dataExtratoPortal: t(form.data_extrato_portal),
    periodosBeneficiosAnteriores: (() => {
      const raw = t(form.periodos_beneficios_anteriores)
      const norm = normalizarBeneficiosAnteriores(raw)
      if (norm === 'nenhum') return norm
      const { textoPeriodos, periodos } = extrairPeriodosEParcelasBeneficio(raw)
      return textoPeriodos || (periodos.length ? periodos.join(', ') : norm || raw)
    })(),
    numeroParcelasCicloAnterior: (() => {
      const direto = t(form.numero_parcelas_ciclo_anterior)
      if (direto) return direto
      const { parcelas } = extrairPeriodosEParcelasBeneficio(
        form.periodos_beneficios_anteriores,
      )
      return parcelas != null ? String(parcelas) : undefined
    })(),
    valorUnitarioCicloAnterior: t(form.valor_unitario_ciclo_anterior) || undefined,
    valorTotalCicloAnterior: t(form.valor_total_ciclo_anterior) || undefined,
    anosDomicilioEleitoral: t(form.anos_domicilio_eleitoral),
    anosColonia: t(form.anos_colonia),
    anosCei: t(form.anos_cei),
    anosRgp: t(form.anos_rgp),
    colonia: t(form.colonia),
    dataCertificadoMpa: t(form.data_certificado_mpa),
    dataCadUnico: t(form.data_cadunico),
    dataCei: t(form.data_cei),
    dataRgp: t(form.data_rgp),
    numeroRgp: t(form.numero_rgp),
    municipioComunidade: t(form.municipio_comunidade),
    municipioUfEleitoral: t(form.municipio_uf_eleitoral) || undefined,
    nomeComunidade: t(form.nome_comunidade) || undefined,
    dataDomicilioEleitoral: t(form.data_domicilio_eleitoral),
    variante33: String(form.variante_33 || 'A').toUpperCase() === 'B' ? 'B' : 'A',
    justificativaQuestionario33: t(form.justificativa_33) || undefined,
    variante34: (() => {
      const v = String(form.variante_34 || 'A').toUpperCase()
      if (v === 'B') return 'B'
      if (v === 'OUTRA') return 'OUTRA'
      return 'A'
    })(),
    dataFimVinculo: t(form.data_fim_vinculo) || undefined,
    dataRetorno: t(form.data_retorno) || undefined,
    temNotificacaoOrcamentaria:
      String(form.tem_notificacao_orcamentaria || '').toLowerCase() === 'sim',
    dataNotificacaoOrcamentaria: t(form.data_notificacao_orcamentaria) || undefined,
    perfilCompreensao: String(form.perfil_compreensao || '').toLowerCase() === 'sim',
    entrevistaIntegral: t(form.entrevista_integral),
    tesesIndividualizadas: t(form.teses_individualizadas),
    sinteseRespostasFavoraveis: t(form.sintese_respostas_favoraveis),
    textoAuxilioTerceiros: t(form.auxilio_terceiros_entrevista) || undefined,
    complementoTerritorial: t(form.complemento_territorial) || undefined,
    percentualHonorariosContratuais: pct,
    figura01Src: t(form.figura_01_src) || null,
    figura02Src: t(form.figura_02_src) || null,
    nomeEscritorio: escritorio.nomeEscritorio,
    localEscritorio: escritorio.localEscritorio,
    advogadosAssinatura: escritorio.advogadosAssinatura,
    valorJaRecebido,
  }
}

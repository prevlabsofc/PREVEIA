/**
 * Normaliza campos colados/extraídos no chat para o formulário Seguro-Defeso.
 * Não inventa texto jurídico — só tipagem/máscaras.
 */

import {
  mascaraMoedaBr,
  normalizarDataColada,
  percentualHonorariosParaForm,
} from '@/lib/seguro-defeso/auto-preenchimento'
import { CAMPOS_DATA_SEGURO_DEFESO } from '@/lib/seguro-defeso/validar'

const CAMPOS_SIM_NAO = new Set([
  'houve_recurso',
  'tem_notificacao_orcamentaria',
  'perfil_compreensao',
  'prova_rgp',
  'prova_cei',
  'prova_reap_daes',
  'prova_historico_sd',
  'prova_cnis_ctps',
  'prova_cadunico',
  'prova_eleitoral_territorial',
  'prova_administrativa',
])

const CAMPOS_VARIANTE = new Set(['variante_33', 'variante_34'])

const CAMPOS_MOEDA = new Set([
  'valor_unitario_ciclo_anterior',
  'valor_total_ciclo_anterior',
  'valor_ja_recebido',
])

const ALIASES_CAMPO: Record<string, string> = {
  der: 'der',
  'data do requerimento': 'der',
  'data do requerimento administrativo': 'der',
  'data requerimento': 'der',
  'data da der': 'der',
  'data de requerimento': 'der',
  nome: 'nome',
  cliente: 'nome',
  'nome do cliente': 'nome',
  'nome completo': 'nome',
  cpf: 'cpf',
  rg: 'rg',
  nacionalidade: 'nacionalidade',
  'estado civil': 'estado_civil',
  estado_civil: 'estado_civil',
  profissao: 'profissao',
  profissão: 'profissao',
  nascimento: 'nascimento',
  'data de nascimento': 'nascimento',
  'nascido/a': 'nascido_a',
  nascido_a: 'nascido_a',
  endereco: 'endereco_completo',
  endereço: 'endereco_completo',
  'endereco completo': 'endereco_completo',
  'endereço completo': 'endereco_completo',
  subsecao: 'subsecao_judiciaria',
  'subseção': 'subsecao_judiciaria',
  'subsecao judiciaria': 'subsecao_judiciaria',
  'subseção judiciária': 'subsecao_judiciaria',
  'subsecao/uf': 'subsecao_judiciaria',
  protocolo: 'protocolo',
  'houve recurso': 'houve_recurso',
  'houve recurso?': 'houve_recurso',
  recurso: 'houve_recurso',
  'numero do recurso': 'numero_recurso',
  'nº do recurso': 'numero_recurso',
  'data do recurso': 'data_recurso',
  'data da decisao recursal': 'data_decisao_recursal',
  'data da decisão recursal': 'data_decisao_recursal',
  'data do indeferimento': 'data_indeferimento',
  indeferimento: 'data_indeferimento',
  'data extrato portal': 'data_extrato_portal',
  'data extrato portal da transparencia': 'data_extrato_portal',
  'periodos de beneficios anteriores': 'periodos_beneficios_anteriores',
  'períodos de benefícios anteriores': 'periodos_beneficios_anteriores',
  'nº de parcelas (ciclo anterior)': 'numero_parcelas_ciclo_anterior',
  'numero de parcelas': 'numero_parcelas_ciclo_anterior',
  parcelas: 'numero_parcelas_ciclo_anterior',
  'valor unitario': 'valor_unitario_ciclo_anterior',
  'valor unitário': 'valor_unitario_ciclo_anterior',
  'valor total': 'valor_total_ciclo_anterior',
  'valor ja recebido': 'valor_ja_recebido',
  'valor já recebido': 'valor_ja_recebido',
  colonia: 'colonia',
  colônia: 'colonia',
  'ano domicilio eleitoral': 'anos_domicilio_eleitoral',
  'ano domicílio eleitoral': 'anos_domicilio_eleitoral',
  'ano colonia': 'anos_colonia',
  'ano colônia': 'anos_colonia',
  'ano cei': 'anos_cei',
  'ano rgp': 'anos_rgp',
  'data certificado mpa': 'data_certificado_mpa',
  'data cadunico': 'data_cadunico',
  'data cadúnico': 'data_cadunico',
  'data cei': 'data_cei',
  'data rgp': 'data_rgp',
  'numero rgp': 'numero_rgp',
  'nº rgp': 'numero_rgp',
  'municipio / comunidade': 'municipio_comunidade',
  'município / comunidade': 'municipio_comunidade',
  'municipio comunidade': 'municipio_comunidade',
  'data domicilio eleitoral': 'data_domicilio_eleitoral',
  'data domicílio eleitoral': 'data_domicilio_eleitoral',
  'variante 3.3': 'variante_33',
  variante_33: 'variante_33',
  'variante 3.4': 'variante_34',
  variante_34: 'variante_34',
  'justificativa 3.3': 'justificativa_33',
  justificativa_33: 'justificativa_33',
  'municipio/uf eleitoral': 'municipio_uf_eleitoral',
  'nome da comunidade': 'nome_comunidade',
  'data fim vinculo': 'data_fim_vinculo',
  'data fim vínculo': 'data_fim_vinculo',
  'data retorno': 'data_retorno',
  'notificacao orcamentaria': 'tem_notificacao_orcamentaria',
  'notificação orçamentária': 'tem_notificacao_orcamentaria',
  'tem notificacao orcamentaria': 'tem_notificacao_orcamentaria',
  'data notificacao orcamentaria': 'data_notificacao_orcamentaria',
  'data notificação orçamentária': 'data_notificacao_orcamentaria',
  'percentual honorarios': 'percentual_honorarios',
  'percentual de honorarios': 'percentual_honorarios',
  'percentual honorários': 'percentual_honorarios',
  honorarios: 'percentual_honorarios',
  'entrevista integral': 'entrevista_integral',
  'teses individualizadas': 'teses_individualizadas',
  'sintese das respostas favoraveis': 'sintese_respostas_favoraveis',
  'síntese das respostas favoráveis': 'sintese_respostas_favoraveis',
  sintese: 'sintese_respostas_favoraveis',
  'perfil escolaridade': 'perfil_escolaridade',
  'sintese indeferimentos': 'sintese_indeferimentos',
  'poderes procuracao': 'poderes_procuracao',
  'renuncia excedente': 'renuncia_excedente',
}

function normChave(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[_:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Mapeia rótulo livre → chave snake_case do formulário. */
export function chaveFormSeguroDefesoDeRotulo(rotulo: string): string | null {
  const n = normChave(rotulo)
  if (!n) return null
  if (ALIASES_CAMPO[n]) return ALIASES_CAMPO[n]
  const snake = n.replace(/\s+/g, '_')
  if (/^[a-z0-9_]+$/.test(snake) && snake.length > 1) return snake
  return null
}

export function normalizarSimNao(raw: string): string {
  const t = normChave(raw)
  if (!t) return ''
  if (
    t === 'sim' ||
    t === 's' ||
    t === 'yes' ||
    t === 'true' ||
    t === '1'
  ) {
    return 'sim'
  }
  if (
    t === 'nao' ||
    t === 'não' ||
    t === 'n' ||
    t === 'no' ||
    t === 'false' ||
    t === '0'
  ) {
    return 'nao'
  }
  return String(raw || '').trim()
}

export function normalizarVariante(raw: string): string {
  const t = String(raw || '')
    .trim()
    .toUpperCase()
  if (t === 'A' || t === 'B' || t === 'OUTRA') return t
  const m = t.match(/\b([AB]|OUTRA)\b/)
  return m ? m[1] : t
}

export function normalizarValorCampoSd(chave: string, valor: string): string {
  const v = String(valor ?? '').trim()
  if (!v) return ''

  if (CAMPOS_SIM_NAO.has(chave)) return normalizarSimNao(v)
  if (CAMPOS_VARIANTE.has(chave)) return normalizarVariante(v)
  if ((CAMPOS_DATA_SEGURO_DEFESO as readonly string[]).includes(chave)) {
    return normalizarDataColada(v)
  }
  if (chave === 'percentual_honorarios') {
    return percentualHonorariosParaForm(v)
  }
  if (CAMPOS_MOEDA.has(chave)) {
    if (/r\$/i.test(v) || /\d/.test(v)) return mascaraMoedaBr(v)
    return v
  }
  if (chave === 'cpf') {
    const d = v.replace(/\D/g, '')
    if (d.length === 11) {
      return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
    }
    return v
  }
  return v
}

/** Mescla rascunho + novos campos; vazio não sobrescreve o que já existe. */
export function mesclarCamposSeguroDefeso(
  base: Record<string, string>,
  patch: Record<string, string | number | boolean | null | undefined>,
): Record<string, string> {
  const out: Record<string, string> = { ...base }
  for (const [kRaw, vRaw] of Object.entries(patch || {})) {
    const chave =
      chaveFormSeguroDefesoDeRotulo(kRaw) ||
      (/^[a-z0-9_]+$/i.test(kRaw) ? kRaw.toLowerCase() : null)
    if (!chave || chave.startsWith('_')) continue
    if (vRaw == null) continue
    const raw = typeof vRaw === 'boolean' ? (vRaw ? 'sim' : 'nao') : String(vRaw)
    const norm = normalizarValorCampoSd(chave, raw)
    if (!norm) continue
    out[chave] = norm
  }
  return out
}

/** Heurística de dados de teste — não bloqueia. */
export function avisoDadosTesteSeguroDefeso(
  form: Record<string, string>,
): string | null {
  const cpf = String(form.cpf || '').replace(/\D/g, '')
  if (cpf && /^0+$/.test(cpf)) {
    return 'Aviso: CPF parece de teste (zeros).'
  }
  const protocolo = String(form.protocolo || '')
  if (/0{5,}/.test(protocolo.replace(/\D/g, ''))) {
    return 'Aviso: protocolo parece de teste.'
  }
  const nome = String(form.nome || '').toLowerCase()
  if (/\b(teste|fictic|exemplo)\b/.test(nome)) {
    return 'Aviso: nome parece de teste.'
  }
  return null
}

export function faltamFigurasSeguroDefeso(form: Record<string, string>): boolean {
  return (
    !String(form.figura_01_src || '').trim() &&
    !String(form.figura_02_src || '').trim()
  )
}

/**
 * Extrai pares rótulo: valor de texto colado (linhas "Campo: valor" ou seções).
 * Usado no merge de respostas curtas do usuário — a IA também envia JSON tipado.
 */
export function extrairCamposColadosSeguroDefeso(
  texto: string,
): Record<string, string> {
  const out: Record<string, string> = {}
  const lines = String(texto || '').split(/\r?\n/)
  let bufKey: string | null = null
  let bufVal: string[] = []

  const flush = () => {
    if (!bufKey) return
    const chave = chaveFormSeguroDefesoDeRotulo(bufKey)
    const val = bufVal.join('\n').trim()
    if (chave && val) out[chave] = normalizarValorCampoSd(chave, val)
    bufKey = null
    bufVal = []
  }

  for (const line of lines) {
    const m = /^([A-Za-zÀ-ü0-9 .\/\-_%ºª()]+)\s*[:：]\s*(.*)$/.exec(line.trim())
    if (m) {
      const talvezChave = chaveFormSeguroDefesoDeRotulo(m[1])
      if (talvezChave) {
        flush()
        bufKey = m[1]
        bufVal = m[2] ? [m[2]] : []
        continue
      }
    }
    if (bufKey) bufVal.push(line)
  }
  flush()
  return out
}

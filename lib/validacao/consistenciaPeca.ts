/**
 * Alertas de consistência factual do formulário de peça.
 * Só sinaliza — nunca altera dado nem texto jurídico. Não bloqueia geração.
 */

import { parseDataLocal, validarCpf } from '@/lib/validar-form-peticao'

export type AlertaConsistencia = {
  id: string
  campo: string
  mensagem: string
}

export type DadosConsistenciaPeca = Record<string, string | undefined | null>

export type OpcoesConsistenciaPeca = {
  /** Campos que, se vazios, geram alerta. Default: nome, cpf, data_nascimento. */
  camposObrigatorios?: string[]
}

const CAMPOS_OBRIGATORIOS_PADRAO = ['nome', 'cpf', 'data_nascimento'] as const

const LABELS_CAMPO: Record<string, string> = {
  nome: 'nome',
  cpf: 'CPF',
  data_nascimento: 'data de nascimento',
  birth_date: 'data de nascimento',
  nascimento: 'nascimento',
  data_requerimento: 'DER / requerimento',
  der: 'DER',
  data_indeferimento: 'data de indeferimento',
  data_extrato_portal: 'data do extrato do Portal da Transparência',
  data_certificado_mpa: 'data do certificado MPA',
  data_cadunico: 'data do Cadastro Único',
  data_cei: 'data do CEI',
  data_rgp: 'data do RGP',
  data_domicilio_eleitoral: 'data do domicílio eleitoral',
  data_recurso: 'data do recurso',
  data_decisao_recursal: 'data da decisão recursal',
  data_fim_vinculo: 'data de fim do vínculo',
  data_retorno: 'data de retorno à pesca',
  data_notificacao_orcamentaria: 'data da notificação orçamentária',
  anos_domicilio_eleitoral: 'ano do domicílio eleitoral',
  anos_colonia: 'ano da colônia',
  anos_cei: 'ano do CEI',
  anos_rgp: 'ano do RGP',
  periodo_inicio: 'início do período',
  periodo_fim: 'fim do período',
  data_inicio: 'data início',
  data_fim: 'data fim',
  nome_crianca: 'nome da criança',
  data_nascimento_crianca: 'nascimento da criança',
}

/** Campos de data DD/MM/AAAA — se preenchidos e inválidos, entram em "Confira estes pontos". */
const CAMPOS_DATA_FORMATO = [
  'nascimento',
  'data_nascimento',
  'birth_date',
  'der',
  'data_requerimento',
  'data_indeferimento',
  'data_extrato_portal',
  'data_certificado_mpa',
  'data_cadunico',
  'data_cei',
  'data_rgp',
  'data_domicilio_eleitoral',
  'data_recurso',
  'data_decisao_recursal',
  'data_fim_vinculo',
  'data_retorno',
  'data_notificacao_orcamentaria',
  'data_nascimento_crianca',
] as const

const CAMPOS_ANO_FORMATO = [
  'anos_domicilio_eleitoral',
  'anos_colonia',
  'anos_cei',
  'anos_rgp',
] as const

function str(v: unknown): string {
  return String(v ?? '').trim()
}

function formStr(form: DadosConsistenciaPeca, ...keys: string[]): string {
  for (const k of keys) {
    const v = str(form[k])
    // Prefill da IA usa [PENDENTE] / [PENDENTE: …] — conta como vazio na consistência.
    if (!v || /^\[PENDENTE\b/i.test(v)) continue
    return v
  }
  return ''
}

function inicioDoDia(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function hoje(): Date {
  return inicioDoDia(new Date())
}

function lerData(form: DadosConsistenciaPeca, ...keys: string[]): Date | null {
  const raw = formStr(form, ...keys)
  if (!raw) return null
  return parseDataLocal(raw)
}

/** Extrai início/fim de texto tipo "01/2018 a 12/2020" ou "2020-01-01 até 2021-12-31". */
function parsePeriodoTexto(raw: string): { inicio: Date | null; fim: Date | null } {
  const v = raw.trim()
  if (!v) return { inicio: null, fim: null }
  const m = v.match(
    /(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{4})\s*(?:a|até|ate|-|–|—)\s*(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{4}|atual(?:mente)?)/i,
  )
  if (!m) return { inicio: null, fim: null }
  const inicio = parseDataFlex(m[1])
  const fimRaw = m[2]
  if (/atual/i.test(fimRaw)) return { inicio, fim: hoje() }
  return { inicio, fim: parseDataFlex(fimRaw) }
}

function parseDataFlex(raw: string): Date | null {
  const v = raw.trim()
  const mesAno = /^(\d{1,2})\/(\d{4})$/.exec(v)
  if (mesAno) {
    const month = Number(mesAno[1])
    const year = Number(mesAno[2])
    if (month < 1 || month > 12) return null
    return new Date(year, month - 1, 1)
  }
  return parseDataLocal(v)
}

function labelCampo(campo: string): string {
  return LABELS_CAMPO[campo] || campo
}

/**
 * Lista alertas de consistência factual.
 * Regras que exigiriam interpretação jurídica ficam só como TODO-INTEGRACAO.
 */
export function alertasConsistenciaPeca(
  form: DadosConsistenciaPeca,
  opts?: OpcoesConsistenciaPeca,
): AlertaConsistencia[] {
  const alertas: AlertaConsistencia[] = []
  const push = (id: string, campo: string, mensagem: string) => {
    if (alertas.some((a) => a.id === id)) return
    alertas.push({ id, campo, mensagem })
  }

  // --- Datas preenchidas com formato inválido ---
  for (const campo of CAMPOS_DATA_FORMATO) {
    const v = formStr(form, campo)
    if (!v) continue
    if (!parseDataLocal(v)) {
      push(
        `data-invalida-${campo}`,
        campo,
        `Data inválida em ${labelCampo(campo)} — use DD/MM/AAAA.`,
      )
    }
  }
  for (const campo of CAMPOS_ANO_FORMATO) {
    const v = formStr(form, campo)
    if (!v) continue
    if (!/^\d{4}$/.test(v)) {
      push(
        `ano-invalido-${campo}`,
        campo,
        `Ano inválido em ${labelCampo(campo)} — use 4 dígitos.`,
      )
    }
  }

  // --- Nascimento no futuro ---
  const nasc = lerData(form, 'data_nascimento', 'birth_date', 'nascimento')
  if (nasc && inicioDoDia(nasc) > hoje()) {
    const campoNasc = formStr(form, 'nascimento')
      ? 'nascimento'
      : 'data_nascimento'
    push('nascimento-futuro', campoNasc, 'Data de nascimento está no futuro.')
  }

  // --- DER anterior ao nascimento ---
  const der = lerData(form, 'data_requerimento', 'der', 'data_der')
  if (nasc && der && inicioDoDia(der) < inicioDoDia(nasc)) {
    push(
      'der-antes-nascimento',
      'data_requerimento',
      'DER/requerimento é anterior à data de nascimento.',
    )
  }

  // --- Fim de período anterior ao início ---
  const iniPeriodo = lerData(form, 'periodo_inicio', 'inicio_atividade', 'data_inicio')
  const fimPeriodo = lerData(form, 'periodo_fim', 'fim_atividade', 'data_fim')
  if (iniPeriodo && fimPeriodo && inicioDoDia(fimPeriodo) < inicioDoDia(iniPeriodo)) {
    push(
      'periodo-fim-antes-inicio',
      'periodo_fim',
      'Fim do período é anterior ao início.',
    )
  }
  const periodoTxt = formStr(
    form,
    'periodo_segurado',
    'periodo_segurado_especial',
    'periodo_atividade',
  )
  if (periodoTxt) {
    const parsed = parsePeriodoTexto(periodoTxt)
    if (
      parsed.inicio &&
      parsed.fim &&
      inicioDoDia(parsed.fim) < inicioDoDia(parsed.inicio)
    ) {
      push(
        'periodo-texto-fim-antes-inicio',
        'periodo_segurado',
        'No período informado, a data final é anterior à inicial.',
      )
    }
  }

  // --- CPF inválido (se preenchido) ---
  const cpfRaw = formStr(form, 'cpf')
  if (cpfRaw) {
    const eCpf = validarCpf(cpfRaw, { obrigatorio: false })
    if (eCpf) {
      push('cpf-invalido', 'cpf', eCpf)
    }
  }

  // --- Campos obrigatórios do caso vazios ---
  const obrigatorios =
    opts?.camposObrigatorios ?? ([...CAMPOS_OBRIGATORIOS_PADRAO] as string[])
  for (const campo of obrigatorios) {
    let valor = formStr(form, campo)
    if (campo === 'data_nascimento' && !valor) {
      valor = formStr(form, 'birth_date')
    }
    if (!valor) {
      push(
        `obrigatorio-${campo}`,
        campo,
        `Campo obrigatório vazio: ${labelCampo(campo)}.`,
      )
    }
  }

  // --- Datas fora de ordem (pares comuns do formulário) ---
  const ind = lerData(form, 'data_indeferimento')
  if (der && ind && inicioDoDia(ind) < inicioDoDia(der)) {
    push(
      'indeferimento-antes-requerimento',
      'data_indeferimento',
      'Data de indeferimento é anterior ao requerimento (DER).',
    )
  }

  const nascCrianca = lerData(form, 'data_nascimento_crianca', 'data_parto')
  if (nasc && nascCrianca && inicioDoDia(nascCrianca) < inicioDoDia(nasc)) {
    push(
      'fato-antes-nascimento-autor',
      'data_nascimento_crianca',
      'Data do fato (parto/nascimento da criança) é anterior ao nascimento da parte autora.',
    )
  }

  // TODO-INTEGRACAO "Fernando valida"
  // Idade mínima/máxima para benefício, carência, qualidade de segurado,
  // prazo decadencial/prescrição e demais regras de mérito jurídico —
  // não implementar aqui (só consistência factual).

  return alertas
}

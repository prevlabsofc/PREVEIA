/**
 * Validação de campos do formulário de petição (Salário-Maternidade etc.).
 */

import {
  tipoCasoSmFromForm,
  validarSexoBeneficiariaSmParto,
} from '@/lib/agentes/salario-maternidade-sexo'
import {
  lerAfastamentoGestacao,
  lerTrabalhoForaAtividadeRural,
  validarAfastamentoGestacao,
  validarTrabalhoForaAtividadeRural,
} from '@/lib/agentes/sm-rural-campos'

const VOGALS_RE = /[aeiouáéíóúâêôãõàüAEIOUÁÉÍÓÚÂÊÔÃÕÀÜ]/u

/** Nome da criança: obrigatório, min 3, só letras/espaços/acentos; rejeita lixo. */
export function validarNomeCrianca(valor: string): string | null {
  const v = valor.trim()
  if (!v) return 'Informe o nome da criança'
  if (v.length < 3) return 'Nome deve ter pelo menos 3 caracteres'
  if (!/^[\p{L}\s'-]+$/u.test(v)) {
    return 'Use apenas letras e espaços'
  }
  const letras = v.replace(/[^\p{L}]/gu, '')
  if (letras.length < 3) return 'Nome inválido'
  if (!VOGALS_RE.test(letras)) {
    return 'Nome inválido — use um nome real (com vogais)'
  }
  // Sequências repetitivas (ex.: "sdfsfdsfssdfs", "aaaaaa")
  if (/(.)\1{3,}/u.test(letras)) {
    return 'Nome inválido (caracteres repetidos demais)'
  }
  const unicos = new Set(letras.toLowerCase())
  if (letras.length >= 6 && unicos.size < 3) {
    return 'Nome inválido — use um nome real'
  }
  // Pouca diversidade em strings longas sem espaços (teclado aleatório)
  if (!/\s/.test(v) && letras.length >= 8 && unicos.size / letras.length < 0.35) {
    return 'Nome inválido — use um nome real'
  }
  return null
}

/** NB: só dígitos (máscara 000.000.000-0 ok); exatamente 10 dígitos. */
export function validarNb(valor: string): string | null {
  const v = valor.trim()
  if (!v) return null // opcional
  if (!/^[\d.\-]+$/.test(v)) {
    return 'Use apenas números (máscara 000.000.000-0)'
  }
  const digits = v.replace(/\D/g, '')
  if (digits.length !== 10) {
    return 'NB deve ter exatamente 10 dígitos'
  }
  return null
}

export function parseDataLocal(valor: string): Date | null {
  const v = valor.trim()
  if (!v) return null
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v)
  let day: number
  let month: number
  let year: number
  if (iso) {
    year = Number(iso[1])
    month = Number(iso[2])
    day = Number(iso[3])
  } else if (br) {
    day = Number(br[1])
    month = Number(br[2])
    year = Number(br[3])
  } else {
    return null
  }
  const dt = new Date(year, month - 1, day)
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return null
  }
  return dt
}

function inicioDoDia(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/**
 * Valida data. Aceita YYYY-MM-DD ou DD/MM/AAAA.
 * Por padrão rejeita datas futuras.
 */
export function validarDataPeticao(
  valor: string,
  obrigatorio = true,
  opts?: { permitirFuturo?: boolean },
): string | null {
  const v = valor.trim()
  if (!v) return obrigatorio ? 'Informe a data' : null

  const dt = parseDataLocal(v)
  if (!dt) {
    if (!/^(\d{4})-(\d{2})-(\d{2})$/.test(v) && !/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.test(v)) {
      return 'Use o formato DD/MM/AAAA'
    }
    return 'Data inválida'
  }

  const year = dt.getFullYear()
  if (year < 1900 || year > 2100) return 'Ano deve estar entre 1900 e 2100'

  if (!opts?.permitirFuturo) {
    const hoje = inicioDoDia(new Date())
    if (inicioDoDia(dt) > hoje) return 'Data não pode ser futura'
  }
  return null
}

/**
 * Período de segurado especial: mínimo 10 caracteres,
 * rejeita sequências com 4+ caracteres iguais consecutivos.
 */
export function validarPeriodoSegurado(valor: string): string | null {
  const v = valor.trim()
  if (!v) return 'Informe o período de atividade rural'
  if (v.length < 10) return 'Descreva com pelo menos 10 caracteres'
  if (/(.)\1{3,}/u.test(v)) {
    return 'Texto inválido (caracteres repetidos demais)'
  }
  const letras = v.replace(/[^\p{L}]/gu, '')
  if (letras.length < 6) return 'Descreva o período com palavras (ex.: Desde os 12 anos)'
  const unicos = new Set(letras.toLowerCase())
  if (unicos.size < 3) return 'Texto inválido — use uma descrição real do período'
  return null
}

/** Subtrai dias de uma data local (sem UTC). */
export function subtrairDias(data: Date, dias: number): Date {
  const d = new Date(data.getFullYear(), data.getMonth(), data.getDate())
  d.setDate(d.getDate() - dias)
  return d
}

/**
 * Aviso (não bloqueio): indeferimento há mais de 5 anos → possível prescrição quinquenal.
 */
export function avisoPrescricaoQuinquenal(dataIndeferimento: string): string | null {
  const dt = parseDataLocal(dataIndeferimento)
  if (!dt) return null
  const limite = subtrairDias(inicioDoDia(new Date()), 5 * 365 + 1) // ~5 anos
  // Mais preciso: 5 anos civis
  const cincoAnosAtras = new Date()
  cincoAnosAtras.setFullYear(cincoAnosAtras.getFullYear() - 5)
  if (inicioDoDia(dt) < inicioDoDia(cincoAnosAtras)) {
    return 'Atenção: possível prescrição quinquenal das parcelas (art. 103, parágrafo único, Lei 8.213/91). Revise antes de protocolar.'
  }
  return null
}

export const ESTADOS_CIVIS_SM = [
  'solteira',
  'casada',
  'divorciada',
  'viuva',
  'uniao_estavel',
  'separada_judicialmente',
] as const

export type EstadoCivilSm = (typeof ESTADOS_CIVIS_SM)[number]

export const LABELS_ESTADO_CIVIL: Record<EstadoCivilSm, string> = {
  solteira: 'Solteira',
  casada: 'Casada',
  divorciada: 'Divorciada',
  viuva: 'Viúva',
  uniao_estavel: 'União estável',
  separada_judicialmente: 'Separada judicialmente',
}

/** Opções neutras para cadastro/contratos (reaproveita a lista de Gerar peça). */
export const ESTADOS_CIVIS_CADASTRO = [
  'Solteiro(a)',
  'Casado(a)',
  'União estável',
  'Divorciado(a)',
  'Separado(a)',
  'Viúvo(a)',
] as const

export type EstadoCivilCadastro = (typeof ESTADOS_CIVIS_CADASTRO)[number]

/** Inclui valor legado digitado à mão se não estiver na lista padrão. */
export function opcoesEstadoCivilComLegado(valorAtual?: string | null): string[] {
  const base: string[] = [...ESTADOS_CIVIS_CADASTRO]
  const v = String(valorAtual || '').trim()
  if (!v) return base
  const jaTem = base.some((o) => o.toLowerCase() === v.toLowerCase())
  if (!jaTem) return [v, ...base]
  return base
}

/** Máscara CPF 000.000.000-00. */
export function mascaraCPF(v: string): string {
  return v
    .replace(/\D/g, '')
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}

/** Máscara DD/MM/AAAA — só dígitos, barras automáticas, máx. 10 caracteres. */
export function mascaraDataBR(v: string): string {
  const digitos = v.replace(/\D/g, '').slice(0, 8)
  if (digitos.length > 4) {
    return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`
  }
  if (digitos.length > 2) {
    return `${digitos.slice(0, 2)}/${digitos.slice(2)}`
  }
  return digitos
}

/** Máscara de ano — só dígitos, máx. 4. */
export function mascaraAno(v: string): string {
  return v.replace(/\D/g, '').slice(0, 4)
}

/** Valida ano com exatamente 4 dígitos (1900–2100). */
export function validarAno(
  valor: string,
  obrigatorio = true,
): string | null {
  const v = valor.trim()
  if (!v) return obrigatorio ? 'Informe o ano' : null
  if (!/^\d{4}$/.test(v)) return 'Informe o ano com 4 dígitos'
  const y = Number(v)
  if (y < 1900 || y > 2100) return 'Ano deve estar entre 1900 e 2100'
  return null
}

/** Valida dígitos verificadores do CPF. Vazio → null se opcional. */
export function validarCpf(
  valor: string,
  opts?: { obrigatorio?: boolean },
): string | null {
  const v = valor.trim()
  if (!v) return opts?.obrigatorio === false ? null : 'Informe o CPF'
  const n = v.replace(/\D/g, '')
  if (n.length !== 11) return 'CPF deve ter 11 dígitos'
  if (/^(\d)\1+$/.test(n)) return 'CPF inválido'
  let s = 0
  for (let i = 0; i < 9; i++) s += parseInt(n[i], 10) * (10 - i)
  let r = (s * 10) % 11
  if (r === 10 || r === 11) r = 0
  if (r !== parseInt(n[9], 10)) return 'CPF inválido'
  s = 0
  for (let i = 0; i < 10; i++) s += parseInt(n[i], 10) * (11 - i)
  r = (s * 10) % 11
  if (r === 10 || r === 11) r = 0
  if (r !== parseInt(n[10], 10)) return 'CPF inválido'
  return null
}

export function validarEstadoCivil(valor: string): string | null {
  const v = valor.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
  if (!v) return 'Informe o estado civil'
  const ok = ESTADOS_CIVIS_SM.some((k) => {
    const key = k.normalize('NFD').replace(/\p{M}/gu, '')
    return key === v || LABELS_ESTADO_CIVIL[k].toLowerCase().normalize('NFD').replace(/\p{M}/gu, '') === v
  })
  if (!ok) return 'Selecione o estado civil'
  return null
}

/** Flexiona estado civil pelo sexo da parte autora para a peça. */
export function flexionarEstadoCivil(
  valor: string,
  sexoRaw?: string | null,
): string {
  const raw = valor.trim().toLowerCase()
  if (!raw) return ''
  const sexo = String(sexoRaw || '').trim().toLowerCase()
  const masc = sexo === 'masculino' || sexo === 'm'
  const map: Record<string, [string, string]> = {
    solteira: ['solteiro', 'solteira'],
    solteiro: ['solteiro', 'solteira'],
    casada: ['casado', 'casada'],
    casado: ['casado', 'casada'],
    divorciada: ['divorciado', 'divorciada'],
    divorciado: ['divorciado', 'divorciada'],
    viuva: ['viúvo', 'viúva'],
    viúvo: ['viúvo', 'viúva'],
    viúva: ['viúvo', 'viúva'],
    uniao_estavel: ['em união estável', 'em união estável'],
    'uniao estavel': ['em união estável', 'em união estável'],
    'união estável': ['em união estável', 'em união estável'],
    separada_judicialmente: ['separado judicialmente', 'separada judicialmente'],
    'separada judicialmente': ['separado judicialmente', 'separada judicialmente'],
    'separado judicialmente': ['separado judicialmente', 'separada judicialmente'],
  }
  const pair = map[raw] || map[raw.normalize('NFD').replace(/\p{M}/gu, '')]
  if (!pair) return valor.trim()
  return masc ? pair[0] : pair[1]
}

export type ErrosFormSm = {
  nome?: string
  cpf?: string
  data_nascimento?: string
  estado_civil?: string
  profissao?: string
  nome_crianca?: string
  cpf_crianca?: string
  nb?: string
  data_nascimento_crianca?: string
  data_requerimento?: string
  data_indeferimento?: string
  periodo_segurado?: string
  afastamento_gestacao?: string
  trabalho_fora_atividade_rural?: string
  sexo_parte_autora?: string
  /** Endereço da parte autora (SM rural / competência JEF). */
  autor_logradouro?: string
  autor_municipio?: string
  autor_uf?: string
  subsecao_judiciaria?: string
}

export function validarSexoParteAutora(valor: string): string | null {
  const v = valor.trim().toLowerCase()
  if (!v) return 'Informe o sexo da parte autora'
  if (v !== 'masculino' && v !== 'feminino') {
    return 'Selecione masculino ou feminino'
  }
  return null
}

/** Endereço + subseção obrigatórios para SM rural (competência pelo domicílio). */
export function validarEnderecoAutorSmRural(
  form: Record<string, string>,
): Pick<
  ErrosFormSm,
  'autor_logradouro' | 'autor_municipio' | 'autor_uf' | 'subsecao_judiciaria'
> {
  const erros: Pick<
    ErrosFormSm,
    'autor_logradouro' | 'autor_municipio' | 'autor_uf' | 'subsecao_judiciaria'
  > = {}

  if (!(form.autor_logradouro || form.logradouro || form.rua || '').trim()) {
    erros.autor_logradouro = 'Informe o logradouro / endereço'
  }
  if (!(form.autor_municipio || form.municipio || form.cidade || form.city || '').trim()) {
    erros.autor_municipio = 'Informe o município'
  }
  const uf = (form.autor_uf || form.uf || form.state || form.estado || '').trim()
  if (!uf) {
    erros.autor_uf = 'Informe a UF'
  } else if (!/^[A-Za-z]{2}$/.test(uf)) {
    erros.autor_uf = 'UF inválida'
  }
  if (!(form.subsecao_judiciaria || form.subsecao || '').trim()) {
    erros.subsecao_judiciaria =
      'Informe a subseção judiciária competente para este município.'
  }
  return erros
}

/**
 * Ordem de prioridade dos erros (= ordem do formulário).
 * Garante que o toast cite o mesmo campo que é rolado/destacado.
 */
const ORDEM_ERROS_SM: (keyof ErrosFormSm)[] = [
  'nome',
  'cpf',
  'data_nascimento',
  'estado_civil',
  'profissao',
  'sexo_parte_autora',
  'autor_logradouro',
  'autor_municipio',
  'autor_uf',
  'subsecao_judiciaria',
  'periodo_segurado',
  'afastamento_gestacao',
  'trabalho_fora_atividade_rural',
  'nome_crianca',
  'cpf_crianca',
  'data_nascimento_crianca',
  'data_requerimento',
  'data_indeferimento',
  'nb',
]

export function validarFormularioSm(
  form: Record<string, string>,
  opts?: { rural?: boolean; agentType?: string },
): ErrosFormSm {
  const erros: ErrosFormSm = {}

  // Parte autora primeiro (ordem do formulário), depois criança/datas do benefício.
  if (opts?.rural) {
    if (!(form.nome || '').trim()) {
      erros.nome = 'Informe o nome completo'
    }

    const eCpf = validarCpf(form.cpf || '', { obrigatorio: true })
    if (eCpf) erros.cpf = eCpf

    const eNascAutora = validarDataPeticao(
      form.data_nascimento || form.birth_date || '',
      true,
    )
    if (eNascAutora) erros.data_nascimento = eNascAutora

    const eCivil = validarEstadoCivil(form.estado_civil || '')
    if (eCivil) erros.estado_civil = eCivil

    const prof = (
      form.profession ||
      form.profissao ||
      form.atividade ||
      form.ocupacao ||
      ''
    ).trim()
    if (!prof) erros.profissao = 'Informe a profissão / tipo de atividade'

    Object.assign(erros, validarEnderecoAutorSmRural(form))
  }

  const sexoRaw =
    form.sexo_parte_autora || form.sexo_autor || form.sexo || ''
  const agentSm = opts?.agentType || 'salario-maternidade-rural'
  const eSmSexo = validarSexoBeneficiariaSmParto({
    agentType: agentSm,
    sexoRaw,
    tipoCaso: tipoCasoSmFromForm(form),
  })
  if (eSmSexo) {
    erros.sexo_parte_autora = eSmSexo
  } else {
    const eSexo = validarSexoParteAutora(sexoRaw)
    if (eSexo) erros.sexo_parte_autora = eSexo
  }

  const ePer = validarPeriodoSegurado(form.periodo_segurado || '')
  if (ePer) erros.periodo_segurado = ePer

  if (opts?.rural) {
    const eAfast = validarAfastamentoGestacao(lerAfastamentoGestacao(form))
    if (eAfast) erros.afastamento_gestacao = eAfast

    const eFora = validarTrabalhoForaAtividadeRural(
      lerTrabalhoForaAtividadeRural(form),
    )
    if (eFora) erros.trabalho_fora_atividade_rural = eFora
  }

  const eNome = validarNomeCrianca(form.nome_crianca || '')
  if (eNome) erros.nome_crianca = eNome

  if (opts?.rural) {
    const eCpfCrianca = validarCpf(form.cpf_crianca || '', { obrigatorio: false })
    if (eCpfCrianca) erros.cpf_crianca = eCpfCrianca
  }

  const eNasc = validarDataPeticao(form.data_nascimento_crianca || '', true)
  if (eNasc) erros.data_nascimento_crianca = eNasc

  const eReq = validarDataPeticao(form.data_requerimento || '', true)
  if (eReq) erros.data_requerimento = eReq

  const eInd = validarDataPeticao(form.data_indeferimento || '', true)
  if (eInd) erros.data_indeferimento = eInd

  const eNb = validarNb(form.nb || '')
  if (eNb) erros.nb = eNb

  // Cruzamentos de datas (só se as individuais passaram)
  const nasc = parseDataLocal(form.data_nascimento_crianca || '')
  const req = parseDataLocal(form.data_requerimento || '')
  const ind = parseDataLocal(form.data_indeferimento || '')

  if (nasc && req && !erros.data_requerimento && !erros.data_nascimento_crianca) {
    const minReq = subtrairDias(nasc, 28)
    if (inicioDoDia(req) < inicioDoDia(minReq)) {
      erros.data_requerimento =
        'Requerimento não pode ser anterior a 28 dias antes do nascimento'
    }
  }

  if (req && ind && !erros.data_requerimento && !erros.data_indeferimento) {
    if (inicioDoDia(ind) < inicioDoDia(req)) {
      erros.data_indeferimento =
        'Indeferimento não pode ser anterior ao requerimento'
    }
  }

  return erros
}

/** Primeira chave com erro, na ordem do formulário (para toast + scroll). */
export function primeiroErroFormSm(erros: ErrosFormSm): string {
  for (const k of ORDEM_ERROS_SM) {
    if (erros[k]) return k
  }
  const keys = Object.keys(erros).filter((k) => erros[k as keyof ErrosFormSm])
  return keys[0] || ''
}

export function formSmTemErros(erros: ErrosFormSm): boolean {
  return Object.keys(erros).length > 0
}

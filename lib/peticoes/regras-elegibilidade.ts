/**
 * Motor de regras de elegibilidade de petições (dados + avaliação).
 * Bloqueios = só regras objetivas (ou jurídicas com validado_por_fernando=true e tipo bloqueio).
 * Jurídicas não validadas = aviso + "Gerar mesmo assim".
 * Não inventar conteúdo jurídico; fontes e flags ficam nos dados.
 */

import {
  isAgenteSalarioMaternidade,
  isAgenteSmRural,
} from '@/lib/agentes/catalogo'
import {
  sexoBeneficiariaSmDeForm,
  sexoEfetivoBeneficiariaSm,
  tipoCasoSmFromForm,
  validarSexoBeneficiariaSmParto,
} from '@/lib/agentes/salario-maternidade-sexo'
import { validarEmail } from '@/lib/validar-email'
import {
  parseDataLocal,
  validarCpf,
} from '@/lib/validar-form-peticao'

export type TipoRegra = 'bloqueio' | 'aviso'

export type ClienteRegrasPeticao = {
  name?: string | null
  cpf?: string | null
  birth_date?: string | null
  data_nascimento?: string | null
  sexo?: string | null
  email?: string | null
  cep?: string | null
  state?: string | null
  uf?: string | null
}

export type ProblemaRegra = {
  id: string
  tipo: TipoRegra
  objetiva: boolean
  campo: string
  mensagem: string
  fonte: string
  validado_por_fernando: boolean
}

export type RegraElegibilidade = {
  id: string
  agent_types: string[] | '*'
  tipo: TipoRegra
  objetiva: boolean
  campos: string[]
  mensagem: string
  fonte: string
  validado_por_fernando: boolean
  avaliar: (
    form: Record<string, string>,
    cliente: ClienteRegrasPeticao | null | undefined,
    agentType: string,
  ) => string | null
}

const TODOS: '*' = '*'

function str(v: unknown): string {
  return String(v ?? '').trim()
}

function formStr(form: Record<string, string>, ...keys: string[]): string {
  for (const k of keys) {
    const v = str(form[k])
    if (v) return v
  }
  return ''
}

function sexoNorm(raw: string): 'masculino' | 'feminino' | '' {
  const s = raw.trim().toLowerCase()
  if (s === 'masculino' || s === 'm' || s === 'male' || s === 'homem') return 'masculino'
  if (s === 'feminino' || s === 'f' || s === 'female' || s === 'mulher') return 'feminino'
  return ''
}

function inicioDoDia(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function hoje(): Date {
  return inicioDoDia(new Date())
}

function idadeEmAnos(nasc: Date, ref: Date = hoje()): number {
  let idade = ref.getFullYear() - nasc.getFullYear()
  const m = ref.getMonth() - nasc.getMonth()
  if (m < 0 || (m === 0 && ref.getDate() < nasc.getDate())) idade -= 1
  return idade
}

function lerDataForm(
  form: Record<string, string>,
  ...keys: string[]
): Date | null {
  const raw = formStr(form, ...keys)
  if (!raw) return null
  return parseDataLocal(raw)
}

function lerNascimento(
  form: Record<string, string>,
  cliente?: ClienteRegrasPeticao | null,
): Date | null {
  const doForm = lerDataForm(form, 'data_nascimento', 'birth_date')
  if (doForm) return doForm
  const doCli = str(cliente?.birth_date || cliente?.data_nascimento || '')
  return doCli ? parseDataLocal(doCli) : null
}

function lerSexo(
  form: Record<string, string>,
  cliente?: ClienteRegrasPeticao | null,
): 'masculino' | 'feminino' | '' {
  return (
    sexoNorm(formStr(form, 'sexo_parte_autora', 'sexo_autor', 'sexo')) ||
    sexoNorm(str(cliente?.sexo || ''))
  )
}

function lerCpf(
  form: Record<string, string>,
  cliente?: ClienteRegrasPeticao | null,
): string {
  return formStr(form, 'cpf') || str(cliente?.cpf || '')
}

function matchAgent(rule: RegraElegibilidade, agentType: string): boolean {
  if (rule.agent_types === '*') return true
  return rule.agent_types.some(
    (k) => k === agentType || (k.endsWith('*') && agentType.startsWith(k.slice(0, -1))),
  )
}

function parsePeriodoInicioFim(raw: string): { inicio: Date | null; fim: Date | null } {
  const v = raw.trim()
  if (!v) return { inicio: null, fim: null }
  // Aceita "DD/MM/AAAA a DD/MM/AAAA", "YYYY-MM-DD até YYYY-MM-DD", "01/2018 a 12/2020"
  const br = v.match(
    /(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{4})\s*(?:a|até|ate|-|–|—)\s*(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{4}|atual(?:mente)?)/i,
  )
  if (!br) return { inicio: null, fim: null }
  const parseParte = (p: string): Date | null => {
    if (/^atual/i.test(p)) return hoje()
    if (/^\d{1,2}\/\d{4}$/.test(p)) {
      const [mm, yyyy] = p.split('/')
      return parseDataLocal(`01/${mm}/${yyyy}`)
    }
    return parseDataLocal(p)
  }
  return { inicio: parseParte(br[1]), fim: parseParte(br[2]) }
}

/**
 * Lista de regras em dados. Ordem: SEXO-SM primeiro (pedido da tarefa).
 */
export const REGRAS_ELEGIBILIDADE: RegraElegibilidade[] = [
  {
    id: 'sm-sexo-beneficiaria-feminina',
    agent_types: [
      'salario-maternidade-rural',
      'salario-maternidade-ci',
      'salario-maternidade-facultativa',
      'salario-maternidade-clt',
    ],
    tipo: 'bloqueio',
    objetiva: true,
    campos: ['sexo_parte_autora'],
    mensagem:
      'Salário-maternidade por parto: beneficiária do sexo feminino (exceção 71-A/71-B desligada).',
    fonte: 'art. 71 da Lei nº 8.213/1991 — ver lib/agentes/salario-maternidade-sexo.ts',
    validado_por_fernando: false,
    avaliar(form, cliente, agentType) {
      const sexoEfetivo = sexoEfetivoBeneficiariaSm({
        sexoForm: sexoBeneficiariaSmDeForm(form),
        sexoClienteCadastro: cliente?.sexo,
      })
      return validarSexoBeneficiariaSmParto({
        agentType,
        sexoRaw: sexoEfetivo,
        tipoCaso: tipoCasoSmFromForm(form),
      })
    },
  },
  {
    id: 'cpf-invalido',
    agent_types: TODOS,
    tipo: 'bloqueio',
    objetiva: true,
    campos: ['cpf'],
    mensagem: 'CPF inválido (dígito verificador ou sequência repetida).',
    fonte: 'Receita Federal — dígito verificador do CPF',
    validado_por_fernando: false,
    avaliar(form, cliente, agentType) {
      const cpf = lerCpf(form, cliente)
      const smRural = isAgenteSmRural(agentType)
      if (!cpf) {
        if (smRural || isAgenteSalarioMaternidade(agentType)) {
          return 'Informe um CPF válido da parte autora.'
        }
        return null
      }
      return validarCpf(cpf, { obrigatorio: true })
    },
  },
  {
    id: 'email-invalido',
    agent_types: TODOS,
    tipo: 'bloqueio',
    objetiva: true,
    campos: ['email'],
    mensagem: 'E-mail inválido.',
    fonte: 'Formato de e-mail',
    validado_por_fernando: false,
    avaliar(form, cliente) {
      const email = formStr(form, 'email') || str(cliente?.email || '')
      if (!email) return null
      const r = validarEmail(email)
      return r.valido ? null : r.erro
    },
  },
  {
    id: 'nascimento-futuro',
    agent_types: TODOS,
    tipo: 'bloqueio',
    objetiva: true,
    campos: ['data_nascimento'],
    mensagem: 'Data de nascimento não pode ser futura.',
    fonte: 'Consistência temporal',
    validado_por_fernando: false,
    avaliar(form, cliente) {
      const nasc = lerNascimento(form, cliente)
      if (!nasc) return null
      if (inicioDoDia(nasc) > hoje()) return 'Data de nascimento não pode ser futura.'
      return null
    },
  },
  {
    id: 'der-futura',
    agent_types: TODOS,
    tipo: 'bloqueio',
    objetiva: true,
    campos: ['data_requerimento', 'der'],
    mensagem: 'DER/requerimento não pode ser posterior a hoje.',
    fonte: 'Consistência temporal',
    validado_por_fernando: false,
    avaliar(form) {
      const der = lerDataForm(form, 'data_requerimento', 'der', 'data_der')
      if (!der) return null
      if (inicioDoDia(der) > hoje()) {
        return 'Data do requerimento (DER) não pode ser futura.'
      }
      return null
    },
  },
  {
    id: 'der-antes-nascimento',
    agent_types: TODOS,
    tipo: 'bloqueio',
    objetiva: true,
    campos: ['data_requerimento', 'data_nascimento'],
    mensagem: 'DER/DIB não pode ser anterior ao nascimento da parte autora.',
    fonte: 'Consistência temporal',
    validado_por_fernando: false,
    avaliar(form, cliente) {
      const nasc = lerNascimento(form, cliente)
      const der = lerDataForm(
        form,
        'data_requerimento',
        'der',
        'data_der',
        'dib',
        'data_dib',
      )
      if (!nasc || !der) return null
      if (inicioDoDia(der) < inicioDoDia(nasc)) {
        return 'DER/DIB não pode ser anterior à data de nascimento.'
      }
      return null
    },
  },
  {
    id: 'data-fato-futura',
    agent_types: TODOS,
    tipo: 'bloqueio',
    objetiva: true,
    campos: [
      'data_nascimento_crianca',
      'data_parto',
      'data_obito',
      'data_prisao',
      'data_inicio_incapacidade',
      'dii',
    ],
    mensagem: 'Data do fato (parto/óbito/prisão/DII) não pode ser futura.',
    fonte: 'Consistência temporal',
    validado_por_fernando: false,
    avaliar(form) {
      const campos: { key: string; label: string }[] = [
        { key: 'data_nascimento_crianca', label: 'nascimento da criança' },
        { key: 'data_parto', label: 'parto/adoção' },
        { key: 'data_obito', label: 'óbito' },
        { key: 'data_prisao', label: 'prisão' },
        { key: 'data_inicio_incapacidade', label: 'início da incapacidade (DII)' },
        { key: 'dii', label: 'DII' },
        { key: 'data_indeferimento', label: 'indeferimento' },
      ]
      for (const c of campos) {
        const d = lerDataForm(form, c.key)
        if (d && inicioDoDia(d) > hoje()) {
          return `Data do ${c.label} não pode ser futura.`
        }
      }
      return null
    },
  },
  {
    id: 'fato-antes-nascimento-autor',
    agent_types: TODOS,
    tipo: 'bloqueio',
    objetiva: true,
    campos: ['data_parto', 'data_obito', 'data_prisao', 'dii'],
    mensagem: 'Data do fato não pode ser anterior ao nascimento da parte autora.',
    fonte: 'Consistência temporal',
    validado_por_fernando: false,
    avaliar(form, cliente) {
      const nasc = lerNascimento(form, cliente)
      if (!nasc) return null
      const fatos = [
        formStr(form, 'data_parto', 'data_nascimento_crianca'),
        formStr(form, 'data_obito'),
        formStr(form, 'data_prisao'),
        formStr(form, 'data_inicio_incapacidade', 'dii'),
      ]
      for (const raw of fatos) {
        const d = raw ? parseDataLocal(raw) : null
        if (d && inicioDoDia(d) < inicioDoDia(nasc)) {
          return 'Data do fato não pode ser anterior ao nascimento da parte autora.'
        }
      }
      return null
    },
  },
  {
    id: 'periodo-fim-antes-inicio',
    agent_types: TODOS,
    tipo: 'bloqueio',
    objetiva: true,
    campos: ['periodo_segurado', 'periodo_inicio', 'periodo_fim'],
    mensagem: 'Período de atividade: fim não pode ser anterior ao início.',
    fonte: 'Consistência temporal',
    validado_por_fernando: false,
    avaliar(form) {
      const ini = lerDataForm(form, 'periodo_inicio', 'inicio_atividade', 'data_inicio')
      const fim = lerDataForm(form, 'periodo_fim', 'fim_atividade', 'data_fim')
      if (ini && fim && inicioDoDia(fim) < inicioDoDia(ini)) {
        return 'Data fim do período não pode ser anterior à data início.'
      }
      const periodo = formStr(
        form,
        'periodo_segurado',
        'periodo_segurado_especial',
        'periodo_atividade',
      )
      const parsed = parsePeriodoInicioFim(periodo)
      if (
        parsed.inicio &&
        parsed.fim &&
        inicioDoDia(parsed.fim) < inicioDoDia(parsed.inicio)
      ) {
        return 'Período de atividade: fim não pode ser anterior ao início.'
      }
      return null
    },
  },
  {
    id: 'indeferimento-antes-requerimento',
    agent_types: TODOS,
    tipo: 'bloqueio',
    objetiva: true,
    campos: ['data_indeferimento', 'data_requerimento'],
    mensagem: 'Indeferimento não pode ser anterior ao requerimento.',
    fonte: 'Consistência temporal',
    validado_por_fernando: false,
    avaliar(form) {
      const req = lerDataForm(form, 'data_requerimento', 'der')
      const ind = lerDataForm(form, 'data_indeferimento')
      if (req && ind && inicioDoDia(ind) < inicioDoDia(req)) {
        return 'Indeferimento não pode ser anterior ao requerimento.'
      }
      return null
    },
  },
  {
    id: 'sm-data-parto-obrigatoria',
    agent_types: [
      'salario-maternidade-rural',
      'salario-maternidade-ci',
      'salario-maternidade-facultativa',
      'salario-maternidade-clt',
    ],
    tipo: 'bloqueio',
    objetiva: true,
    campos: ['data_nascimento_crianca', 'data_parto'],
    mensagem: 'Informe a data do parto/nascimento/adoção (não futura).',
    fonte: 'art. 71 da Lei nº 8.213/1991 — fato gerador',
    validado_por_fernando: false,
    avaliar(form) {
      const raw = formStr(form, 'data_nascimento_crianca', 'data_parto', 'data_adocao')
      if (!raw) return 'Informe a data do parto, adoção ou nascimento da criança.'
      const d = parseDataLocal(raw)
      if (!d) return 'Data do parto/nascimento inválida.'
      if (inicioDoDia(d) > hoje()) return 'Data do parto/nascimento não pode ser futura.'
      return null
    },
  },
  {
    id: 'pensao-obito-obrigatorio',
    agent_types: ['pensao-morte-rural', 'pensao-morte-urbano'],
    tipo: 'bloqueio',
    objetiva: true,
    campos: ['data_obito'],
    mensagem: 'Informe a data do óbito do instituidor.',
    fonte: 'art. 74 da Lei nº 8.213/1991 — fato gerador',
    validado_por_fernando: false,
    avaliar(form) {
      const raw = formStr(form, 'data_obito', 'data_falecimento', 'obito')
      if (!raw) {
        // Só bloqueia se o formulário já trouxe algum campo de pensão preenchido
        // ou se explicitamente há tentativa com form parcial — exigência quando agent é pensão
        // e usuário tentou gerar: exigir óbito.
        return 'Informe a data do óbito do instituidor.'
      }
      const d = parseDataLocal(raw)
      if (!d) return 'Data do óbito inválida.'
      if (inicioDoDia(d) > hoje()) return 'Data do óbito não pode ser futura.'
      return null
    },
  },
  {
    id: 'incapacidade-dii-obrigatoria',
    agent_types: ['auxilio-incapacidade', 'apos-invalidez'],
    tipo: 'bloqueio',
    objetiva: true,
    campos: ['dii', 'data_inicio_incapacidade'],
    mensagem: 'Informe a data de início da incapacidade (DII).',
    fonte: 'Fato gerador — incapacidade',
    validado_por_fernando: false,
    avaliar(form) {
      const raw = formStr(form, 'dii', 'data_inicio_incapacidade', 'data_dii')
      if (!raw) return 'Informe a data de início da incapacidade (DII).'
      const d = parseDataLocal(raw)
      if (!d) return 'DII inválida.'
      if (inicioDoDia(d) > hoje()) return 'DII não pode ser futura.'
      return null
    },
  },
  {
    id: 'dependente-nascido-apos-obito',
    agent_types: ['pensao-morte-rural', 'pensao-morte-urbano'],
    tipo: 'bloqueio',
    objetiva: true,
    campos: ['data_nascimento_dependente', 'data_obito'],
    mensagem: 'Dependente não pode ter nascido depois do óbito sem revisão.',
    fonte: 'Consistência temporal — pensão por morte',
    validado_por_fernando: false,
    avaliar(form, cliente) {
      const obito = lerDataForm(form, 'data_obito', 'data_falecimento')
      const nascDep = lerDataForm(
        form,
        'data_nascimento_dependente',
        'nascimento_dependente',
      )
      // Se o dependente é a própria parte autora
      const nascAutor = nascDep || lerNascimento(form, cliente)
      if (!obito || !nascAutor) return null
      // Filho concebido: nascimento até ~9 meses após óbito é possível — isso é jurídico.
      // Objetivo: bloquear só se nascimento > 300 dias após óbito? Ou aviso?
      // Tarefa: "não permitir dependente nascido depois do evento sem aviso" → aviso jurídico abaixo;
      // aqui bloqueio só se nasc. do dependente informado for > óbito + 300d (objetivo absurdo).
      const limite = new Date(obito)
      limite.setDate(limite.getDate() + 300)
      if (inicioDoDia(nascAutor) > inicioDoDia(limite)) {
        return 'Data de nascimento do dependente é posterior ao óbito além do prazo plausível de concepção. Corrija as datas.'
      }
      return null
    },
  },

  // ——— Avisos jurídicos (não bloqueiam enquanto validado_por_fernando=false) ———
  {
    id: 'aviso-idade-apos-rural-mulher',
    agent_types: ['apos-idade-rural-mulher'],
    tipo: 'aviso',
    objetiva: false,
    campos: ['data_nascimento'],
    mensagem: 'Confira se a segurada tem 55 anos ou mais na DER (idade rural mulher).',
    fonte: 'art. 48, § 1º, da Lei nº 8.213/1991 — a validar',
    validado_por_fernando: false,
    avaliar(form, cliente) {
      const nasc = lerNascimento(form, cliente)
      const der = lerDataForm(form, 'data_requerimento', 'der') || hoje()
      if (!nasc) return null
      if (idadeEmAnos(nasc, der) < 55) {
        return 'Idade aparente abaixo de 55 anos na DER — confira antes de gerar (aposentadoria rural mulher).'
      }
      return null
    },
  },
  {
    id: 'aviso-idade-apos-rural-homem',
    agent_types: ['apos-idade-rural-homem'],
    tipo: 'aviso',
    objetiva: false,
    campos: ['data_nascimento'],
    mensagem: 'Confira se o segurado tem 60 anos ou mais na DER (idade rural homem).',
    fonte: 'art. 48, § 1º, da Lei nº 8.213/1991 — a validar',
    validado_por_fernando: false,
    avaliar(form, cliente) {
      const nasc = lerNascimento(form, cliente)
      const der = lerDataForm(form, 'data_requerimento', 'der') || hoje()
      if (!nasc) return null
      if (idadeEmAnos(nasc, der) < 60) {
        return 'Idade aparente abaixo de 60 anos na DER — confira antes de gerar (aposentadoria rural homem).'
      }
      return null
    },
  },
  {
    id: 'aviso-idade-apos-urbana',
    agent_types: ['apos-idade-urbana'],
    tipo: 'aviso',
    objetiva: false,
    campos: ['data_nascimento', 'sexo_parte_autora'],
    mensagem: 'Confira idade urbana (65H/62M) na DER.',
    fonte: 'EC 103/2019 — a validar pelo Fernando',
    validado_por_fernando: false,
    avaliar(form, cliente) {
      const nasc = lerNascimento(form, cliente)
      if (!nasc) return null
      const der = lerDataForm(form, 'data_requerimento', 'der') || hoje()
      const sexo = lerSexo(form, cliente)
      const idade = idadeEmAnos(nasc, der)
      if (sexo === 'feminino' && idade < 62) {
        return 'Idade aparente abaixo de 62 anos (mulher) na DER — confira regra de aposentadoria por idade urbana.'
      }
      if (sexo === 'masculino' && idade < 65) {
        return 'Idade aparente abaixo de 65 anos (homem) na DER — confira regra de aposentadoria por idade urbana.'
      }
      if (!sexo && idade < 62) {
        return 'Idade aparente abaixo de 62 anos na DER — informe o sexo e confira a regra (65H/62M).'
      }
      return null
    },
  },
  {
    id: 'aviso-idade-bpc-idoso',
    agent_types: ['bpc-idoso'],
    tipo: 'aviso',
    objetiva: false,
    campos: ['data_nascimento'],
    mensagem: 'BPC idoso: confira 65 anos ou mais.',
    fonte: 'art. 20 da Lei nº 8.742/1993 — a validar',
    validado_por_fernando: false,
    avaliar(form, cliente) {
      const nasc = lerNascimento(form, cliente)
      if (!nasc) return null
      const der = lerDataForm(form, 'data_requerimento', 'der') || hoje()
      if (idadeEmAnos(nasc, der) < 65) {
        return 'Idade aparente abaixo de 65 anos — confira elegibilidade do BPC idoso antes de gerar.'
      }
      return null
    },
  },
  {
    id: 'aviso-renda-bpc',
    agent_types: ['bpc-idoso', 'bpc-deficiencia'],
    tipo: 'aviso',
    objetiva: false,
    campos: ['renda_familiar', 'renda_per_capita', 'qtd_nucleo'],
    mensagem: 'Confira renda per capita do núcleo familiar (critério BPC).',
    fonte: 'art. 20 da Lei nº 8.742/1993 — critério a validar pelo Fernando',
    validado_por_fernando: false,
    avaliar(form) {
      const rendaPc = str(form.renda_per_capita || '')
      const rendaFam = str(form.renda_familiar || form.renda_familia || '')
      const qtd = Number(str(form.qtd_nucleo || form.nucleo_familiar || form.membros_familia || ''))
      let perCapita = Number(rendaPc.replace(/\./g, '').replace(',', '.'))
      if (!Number.isFinite(perCapita) || perCapita <= 0) {
        const fam = Number(rendaFam.replace(/\./g, '').replace(',', '.'))
        if (Number.isFinite(fam) && fam > 0 && Number.isFinite(qtd) && qtd > 0) {
          perCapita = fam / qtd
        } else {
          return null
        }
      }
      // Limiar ilustrativo ¼ SM — NÃO usar como bloqueio; Fernando valida o valor.
      const LIMIAR_AVISO = 379.5
      if (perCapita > LIMIAR_AVISO) {
        return `Renda per capita informada (≈ R$ ${perCapita.toFixed(2)}) parece acima do critério usual de BPC — confira antes de gerar (a validar pelo Fernando).`
      }
      return null
    },
  },
  {
    id: 'aviso-carencia-sm',
    agent_types: [
      'salario-maternidade-rural',
      'salario-maternidade-ci',
      'salario-maternidade-facultativa',
      'salario-maternidade-clt',
    ],
    tipo: 'aviso',
    objetiva: false,
    campos: ['periodo_segurado'],
    mensagem: 'Confira carência do salário-maternidade antes de gerar.',
    fonte: 'art. 25 / art. 71 da Lei nº 8.213/1991 — a validar',
    validado_por_fernando: false,
    avaliar(form, _c, agentType) {
      const periodo = formStr(form, 'periodo_segurado', 'periodo_segurado_especial')
      if (!periodo && isAgenteSmRural(agentType)) {
        return 'Período de atividade rural não informado — confira carência (10 meses) antes de gerar.'
      }
      if (!periodo && isAgenteSalarioMaternidade(agentType)) {
        return 'Período de contribuição/atividade não informado — confira carência do salário-maternidade.'
      }
      return null
    },
  },
  {
    id: 'aviso-dii-antes-filiacao',
    agent_types: ['auxilio-incapacidade', 'apos-invalidez'],
    tipo: 'aviso',
    objetiva: false,
    campos: ['dii', 'data_filiacao'],
    mensagem: 'DII anterior à filiação — confira qualidade de segurado.',
    fonte: 'Qualidade de segurado — a validar pelo Fernando',
    validado_por_fernando: false,
    avaliar(form) {
      const dii = lerDataForm(form, 'dii', 'data_inicio_incapacidade', 'data_dii')
      const fil = lerDataForm(form, 'data_filiacao', 'filiacao', 'inicio_vinculo')
      if (!dii || !fil) return null
      if (inicioDoDia(dii) < inicioDoDia(fil)) {
        return 'DII anterior à filiação informada — confira qualidade de segurado antes de gerar.'
      }
      return null
    },
  },
  {
    id: 'aviso-dependente-apos-obito',
    agent_types: ['pensao-morte-rural', 'pensao-morte-urbano'],
    tipo: 'aviso',
    objetiva: false,
    campos: ['data_nascimento', 'data_obito'],
    mensagem: 'Dependente nascido após o óbito — confira vínculo/concepção.',
    fonte: 'Pensão por morte — a validar',
    validado_por_fernando: false,
    avaliar(form, cliente) {
      const obito = lerDataForm(form, 'data_obito', 'data_falecimento')
      const nasc = lerDataForm(
        form,
        'data_nascimento_dependente',
        'nascimento_dependente',
      ) || lerNascimento(form, cliente)
      if (!obito || !nasc) return null
      if (inicioDoDia(nasc) > inicioDoDia(obito)) {
        return 'Nascimento do dependente é posterior ao óbito — confira vínculo (ex.: filho póstumo) antes de gerar.'
      }
      return null
    },
  },
  {
    id: 'aviso-cliente-menor',
    agent_types: TODOS,
    tipo: 'aviso',
    objetiva: false,
    campos: ['data_nascimento'],
    mensagem: 'Cliente menor de idade — confira representação / procuração a rogo.',
    fonte: 'Capacidade civil — a validar',
    validado_por_fernando: false,
    avaliar(form, cliente) {
      const nasc = lerNascimento(form, cliente)
      if (!nasc) return null
      if (idadeEmAnos(nasc) < 18) {
        return 'Cliente aparenta ser menor de 18 anos — confira representante legal / procuração a rogo antes de gerar.'
      }
      return null
    },
  },
  {
    id: 'aviso-vinculo-dependente-pensao',
    agent_types: ['pensao-morte-rural', 'pensao-morte-urbano'],
    tipo: 'aviso',
    objetiva: false,
    campos: ['vinculo_dependente', 'grau_parentesco'],
    mensagem: 'Informe e confira o vínculo do dependente com o instituidor.',
    fonte: 'art. 16 da Lei nº 8.213/1991 — a validar',
    validado_por_fernando: false,
    avaliar(form) {
      const vinculo = formStr(
        form,
        'vinculo_dependente',
        'grau_parentesco',
        'parentesco',
        'qualidade_dependente',
      )
      if (!vinculo) {
        return 'Vínculo do dependente não informado — confira classe de dependência antes de gerar.'
      }
      return null
    },
  },
]

export type ResultadoRegras = {
  bloqueios: ProblemaRegra[]
  avisos: ProblemaRegra[]
  /** Bloqueios que impedem gerar (objetivos, ou jurídicos validados como bloqueio). */
  impedeGerar: boolean
  resumo: string
}

function tipoEfetivo(regra: RegraElegibilidade): TipoRegra {
  if (regra.objetiva) return 'bloqueio'
  if (regra.validado_por_fernando && regra.tipo === 'bloqueio') return 'bloqueio'
  // Jurídica não validada: sempre aviso, mesmo se marcada bloqueio no dado
  if (!regra.validado_por_fernando && !regra.objetiva) return 'aviso'
  return regra.tipo
}

export function avaliarRegrasElegibilidade(
  agentType: string,
  form: Record<string, unknown> | null | undefined,
  cliente?: ClienteRegrasPeticao | null,
  opts?: { ignorarAvisos?: boolean },
): ResultadoRegras {
  const formStrMap: Record<string, string> = {}
  const src = form && typeof form === 'object' ? form : {}
  for (const [k, v] of Object.entries(src)) {
    if (v == null) continue
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      formStrMap[k] = String(v)
    }
  }

  const bloqueios: ProblemaRegra[] = []
  const avisos: ProblemaRegra[] = []

  for (const regra of REGRAS_ELEGIBILIDADE) {
    if (!matchAgent(regra, agentType)) continue
    const msg = regra.avaliar(formStrMap, cliente, agentType)
    if (!msg) continue
    const tipo = tipoEfetivo(regra)
    const problema: ProblemaRegra = {
      id: regra.id,
      tipo,
      objetiva: regra.objetiva,
      campo: regra.campos[0] || '',
      mensagem: msg,
      fonte: regra.fonte,
      validado_por_fernando: regra.validado_por_fernando,
    }
    if (tipo === 'bloqueio') bloqueios.push(problema)
    else avisos.push(problema)
  }

  void opts
  const impedeGerar = bloqueios.length > 0
  const partes: string[] = []
  if (bloqueios.length) {
    partes.push(
      `${bloqueios.length} ${bloqueios.length === 1 ? 'item' : 'itens'} para corrigir`,
    )
  }
  if (avisos.length) {
    partes.push(
      `${avisos.length} ${avisos.length === 1 ? 'aviso' : 'avisos'}`,
    )
  }
  return {
    bloqueios,
    avisos,
    impedeGerar,
    resumo: partes.join(', ') || '',
  }
}

/** Pode gerar? Bloqueios impedem; avisos só se não ignorados. */
export function podeGerarComRegras(
  resultado: ResultadoRegras,
  opts?: { ignorarAvisos?: boolean },
): boolean {
  if (resultado.bloqueios.length > 0) return false
  if (opts?.ignorarAvisos) return true
  return resultado.avisos.length === 0
}

/** Mapa campo → mensagem de bloqueio (para formulário / aria). */
export function errosPorCampoDeBloqueios(
  bloqueios: ProblemaRegra[],
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const b of bloqueios) {
    if (!b.campo) continue
    if (!out[b.campo]) out[b.campo] = b.mensagem
  }
  return out
}

export function primeiroCampoComErro(resultado: ResultadoRegras): string | null {
  const b = resultado.bloqueios[0]
  return b?.campo || resultado.avisos[0]?.campo || null
}

/** Payload JSON para resposta 422 da API. */
export function payload422Regras(resultado: ResultadoRegras): {
  error: string
  codigo: string
  bloqueios: ProblemaRegra[]
  avisos: ProblemaRegra[]
  resumo: string
} {
  return {
    error: 'regras_elegibilidade',
    codigo: resultado.impedeGerar ? 'bloqueio_elegibilidade' : 'aviso_elegibilidade',
    bloqueios: resultado.bloqueios,
    avisos: resultado.avisos,
    resumo: resultado.resumo,
  }
}

export function mensagemChatRegras(resultado: ResultadoRegras): string {
  const linhas: string[] = []
  if (resultado.bloqueios.length) {
    linhas.push('Não posso gerar ainda — corrija:')
    for (const b of resultado.bloqueios) {
      linhas.push(`• ${b.mensagem}`)
    }
  }
  if (resultado.avisos.length) {
    linhas.push(
      resultado.bloqueios.length
        ? 'Também há avisos para conferir:'
        : 'Antes de gerar, confira:',
    )
    for (const a of resultado.avisos) {
      linhas.push(`• ${a.mensagem}`)
    }
    if (!resultado.bloqueios.length) {
      linhas.push('Se quiser, peça para “gerar mesmo assim” após revisar.')
    }
  }
  return linhas.join('\n')
}

/** Contagem por tipo para relatório. */
export function resumoRegrasPorAgente(agentType: string): {
  bloqueio_objetivo: number
  aviso_juridico: number
} {
  let bloqueio_objetivo = 0
  let aviso_juridico = 0
  for (const r of REGRAS_ELEGIBILIDADE) {
    if (!matchAgent(r, agentType)) continue
    if (r.objetiva) bloqueio_objetivo += 1
    else aviso_juridico += 1
  }
  return { bloqueio_objetivo, aviso_juridico }
}

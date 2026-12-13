/**
 * Revisão pré-geração de petição: alertas com sugestão de correção.
 * Usado no chat IA Geral, formulário de agentes e modelos.
 */

import { buscarSubsecao } from '@/lib/jurisdicao/subsecoes'
import {
  avisoPrescricaoQuinquenal,
  parseDataLocal,
  validarCpf,
  validarFormularioSm,
  formSmTemErros,
  type ErrosFormSm,
} from '@/lib/validar-form-peticao'
import { isAgenteSalarioMaternidade, isAgenteSmRural } from '@/lib/agentes/catalogo'
import { secaoDoCampo, type PeticaoChatStepId } from '@/lib/agentes/peticao-chat-fluxo'
import { avaliarRegrasElegibilidade } from '@/lib/peticoes/regras-elegibilidade'

export type AlertaRevisao = {
  id: string
  campo: string
  label: string
  mensagem: string
  sugestao: string
  severidade: 'erro' | 'aviso'
  step: PeticaoChatStepId
}

const LABELS: Record<string, string> = {
  nome: 'Nome completo',
  cpf: 'CPF',
  data_nascimento: 'Data de nascimento',
  estado_civil: 'Estado civil',
  profissao: 'Profissão',
  sexo_parte_autora: 'Sexo',
  autor_logradouro: 'Logradouro',
  autor_municipio: 'Município',
  autor_uf: 'UF',
  subsecao_judiciaria: 'Subseção judiciária',
  periodo_segurado: 'Período de atividade rural',
  nome_crianca: 'Nome da criança',
  data_nascimento_crianca: 'Nascimento da criança',
  data_requerimento: 'Data do requerimento',
  data_indeferimento: 'Data do indeferimento',
  nb: 'NB',
  beneficio_profissao: 'Benefício × profissão',
}

function inicioDoDia(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

export function revisarDadosPeticao(
  form: Record<string, string>,
  agentKey?: string | null,
): AlertaRevisao[] {
  const alertas: AlertaRevisao[] = []
  const rural = agentKey ? isAgenteSmRural(agentKey) : false
  const sm = agentKey ? isAgenteSalarioMaternidade(agentKey) : false

  if (sm) {
    const erros = validarFormularioSm(form, { rural })
    if (formSmTemErros(erros)) {
      for (const [campo, msg] of Object.entries(erros) as [keyof ErrosFormSm, string][]) {
        if (!msg) continue
        alertas.push({
          id: `erro-${campo}`,
          campo: String(campo),
          label: LABELS[campo] || String(campo),
          mensagem: msg,
          sugestao: sugerirCorrecao(String(campo), msg, form),
          severidade: 'erro',
          step: secaoDoCampo(String(campo), agentKey || undefined),
        })
      }
    }
  } else {
    const eCpf = validarCpf(form.cpf || '', { obrigatorio: false })
    if (eCpf && (form.cpf || '').trim()) {
      alertas.push({
        id: 'erro-cpf',
        campo: 'cpf',
        label: 'CPF',
        mensagem: eCpf,
        sugestao: 'Confira os dígitos do CPF (máscara 000.000.000-00).',
        severidade: 'erro',
        step: 'cliente',
      })
    }
  }

  // Datas cruzadas (também para agentes não-SM)
  const req = parseDataLocal(form.data_requerimento || '')
  const ind = parseDataLocal(form.data_indeferimento || '')
  if (req && ind && inicioDoDia(ind) < inicioDoDia(req)) {
    if (!alertas.some((a) => a.campo === 'data_indeferimento')) {
      alertas.push({
        id: 'aviso-indeferimento-antes',
        campo: 'data_indeferimento',
        label: 'Data do indeferimento',
        mensagem: 'Indeferimento anterior ao requerimento',
        sugestao: 'Inverta ou corrija as datas de requerimento e indeferimento.',
        severidade: 'erro',
        step: secaoDoCampo('data_indeferimento', agentKey || undefined),
      })
    }
  }

  const avisoPresc = avisoPrescricaoQuinquenal(form.data_indeferimento || '')
  if (avisoPresc) {
    alertas.push({
      id: 'aviso-prescricao',
      campo: 'data_indeferimento',
      label: 'Prescrição quinquenal',
      mensagem: avisoPresc,
      sugestao: 'Confirme se ainda há parcelas exigíveis e registre ciência se for o caso.',
      severidade: 'aviso',
      step: secaoDoCampo('data_indeferimento', agentKey || undefined),
    })
  }

  // Subseção vs município
  const mun = (form.autor_municipio || '').trim()
  const uf = (form.autor_uf || '').trim().toUpperCase()
  const sub = (form.subsecao_judiciaria || '').trim()
  if (mun && uf) {
    const esperada = buscarSubsecao(mun, uf)
    if (esperada && sub && !iguaisFlex(sub, esperada)) {
      alertas.push({
        id: 'aviso-subsecao',
        campo: 'subsecao_judiciaria',
        label: 'Subseção judiciária',
        mensagem: `Município ${mun}/${uf} normalmente pertence à subseção ${esperada}.`,
        sugestao: `Corrigir para “${esperada}”.`,
        severidade: 'aviso',
        step: secaoDoCampo('subsecao_judiciaria', agentKey || undefined),
      })
    }
  }

  // Benefício × profissão (SM rural)
  if (rural) {
    const prof = (
      form.profession ||
      form.profissao ||
      form.atividade ||
      form.ocupacao ||
      ''
    )
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
    if (prof && /(medico|engenheiro|advogad|contador|empresario|ceo|programador)/.test(prof)) {
      alertas.push({
        id: 'aviso-beneficio-profissao',
        campo: 'profissao',
        label: 'Benefício × profissão',
        mensagem: `Profissão “${form.profissao || form.profession || form.atividade}” parece incompatível com salário-maternidade rural (segurada especial).`,
        sugestao: 'Confirme se a atividade é rural (agricultura, pesca, extrativismo) ou escolha outro agente.',
        severidade: 'aviso',
        step: secaoDoCampo('profissao', agentKey || undefined),
      })
    }
  }

  // Carência SM: filho nascido há pouco e sem período
  if (sm) {
    const nascCrianca = parseDataLocal(form.data_nascimento_crianca || '')
    const periodo = (form.periodo_segurado || '').trim()
    if (nascCrianca && !periodo && rural) {
      alertas.push({
        id: 'aviso-carencia',
        campo: 'periodo_segurado',
        label: 'Carência / atividade rural',
        mensagem: 'Período de atividade rural não informado — carência de 10 meses pode ficar sem lastro.',
        sugestao: 'Preencha o período de atividade rural (ex.: “Desde os 12 anos de idade”).',
        severidade: 'aviso',
        step: secaoDoCampo('periodo_segurado', agentKey || undefined),
      })
    }
  }

  // Motor unificado de elegibilidade (bloqueios + avisos jurídicos)
  if (agentKey) {
    const regras = avaliarRegrasElegibilidade(agentKey, form)
    for (const b of regras.bloqueios) {
      if (alertas.some((a) => a.id === b.id || a.campo === b.campo)) continue
      alertas.push({
        id: b.id,
        campo: b.campo,
        label: LABELS[b.campo] || b.campo || b.id,
        mensagem: b.mensagem,
        sugestao: b.fonte,
        severidade: 'erro',
        step: secaoDoCampo(b.campo, agentKey),
      })
    }
    for (const av of regras.avisos) {
      if (alertas.some((a) => a.id === av.id)) continue
      alertas.push({
        id: av.id,
        campo: av.campo,
        label: LABELS[av.campo] || av.campo || av.id,
        mensagem: av.mensagem,
        sugestao: 'Confira antes de gerar. Se estiver ciente, use “Gerar mesmo assim”.',
        severidade: 'aviso',
        step: secaoDoCampo(av.campo, agentKey),
      })
    }
  }

  return alertas
}

function iguaisFlex(a: string, b: string): boolean {
  const n = (s: string) =>
    s
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim()
  return n(a) === n(b) || n(a).includes(n(b)) || n(b).includes(n(a))
}

function sugerirCorrecao(campo: string, msg: string, form: Record<string, string>): string {
  if (campo === 'cpf') return 'Digite um CPF válido com 11 dígitos.'
  if (campo === 'data_indeferimento' && /anterior/.test(msg)) {
    return 'Ajuste para que o indeferimento seja igual ou posterior ao requerimento.'
  }
  if (campo === 'subsecao_judiciaria') {
    const esp = buscarSubsecao(form.autor_municipio || '', form.autor_uf || '')
    return esp ? `Usar subseção ${esp}.` : 'Informe a subseção correta para o município.'
  }
  if (campo === 'periodo_segurado') return 'Descreva o período com palavras (ex.: Desde os 12 anos).'
  return msg
}

export type CienciaAlerta = {
  userId: string
  userName?: string | null
  confirmedAt: string
  alertasIds: string[]
}

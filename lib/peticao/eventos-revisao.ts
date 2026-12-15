/**
 * Eventos da linha do tempo para a etapa "Revisar e confirmar".
 * Só inclui datas válidas; cada evento aponta ao campo do formulário.
 */

import { parseDataLocal } from '@/lib/validar-form-peticao'
import { sanitizarDataPeticao } from '@/lib/peticao-sm-rural'

export type EventoRevisao = {
  id: string
  titulo: string
  data: string
  /** Chave data-field / form para Editar → foco. */
  campo: string
}

function dataValida(raw: string): string | null {
  const s = String(raw || '').trim()
  if (!s) return null
  const d = parseDataLocal(s)
  if (!d || Number.isNaN(d.getTime())) return null
  return sanitizarDataPeticao(s)
}

/** SM rural / SM: atividade, parto, DER, indeferimento, recurso. */
export function eventosRevisaoSmRural(
  form: Record<string, string>,
): EventoRevisao[] {
  const out: EventoRevisao[] = []

  const periodo = String(form.periodo_segurado || '').trim()
  if (periodo) {
    const inicio =
      periodo.match(
        /\b(\d{1,2}\/\d{1,2}\/\d{4}|\d{1,2}\/\d{4}|(?:19|20)\d{2})\b/,
      )?.[1] || ''
    const dataFmt = inicio ? dataValida(inicio) || inicio : periodo.slice(0, 40)
    out.push({
      id: 'atividade-rural',
      titulo: 'Início da atividade rural',
      data: dataFmt,
      campo: 'periodo_segurado',
    })
  }

  const parto = dataValida(form.data_nascimento_crianca || '')
  if (parto) {
    out.push({
      id: 'parto',
      titulo: 'Nascimento / parto',
      data: parto,
      campo: 'data_nascimento_crianca',
    })
  }

  const der = dataValida(form.data_requerimento || '')
  if (der) {
    out.push({
      id: 'der',
      titulo: 'DER / requerimento',
      data: der,
      campo: 'data_requerimento',
    })
  }

  const ind = dataValida(form.data_indeferimento || '')
  if (ind) {
    out.push({
      id: 'indeferimento',
      titulo: 'Indeferimento',
      data: ind,
      campo: 'data_indeferimento',
    })
  }

  const recurso = dataValida(
    form.data_recurso || form.data_recurso_administrativo || '',
  )
  if (recurso) {
    out.push({
      id: 'recurso',
      titulo: 'Recurso',
      data: recurso,
      campo: form.data_recurso ? 'data_recurso' : 'data_recurso_administrativo',
    })
  }

  return out
}

/** Seguro-Defeso: início defeso (se houver), DER, indeferimento, recurso. */
export function eventosRevisaoSeguroDefeso(
  form: Record<string, string>,
): EventoRevisao[] {
  const out: EventoRevisao[] = []

  const inicioDefeso = dataValida(
    form.data_inicio_defeso || form.inicio_defeso || '',
  )
  if (inicioDefeso) {
    out.push({
      id: 'inicio-defeso',
      titulo: 'Início do defeso',
      data: inicioDefeso,
      campo: form.data_inicio_defeso ? 'data_inicio_defeso' : 'inicio_defeso',
    })
  }

  const der = dataValida(form.der || form.data_requerimento || '')
  if (der) {
    out.push({
      id: 'der',
      titulo: 'DER / requerimento',
      data: der,
      campo: form.der ? 'der' : 'data_requerimento',
    })
  }

  const ind = dataValida(form.data_indeferimento || '')
  if (ind) {
    out.push({
      id: 'indeferimento',
      titulo: 'Indeferimento',
      data: ind,
      campo: 'data_indeferimento',
    })
  }

  const recurso = dataValida(form.data_recurso || '')
  if (recurso) {
    out.push({
      id: 'recurso',
      titulo: 'Recurso',
      data: recurso,
      campo: 'data_recurso',
    })
  }

  return out
}

/** Campos que, vazios ou com [colchetes], viram [COMPLETAR] na peça (aviso, sem bloquear). */
export function camposCompletarPendentesSm(
  form: Record<string, string>,
): { campo: string; label: string }[] {
  const candidatos: { campo: string; label: string }[] = [
    { campo: 'nb', label: 'NB (número do benefício)' },
    { campo: 'motivo_inss', label: 'Motivo do indeferimento' },
    { campo: 'cpf_crianca', label: 'CPF da criança' },
    { campo: 'sexo_crianca', label: 'Sexo da criança' },
    { campo: 'autor_cep', label: 'CEP' },
    { campo: 'subsecao_judiciaria', label: 'Subseção judiciária' },
    { campo: 'periodo_segurado', label: 'Período de atividade rural' },
    { campo: 'afastamento_gestacao', label: 'Afastamento na gestação' },
    { campo: 'trabalho_fora_atividade_rural', label: 'Trabalho fora da atividade rural' },
    { campo: 'forma_exercicio', label: 'Forma de trabalho' },
    { campo: 'contexto', label: 'Histórico / contexto' },
    { campo: 'extras', label: 'Instruções para a petição' },
  ]
  const out: { campo: string; label: string }[] = []
  for (const c of candidatos) {
    const v = String(form[c.campo] || '').trim()
    if (!v || /\[[^\]]+\]/.test(v)) {
      out.push(c)
    }
  }
  return out
}

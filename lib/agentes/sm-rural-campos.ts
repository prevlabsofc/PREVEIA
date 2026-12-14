/**
 * Campos da seção Atividade rural (SM rural JEF).
 * Chaves novas na escrita; chaves legadas só na leitura (rascunhos/docs antigos).
 */

export const CAMPO_AFASTAMENTO_GESTACAO = 'afastamento_gestacao'
export const CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL = 'trabalho_fora_atividade_rural'

/** Legado — não gravar; só ler. */
export const CAMPO_LEGADO_TEMPO_TRABALHO_PARTO = 'tempo_trabalho_parto'
/** Legado — não gravar; só ler. */
export const CAMPO_LEGADO_LOCAL_ATIVIDADE = 'local_atividade'

export const LABEL_AFASTAMENTO_GESTACAO =
  'Afastou do trabalho durante a gestação quando e por quê?'
export const LABEL_TRABALHO_FORA_ATIVIDADE_RURAL =
  'Trabalhou fora da atividade rural? Qual período e em quê?'

export const PLACEHOLDER_AFASTAMENTO_GESTACAO =
  'Ex.: a partir de 05/2025, por orientação médica'
export const PLACEHOLDER_TRABALHO_FORA_ATIVIDADE_RURAL =
  'Ex.: sim, de 04/2023 a 12/2025, como auxiliar de serviços'

const PENDENTE_FERNANDO =
  '[PENDENTE – definir com o Fernando como as respostas de "afastamento na gestação" e "trabalho fora da atividade rural" entram no texto da petição]'

export const PENDENTE_AFASTAMENTO_GESTACAO_PETICAO = PENDENTE_FERNANDO
export const PENDENTE_TRABALHO_FORA_PETICAO = PENDENTE_FERNANDO

function str(v: unknown): string {
  return String(v ?? '').trim()
}

function temChave(form: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(form, key)
}

/**
 * Valor efetivo: chave nova se existir no objeto (mesmo vazia);
 * senão legado (rascunhos antigos).
 */
function lerNovoOuLegado(
  form: Record<string, unknown> | null | undefined,
  novo: string,
  legado: string,
): string {
  if (!form || typeof form !== 'object') return ''
  if (temChave(form, novo)) return str(form[novo])
  return str(form[legado])
}

/** Valor efetivo do afastamento (novo ou legado). */
export function lerAfastamentoGestacao(
  form: Record<string, unknown> | null | undefined,
): string {
  return lerNovoOuLegado(
    form,
    CAMPO_AFASTAMENTO_GESTACAO,
    CAMPO_LEGADO_TEMPO_TRABALHO_PARTO,
  )
}

/** Valor efetivo de trabalho fora (novo ou legado local_atividade). */
export function lerTrabalhoForaAtividadeRural(
  form: Record<string, unknown> | null | undefined,
): string {
  return lerNovoOuLegado(
    form,
    CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL,
    CAMPO_LEGADO_LOCAL_ATIVIDADE,
  )
}

export function validarAfastamentoGestacao(valor: string): string | null {
  if (!str(valor)) {
    return 'Informe se afastou do trabalho durante a gestação, quando e por quê'
  }
  return null
}

export function validarTrabalhoForaAtividadeRural(valor: string): string | null {
  if (!str(valor)) {
    return 'Informe se trabalhou fora da atividade rural, o período e em quê'
  }
  return null
}

/**
 * Garante chaves novas a partir de legadas (sem apagar as antigas).
 * Útil ao carregar rascunho / enviar DADOS DO CASO à IA.
 */
export function normalizarCamposSmRuralLegados(
  form: Record<string, unknown>,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...form }
  const afast = lerAfastamentoGestacao(next)
  const fora = lerTrabalhoForaAtividadeRural(next)
  if (afast && !str(next[CAMPO_AFASTAMENTO_GESTACAO])) {
    next[CAMPO_AFASTAMENTO_GESTACAO] = afast
  }
  if (fora && !str(next[CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL])) {
    next[CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL] = fora
  }
  return next
}

/**
 * Regras de sexo/gênero da beneficiária em petições de salário-maternidade (parto).
 */

import { isAgenteSalarioMaternidade } from '@/lib/agentes/catalogo'

// TODO-FERNANDO: validar se liberamos para (a) adoção/guarda judicial (art. 71-A Lei 8.213/91) e (b) óbito da genitora, cônjuge/companheiro sobrevivente (art. 71-B). Se sim, criar tipos de caso próprios e liberar aqui.
export const SM_PERMITE_MASCULINO_CASOS: readonly string[] = []

export const MSG_AJUDA_SEXO_SM_PARTO =
  'Salário-maternidade, no parto, é concedido à segurada gestante.'

export const MSG_BLOQUEIO_SEXO_MASCULINO_SM =
  'Este cliente está cadastrado como sexo masculino. O salário-maternidade por parto é da segurada. Confira o cadastro ou use o tipo de caso correto.'

export const MSG_SEXO_VAZIO_SM =
  'Informe o sexo da beneficiária (feminino) antes de gerar a petição.'

export function normalizarSexoCadastro(
  sexoRaw?: string | null,
): 'masculino' | 'feminino' | '' {
  const s = String(sexoRaw || '')
    .trim()
    .toLowerCase()
  if (!s) return ''
  if (s === 'm' || s === 'male' || s === 'homem' || s === 'masculino') {
    return 'masculino'
  }
  if (s === 'f' || s === 'female' || s === 'mulher' || s === 'feminino') {
    return 'feminino'
  }
  return ''
}

export function sexoBeneficiariaSmDeForm(
  form: Record<string, unknown> | null | undefined,
): string {
  const f = form && typeof form === 'object' ? form : {}
  return String(
    f.sexo_parte_autora || f.sexo_autor || f.sexo || '',
  ).trim()
}

export function tipoCasoSmFromForm(
  form: Record<string, unknown> | null | undefined,
): string {
  const f = form && typeof form === 'object' ? form : {}
  return String(f.tipo_caso || f.tipoCaso || f.tipo_caso_sm || '').trim()
}

export function smPartoPermiteSexoMasculino(tipoCaso?: string | null): boolean {
  const t = String(tipoCaso || '').trim()
  return t.length > 0 && SM_PERMITE_MASCULINO_CASOS.includes(t)
}

export function clienteCadastradoSexoMasculino(
  sexoRaw?: string | null,
): boolean {
  return normalizarSexoCadastro(sexoRaw) === 'masculino'
}

/**
 * Valida sexo da beneficiária para SM (parto). Retorna mensagem de erro ou null.
 */
export function validarSexoBeneficiariaSmParto(opts: {
  agentType: string
  sexoRaw?: string | null
  tipoCaso?: string | null
}): string | null {
  if (!isAgenteSalarioMaternidade(opts.agentType)) return null
  if (smPartoPermiteSexoMasculino(opts.tipoCaso)) return null

  const sexo = normalizarSexoCadastro(opts.sexoRaw)
  if (!sexo) return MSG_SEXO_VAZIO_SM
  if (sexo === 'masculino') return MSG_BLOQUEIO_SEXO_MASCULINO_SM
  return null
}

/** Resolve sexo efetivo (formulário com fallback opcional no cadastro). */
export function sexoEfetivoBeneficiariaSm(opts: {
  sexoForm?: string | null
  sexoClienteCadastro?: string | null
}): string {
  const doForm = normalizarSexoCadastro(opts.sexoForm)
  if (doForm) return doForm
  return normalizarSexoCadastro(opts.sexoClienteCadastro)
}

export function geracaoSmBloqueadaPorSexo(opts: {
  agentType: string | null | undefined
  sexoForm?: string | null
  sexoClienteCadastro?: string | null
  tipoCaso?: string | null
}): boolean {
  if (!opts.agentType || !isAgenteSalarioMaternidade(opts.agentType)) {
    return false
  }
  const sexoEfetivo = sexoEfetivoBeneficiariaSm({
    sexoForm: opts.sexoForm,
    sexoClienteCadastro: opts.sexoClienteCadastro,
  })
  return (
    validarSexoBeneficiariaSmParto({
      agentType: opts.agentType,
      sexoRaw: sexoEfetivo,
      tipoCaso: opts.tipoCaso,
    }) !== null
  )
}
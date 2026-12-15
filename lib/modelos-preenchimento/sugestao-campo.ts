import {
  chaveEstadoSugestao,
  type EstadoSugestaoCampo,
} from '@/lib/agentes/sm-rural-campos'

export const PREFIXO_MODELO_TEXTO = '_modelo_texto:'

export function chaveModeloTextoCampo(campo: string): string {
  return `${PREFIXO_MODELO_TEXTO}${campo}`
}

/** Texto-sugestão efetivo: modelo de preenchimento ou fallback do schema. */
export function sugestaoEfetivaCampo(
  form: Record<string, string>,
  campo: string,
  fallbackSchema = '',
): string {
  const k = chaveModeloTextoCampo(campo)
  if (Object.prototype.hasOwnProperty.call(form, k)) {
    const v = form[k]
    if (v !== '') return v
  }
  return fallbackSchema
}

export function temSugestaoModeloOuSchema(
  form: Record<string, string>,
  campo: string,
  fallbackSchema = '',
): boolean {
  return Boolean(sugestaoEfetivaCampo(form, campo, fallbackSchema))
}

export function patchRestaurarSugestao(
  form: Record<string, string>,
  campo: string,
  texto: string,
): Record<string, string> {
  const intacta: EstadoSugestaoCampo = 'intacta'
  return {
    [campo]: texto,
    [chaveEstadoSugestao(campo)]: intacta,
  }
}
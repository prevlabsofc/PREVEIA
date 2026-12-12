import { useCallback, useRef, useState } from 'react'

/** Asterisco obrigatório antes do submit (discreto). */
export const FORM_ASTERISK_MUTED = '#9CA3AF'
/** Asterisco / borda após submit com campo vazio. */
export const FORM_ASTERISK_ERROR = '#EF4444'
export const FORM_ERROR_BORDER = `1px solid ${FORM_ASTERISK_ERROR}`
export const FORM_ERROR_MSG = 'Campo obrigatório'

export function isEmptyField(value: string | boolean | null | undefined): boolean {
  return typeof value === 'boolean' ? !value : !String(value ?? '').trim()
}

/**
 * Hook de validação de formulários com padrão "submit-first":
 * erros (borda vermelha + "Campo obrigatório") só aparecem após
 * o primeiro clique em Continuar/Salvar.
 *
 * Uso:
 *   const { submitted, setSubmitted, fieldRefs, trySubmit, hasError, asteriskColor } = useSubmitValidation()
 *
 *   // No click do botão:
 *   if (!trySubmit({ nome: form.nome, cpf: form.cpf })) return
 *
 *   // No JSX do campo:
 *   <label>Nome <span style={{ color: asteriskColor(form.nome) }}>*</span></label>
 *   <input ref={(el) => { fieldRefs.current.nome = el }} ... />
 *   {hasError(form.nome) && <p style={{ color: '#EF4444' }}>Campo obrigatório</p>}
 */
export function useSubmitValidation() {
  const [submitted, setSubmitted] = useState(false)
  const fieldRefs = useRef<Record<string, HTMLElement | null>>({})

  const focusField = useCallback((key: string) => {
    const el = fieldRefs.current[key]
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    if (typeof (el as HTMLInputElement).focus === 'function' && 'value' in el) {
      ;(el as HTMLElement).focus()
      return
    }
    const input = el.querySelector(
      'input, select, textarea, button, [tabindex]:not([tabindex="-1"])',
    ) as HTMLElement | null
    input?.focus?.()
  }, [])

  /**
   * Chama ao submeter o formulário.
   * Recebe um mapa { fieldKey → valorAtual }.
   * Seta submitted=true, rola + foca o primeiro campo vazio e retorna false se inválido.
   */
  const trySubmit = useCallback(
    (fields: Record<string, string | boolean | null | undefined>): boolean => {
      setSubmitted(true)
      const firstEmpty = Object.entries(fields).find(([, v]) => isEmptyField(v))
      if (firstEmpty) {
        focusField(firstEmpty[0])
        return false
      }
      return true
    },
    [focusField],
  )

  /** true quando o campo está vazio E o form já foi submetido. */
  const hasError = useCallback(
    (value: string | boolean | null | undefined): boolean => {
      if (!submitted) return false
      return isEmptyField(value)
    },
    [submitted],
  )

  /**
   * Cor do asterisco obrigatório:
   *  - antes do submit → cinza discreto (#9CA3AF)
   *  - após submit sem preencher → vermelho (#EF4444)
   */
  const asteriskColor = useCallback(
    (value: string | boolean | null | undefined): string =>
      hasError(value) ? FORM_ASTERISK_ERROR : FORM_ASTERISK_MUTED,
    [hasError],
  )

  return {
    submitted,
    setSubmitted,
    fieldRefs,
    trySubmit,
    hasError,
    asteriskColor,
    focusField,
  }
}

import 'server-only'

/**
 * Resumos de entrada sem dados sensíveis (CPF completo, laudos, etc.).
 */

const CPF_RE = /\b(\d{3})\.?\d{3}\.?\d{3}-?(\d{2})\b/g
const LAUDO_RE = /\b(laudo|cid[\s:-]*\d|crm[\s:-]*\d)\b/gi

export function mascararCpfNoTexto(texto: string): string {
  return String(texto || '').replace(CPF_RE, '***.***.***-$2')
}

export function resumirEntradaAcao(
  acao: string,
  input: Record<string, unknown>,
): string {
  const clone: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(input || {})) {
    const key = k.toLowerCase()
    if (
      key.includes('cpf') ||
      key.includes('laudo') ||
      key.includes('senha') ||
      key.includes('password') ||
      key.includes('token') ||
      key === 'form_data' ||
      key === 'rascunho' ||
      key.includes('entrevista') ||
      key.includes('endereco') ||
      key.includes('nome')
    ) {
      clone[k] = '[omitido]'
      continue
    }
    if (typeof v === 'string') {
      let s = mascararCpfNoTexto(v)
      if (s.length > 200) s = s.slice(0, 200) + '…'
      if (LAUDO_RE.test(s)) s = s.replace(LAUDO_RE, '[dado clínico omitido]')
      clone[k] = s
    } else if (v != null && typeof v === 'object') {
      clone[k] = '[objeto]'
    } else {
      clone[k] = v
    }
  }
  const json = JSON.stringify({ acao, ...clone })
  return json.length > 500 ? json.slice(0, 500) + '…' : json
}

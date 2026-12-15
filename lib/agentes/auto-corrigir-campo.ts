/**
 * Auto-correção leve no blur: ortografia/acentos comuns, CPF, espaços.
 * NUNCA altera fatos/datas/NB/nomes/citações.
 */

import { mascaraCPF } from '@/lib/validar-form-peticao'

/** Campos que nunca recebem correção semântica (só trim de espaços extremos no submit). */
const CAMPOS_PROTEGIDOS = new Set([
  'nome',
  'nome_crianca',
  'nb',
  'protocolo_recurso',
  'numero_recurso',
  'data_nascimento',
  'data_nascimento_crianca',
  'data_requerimento',
  'data_indeferimento',
  'data_recurso',
  'data_recurso_administrativo',
  'cpf',
  'cpf_crianca',
])

/** Correções de acento/ortografia comuns (palavra inteira, case-insensitive). */
const CORRECOES_PALAVRA: Array<[RegExp, string]> = [
  [/\bnao\b/gi, 'não'],
  [/\bvoce\b/gi, 'você'],
  [/\besta\b/gi, 'está'],
  [/\bate\b/gi, 'até'],
  [/\bja\b/gi, 'já'],
  [/\bso\b/gi, 'só'],
  [/\bmao\b/gi, 'mão'],
  [/\bmae\b/gi, 'mãe'],
  [/\bpai\b/gi, 'pai'],
  [/\bfamilia\b/gi, 'família'],
  [/\beconomia familiar\b/gi, 'economia familiar'],
  [/\batividade rural\b/gi, 'atividade rural'],
  [/\bsegurada especial\b/gi, 'segurada especial'],
  [/\brequerimento\b/gi, 'requerimento'],
  [/\bindeferimento\b/gi, 'indeferimento'],
  [/\bgestacao\b/gi, 'gestação'],
  [/\bmedico\b/gi, 'médico'],
  [/\bmedica\b/gi, 'médica'],
  [/\borientacao\b/gi, 'orientação'],
  [/\brecomendacao\b/gi, 'recomendação'],
]

function preservarCapa(original: string, corrigido: string): string {
  if (!original) return corrigido
  if (original === original.toUpperCase()) return corrigido.toUpperCase()
  if (original[0] === original[0].toUpperCase()) {
    return corrigido.charAt(0).toUpperCase() + corrigido.slice(1)
  }
  return corrigido
}

function protegerCitacoes(entrada: string): {
  texto: string
  citacoes: string[]
} {
  const citacoes: string[] = []
  const texto = String(entrada || '').replace(
    /("[^"]*"|'[^']*'|«[^»]*»|“[^”]*”)/g,
    (m) => {
      citacoes.push(m)
      return `\u0000CIT${citacoes.length - 1}\u0000`
    },
  )
  return { texto, citacoes }
}

function restaurarCitacoes(texto: string, citacoes: string[]): string {
  return texto.replace(/\u0000CIT(\d+)\u0000/g, (_m, i) => citacoes[Number(i)] || '')
}

function protegerDatasENb(texto: string): {
  texto: string
  tokens: string[]
} {
  const tokens: string[] = []
  let t = String(texto || '')
  t = t.replace(
    /\b(\d{1,2}\/\d{1,2}\/\d{2,4}|\d{1,2}\/\d{4}|(?:19|20)\d{2}-\d{2}-\d{2}|\bNB\s*[:nº°.]?\s*[\d.\-]+|\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b)/gi,
    (m) => {
      tokens.push(m)
      return `\u0000TOK${tokens.length - 1}\u0000`
    },
  )
  return { texto: t, tokens }
}

function restaurarTokens(texto: string, tokens: string[]): string {
  return texto.replace(/\u0000TOK(\d+)\u0000/g, (_m, i) => tokens[Number(i)] || '')
}

export type CorrecaoCampo = {
  campo: string
  antes: string
  depois: string
}

/**
 * Corrige um valor de campo no blur.
 * Retorna null se nada mudou ou se o campo é protegido (exceto CPF mascara).
 */
export function autoCorrigirValorCampo(
  campo: string,
  valor: string,
): string | null {
  const raw = String(valor ?? '')
  if (!raw) return null

  // CPF: só máscara
  if (campo === 'cpf' || campo === 'cpf_crianca') {
    const digits = raw.replace(/\D/g, '')
    if (digits.length < 11) return null
    const masked = mascaraCPF(digits.slice(0, 11))
    return masked !== raw ? masked : null
  }

  if (CAMPOS_PROTEGIDOS.has(campo)) return null

  // Datas ISO / campos date: não mexer
  if (/^\d{4}-\d{2}-\d{2}/.test(raw.trim())) return null

  const { texto: semCit, citacoes } = protegerCitacoes(raw)
  const { texto: semTok, tokens } = protegerDatasENb(semCit)

  let next = semTok
  // Colapsa espaços múltiplos (só no blur — não na digitação)
  next = next.replace(/[ \t]{2,}/g, ' ')
  // Espaços antes de pontuação
  next = next.replace(/ +([,.;:!?])/g, '$1')
  // Espaço após pontuação se faltar
  next = next.replace(/([,.;:!?])([A-Za-zÀ-ú])/g, '$1 $2')

  for (const [re, sub] of CORRECOES_PALAVRA) {
    next = next.replace(re, (m) => preservarCapa(m, sub))
  }

  next = restaurarTokens(next, tokens)
  next = restaurarCitacoes(next, citacoes)

  // Trim só das pontas (normalizar no blur — não na digitação)
  const trimmed = next.replace(/^\s+/, '').replace(/\s+$/, '')
  if (trimmed === raw) return null
  return trimmed
}

export function aplicarCorrecaoEmForm(
  form: Record<string, string>,
  campo: string,
  valorAtual: string,
): CorrecaoCampo | null {
  const depois = autoCorrigirValorCampo(campo, valorAtual)
  if (depois == null || depois === valorAtual) return null
  return { campo, antes: valorAtual, depois }
}

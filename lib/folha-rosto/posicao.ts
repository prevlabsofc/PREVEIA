/**
 * Posição da folha de rosto no download.
 * Spec: 'capa' | 'separada'. Padrão: separada.
 */

export type PosicaoFolhaRosto = 'capa' | 'separada'

export const POSICAO_FOLHA_PADRAO: PosicaoFolhaRosto = 'separada'

/** Chave canônica (coluna documents / lawyers / form_data). */
export const CHAVE_FORM_POSICAO_FOLHA = 'folha_rosto_posicao'
/** Alias legado usado em rascunhos intermediários. */
export const CHAVE_FORM_POSICAO_FOLHA_LEGADO = 'posicao_folha_rosto'

export const CHAVE_FORM_FOLHA_DOCX_B64 = 'folha_rosto_docx_b64'
export const CHAVE_FORM_FOLHA_HTML = 'folha_rosto_html'
export const CHAVE_FORM_FOLHA_CONTEUDO = 'folha_rosto_conteudo'
export const CHAVE_FORM_AJUSTES_LINGUAGEM = 'ajustes_linguagem_json'

/** Aceita aliases (primeira_pagina, junto…) → capa | separada. */
export function normalizarPosicaoFolha(raw: unknown): PosicaoFolhaRosto {
  const v = String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, '_')
  if (
    v === 'capa' ||
    v === 'primeira_pagina' ||
    v === 'primeira' ||
    v === 'mesma' ||
    v === 'inline' ||
    v === 'junto' ||
    v === 'como_capa'
  ) {
    return 'capa'
  }
  return 'separada'
}

export function labelPosicaoFolha(p: PosicaoFolhaRosto): string {
  return p === 'capa'
    ? 'Como capa (1ª página)'
    : 'Arquivo separado'
}

/** Só letras, números, espaço, ponto e hífen. */
export function sanitizarNomeArquivo(nome: string): string {
  const limpo = String(nome || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-zA-Z0-9 .\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return limpo || 'Documento'
}

export function nomesArquivosFolha(nomeBase: string): {
  peticao: string
  folha: string
  capa: string
  zip: string
} {
  const x = sanitizarNomeArquivo(nomeBase)
  return {
    peticao: `Petição - ${x}.docx`,
    folha: `Folha de rosto - ${x}.docx`,
    capa: `Petição com folha de rosto - ${x}.docx`,
    zip: `Petição e folha de rosto - ${x}.zip`,
  }
}

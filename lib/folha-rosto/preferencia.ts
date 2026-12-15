/**
 * Preferência de posição da folha (usuário → escritório → padrão).
 */

import {
  CHAVE_FORM_POSICAO_FOLHA,
  CHAVE_FORM_POSICAO_FOLHA_LEGADO,
  normalizarPosicaoFolha,
  POSICAO_FOLHA_PADRAO,
  type PosicaoFolhaRosto,
} from '@/lib/folha-rosto/posicao'

export { CHAVE_FORM_POSICAO_FOLHA }

/** Aceita lawyer/office tipados (SessionLawyer etc.) sem exigir a coluna no tipo. */
type FontePref = object | null | undefined

function lerPosicaoDeFonte(fonte: FontePref): string | null {
  if (!fonte || typeof fonte !== 'object') return null
  const raw = (fonte as Record<string, unknown>).folha_rosto_posicao
  if (raw == null) return null
  const s = String(raw).trim()
  return s || null
}

/**
 * Ordem: form_data do documento → lawyer → office → padrão 'separada'.
 */
export function lerPosicaoPreferida(opts: {
  formData?: Record<string, unknown> | null
  lawyer?: FontePref
  office?: FontePref
  documentoPosicao?: string | null
}): PosicaoFolhaRosto {
  if (opts.documentoPosicao) {
    return normalizarPosicaoFolha(opts.documentoPosicao)
  }
  const form = opts.formData
  if (form) {
    const raw =
      form[CHAVE_FORM_POSICAO_FOLHA] ?? form[CHAVE_FORM_POSICAO_FOLHA_LEGADO]
    if (raw != null) return normalizarPosicaoFolha(raw)
  }
  const doLawyer = lerPosicaoDeFonte(opts.lawyer)
  if (doLawyer) return normalizarPosicaoFolha(doLawyer)
  const doOffice = lerPosicaoDeFonte(opts.office)
  if (doOffice) return normalizarPosicaoFolha(doOffice)
  return POSICAO_FOLHA_PADRAO
}

/** Interpreta pedido em linguagem natural do chat. */
export function posicaoDoTextoChat(texto: string): PosicaoFolhaRosto | null {
  const t = String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
  if (
    /folha\s+(como\s+)?capa|folha\s+na\s+primeira|primeira\s+pagina|como\s+capa|\bjunto\b/.test(
      t,
    )
  ) {
    return 'capa'
  }
  if (
    /folha\s+separad|arquivo\s+separad|a\s+parte|outro\s+arquivo|\bseparada\b/.test(
      t,
    )
  ) {
    return 'separada'
  }
  return null
}

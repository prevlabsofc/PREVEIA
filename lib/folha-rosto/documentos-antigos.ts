/**
 * Documentos antigos sem folha salva / migração SD legado → formato novo.
 */

import {
  CHAVE_FORM_FOLHA_DOCX_B64,
  CHAVE_FORM_FOLHA_HTML,
  CHAVE_FORM_POSICAO_FOLHA,
  POSICAO_FOLHA_PADRAO,
  type PosicaoFolhaRosto,
} from '@/lib/folha-rosto/posicao'
import { chaveEditorSd } from '@/lib/seguro-defeso/edicao-manual'

export function documentoTemFolhaSalva(
  formData: Record<string, unknown> | null | undefined,
  doc?: {
    folha_html?: string | null
    folha_rosto_docx_path?: string | null
    folha_rosto_conteudo?: unknown
  } | null,
): boolean {
  if (doc?.folha_rosto_docx_path) return true
  if (doc?.folha_html && String(doc.folha_html).trim()) return true
  if (doc?.folha_rosto_conteudo) return true
  if (!formData) return false
  const b64 =
    formData[CHAVE_FORM_FOLHA_DOCX_B64] ||
    formData[chaveEditorSd('docx_folha_b64')]
  if (b64 && String(b64).length > 100) return true
  const html =
    formData[CHAVE_FORM_FOLHA_HTML] || formData[chaveEditorSd('html_folha')]
  if (html && String(html).trim().length > 40) return true
  return false
}

/** H1: banner quando petição processual antiga não tem folha. */
export const MSG_SEM_FOLHA =
  'Esta petição não tem folha de rosto. Gerar agora'

/**
 * H2: documento SD antigo que já tem folha → migrar posição para 'separada'
 * na primeira abertura (patch de form_data).
 */
export function patchMigracaoFolhaLegada(opts: {
  agentKey: string
  formData: Record<string, unknown>
  temFolha: boolean
}): Record<string, string> | null {
  const k = String(opts.agentKey || '').toLowerCase()
  if (!opts.temFolha) return null
  if (!k.includes('seguro-defeso') && !k.includes('seguro_defeso')) {
    return null
  }
  if (opts.formData[CHAVE_FORM_POSICAO_FOLHA] != null) return null
  // Já tinha folha no formato antigo (_sd_*) → posição padrão separada
  return { [CHAVE_FORM_POSICAO_FOLHA]: POSICAO_FOLHA_PADRAO }
}

export function posicaoDocumentoOuPadrao(
  formData: Record<string, unknown> | null | undefined,
  coluna?: string | null,
): PosicaoFolhaRosto {
  if (coluna) {
    const v = String(coluna).toLowerCase()
    if (v === 'capa' || v === 'separada') return v
  }
  const raw = formData?.[CHAVE_FORM_POSICAO_FOLHA]
  if (raw != null) {
    const v = String(raw).toLowerCase()
    if (v === 'capa' || v === 'separada') return v
  }
  return POSICAO_FOLHA_PADRAO
}

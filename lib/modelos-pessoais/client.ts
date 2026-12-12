/** Exports seguros para Client Components. */

export {
  BUCKET_MODELOS_PESSOAIS,
  rotuloAutorModelo,
  tokenVariavelPessoal,
  type VisibilidadeModeloPessoal,
  type StatusModeloPessoal,
  type VariavelModeloPessoal,
  type ModeloPessoal,
  type ModeloPessoalVersao,
  type ModeloPessoalUso,
  type OrigemArquivoModelo,
  type OrigemCriacaoModelo,
  type RegraSecaoModelo,
  type ResultadoClonagem,
} from './tipos'

export {
  MSG_REVISAO_SEM_PROBLEMAS,
  LABEL_GRAVIDADE,
  corGravidade,
  type GravidadeRevisaoModelo,
  type StatusItemRevisaoModelo,
  type ItemRevisaoModelo,
  type ResultadoRevisaoModelo,
  type RevisaoModeloResumo,
  type OrigemRevisaoModelo,
} from './revisao-tipos'

/** Regra clara: cópia fiel só a partir de DOCX. */
export const REGRA_CLONAGEM_CURTA =
  'Cópia fiel (mesmo layout) só com Word (.docx). PDF vira um modelo novo parecido — revise o visual. PDF escaneado passa por leitura de texto.'

export const AVISO_PDF_FIDELIDADE =
  'Para uma cópia idêntica, envie o arquivo em Word (.docx). Com PDF eu monto um modelo parecido para você revisar.'

export const AVISO_PDF_ESCANEADO =
  'Confira o texto, pode haver erros de leitura.'

export const FLAG_REVISAO_VISUAL_PDF = 'criado a partir de PDF — revise o visual'

export function precisaRevisaoVisual(m: {
  aviso_pdf?: boolean
  origem_arquivo?: string | null
  revisao_visual_confirmada?: boolean
}): boolean {
  const dePdf =
    Boolean(m.aviso_pdf) ||
    m.origem_arquivo === 'pdf' ||
    m.origem_arquivo === 'pdf_escaneado'
  return dePdf && !m.revisao_visual_confirmada
}

/** Preview textual substituindo {{chave}} pelos valores (seguro para Client Components). */
export function previewComValores(
  previewClone: string | null | undefined,
  valores: Record<string, string>,
): string {
  let txt = String(previewClone || '')
  for (const [k, v] of Object.entries(valores)) {
    if (!k) continue
    const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(`\\{\\{\\s*${escaped}\\s*\\}\\}`, 'gi')
    txt = txt.replace(re, v || `{{${k}}}`)
  }
  return txt
}

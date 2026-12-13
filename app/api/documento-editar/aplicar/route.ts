import { handleAplicarEdicaoDocumento } from '@/lib/editor/aplicar-edicao-server'

/** POST — aplica ops aceitas no texto + .docx original (sem cota extra). */
export async function POST(req: Request) {
  return handleAplicarEdicaoDocumento(req)
}

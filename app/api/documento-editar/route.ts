import { handleDocumentoEditarStream } from '@/lib/editor/edicao-stream-server'

/** POST — stream NDJSON de ops por parágrafo (1 mensagem de cota). */
export async function POST(req: Request) {
  return handleDocumentoEditarStream(req)
}

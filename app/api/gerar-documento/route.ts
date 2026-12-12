import { handleGerarDocumento } from '@/lib/peticao/gerar-documento-server'

export const runtime = 'nodejs'

export { type ProgressStage } from '@/lib/peticao/gerar-documento-server'

export async function POST(request: Request) {
  return handleGerarDocumento(request)
}

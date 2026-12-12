import { handlePeticaoAssistente } from '@/lib/peticao/assistente-server'

export async function POST(req: Request) {
  return handlePeticaoAssistente(req)
}

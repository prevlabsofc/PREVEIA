import { handleAjustarTrechoPeticao } from '@/lib/peticao/ajustar-trecho-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  return handleAjustarTrechoPeticao(req)
}

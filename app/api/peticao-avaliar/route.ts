import {
  handleAvaliarPeticao,
  handleListarAvaliacoesPeticao,
} from '@/lib/peticao/avaliar-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

export async function GET(req: Request) {
  return handleListarAvaliacoesPeticao(req)
}

export async function POST(req: Request) {
  return handleAvaliarPeticao(req)
}

import { comLogRota } from '@/lib/api/log-rota'
import {
  handleAvaliarPeticao,
  handleListarAvaliacoesPeticao,
} from '@/lib/peticao/avaliar-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
/** Hobby/Pro Fluid: teto 300s. Timeout interno da IA ~75s (cliente AbortController 90s). */
export const maxDuration = 300

const ROTA = '/api/peticao-avaliar'

export async function GET(req: Request) {
  return comLogRota(ROTA, () => handleListarAvaliacoesPeticao(req), {
    erroGenerico: 'Erro ao listar avaliações',
  })
}

export async function POST(req: Request) {
  return comLogRota(ROTA, () => handleAvaliarPeticao(req), {
    erroGenerico: 'Erro na avaliação',
  })
}

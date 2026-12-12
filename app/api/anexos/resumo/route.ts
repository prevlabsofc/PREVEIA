import {
  buscarResumoPorPath,
  formatarResumoParaContexto,
} from '@/lib/ia/resumo-anexo'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET — resumo de anexo já salvo pelo Prompt A (ia_anexos_resumo).
 * Query: path= (storage_path). Não reprocessa o arquivo.
 */
export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const url = new URL(req.url)
  const path = String(url.searchParams.get('path') || '').trim()
  if (!path) {
    return Response.json({ error: 'path_obrigatorio' }, { status: 400 })
  }

  const salvo = await buscarResumoPorPath({ storagePath: path })
  if (!salvo) {
    return Response.json({ encontrado: false }, { status: 200 })
  }

  const nome =
    path.split('/').pop()?.replace(/^\d+-/, '') || 'anexo'
  const contexto = formatarResumoParaContexto(
    nome,
    salvo.resumo_estruturado,
    salvo.resumo_texto,
  )

  return Response.json({
    encontrado: true,
    id: salvo.id,
    nome_arquivo: nome,
    resumo_texto: salvo.resumo_texto,
    resumo_estruturado: salvo.resumo_estruturado,
    contexto,
  })
}

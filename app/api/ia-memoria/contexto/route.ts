/**
 * GET — resumo de memória + modelos sugeridos para um tipo de peça (pré-geração).
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { listarModelosPessoais } from '@/lib/modelos-pessoais'
import { resumoMemoriaParaGeracao } from '@/lib/ia/memoria'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { sessao, acesso } = contexto
  const url = new URL(req.url)
  const tipoPeca = url.searchParams.get('tipo_peca') || url.searchParams.get('agent') || null
  const beneficio = url.searchParams.get('beneficio') || null
  const usar = url.searchParams.get('usar_memoria') !== '0'

  const resumo = await resumoMemoriaParaGeracao(sessao.supabase, {
    lawyerId: sessao.user.id,
    tipoPeca,
    beneficio,
    usarMemoria: usar,
  })

  // Sugestão de modelo próprio (Meus modelos) para o mesmo tipo
  let modeloProprio: {
    id: string
    nome: string
    usos_count: number
  } | null = null

  if (tipoPeca) {
    const { data: modelos } = await listarModelosPessoais(sessao.supabase, {
      lawyerId: sessao.user.id,
      officeId: acesso.officeId,
      incluirEscritorio: true,
    })
    const key = tipoPeca.toLowerCase()
    const hit = (modelos || []).find((m) => {
      if (m.status !== 'aprovado') return false
      const blob = `${m.tipo || ''} ${m.categoria || ''} ${m.nome || ''} ${m.titulo || ''}`.toLowerCase()
      return (
        blob.includes(key) ||
        key.split(/[-_\s]+/).every((p) => p.length < 3 || blob.includes(p))
      )
    })
    if (hit) {
      modeloProprio = {
        id: hit.id,
        nome: hit.nome || hit.titulo || 'Meu modelo',
        usos_count: Number(hit.usos_count || 0),
      }
    }
  }

  return Response.json({
    aviso: resumo.aviso,
    tokensEstimados: resumo.tokensEstimados,
    temMemoria: Boolean(resumo.texto),
    modeloSugerido: resumo.modeloSugerido,
    modeloProprio,
    sugestaoModeloProprio: modeloProprio
      ? `Você tem um modelo próprio para isso. Usar ele?`
      : null,
  })
}

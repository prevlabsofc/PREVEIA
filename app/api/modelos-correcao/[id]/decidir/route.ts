/**
 * POST — aprovar ou rejeitar item da fila.
 * Marple → super admin; escritório → dono do office.
 */

import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { carregarPermissoesUsuario } from '@/lib/permissions/office-roles'
import { resolveIsSuperAdmin } from '@/lib/auth/super-admin'
import { obterSugestao } from '@/lib/modelos-correcao/repositorio'
import { aprovarSugestao, rejeitarSugestao } from '@/lib/modelos-correcao/aplicar'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const ip = req.headers.get('x-forwarded-for') || 'unknown'
    if (!rateLimit(`mp-decidir:${ip}`, 40, 60_000)) {
      return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
    }

    const { id } = await ctx.params
    if (!id) return Response.json({ error: 'id obrigatório' }, { status: 400 })

    const body = (await req.json()) as {
      decisao?: 'aprovar' | 'rejeitar'
      motivo?: string | null
    }

    if (body.decisao !== 'aprovar' && body.decisao !== 'rejeitar') {
      return Response.json({ error: 'decisao deve ser aprovar|rejeitar' }, { status: 400 })
    }

    const { sessao } = contexto
    const { supabase, user } = sessao
    const [perms, isSuper] = await Promise.all([
      carregarPermissoesUsuario(supabase, user.id),
      resolveIsSuperAdmin(supabase, user.id),
    ])

    const { data: sugestao, error } = await obterSugestao(supabase, id)
    if (error || !sugestao) {
      return Response.json({ error: error || 'Não encontrada' }, { status: 404 })
    }

    if (sugestao.escopo === 'marple') {
      if (!isSuper) {
        return Response.json(
          { error: 'Modelos Marple: apenas super admin pode decidir.' },
          { status: 403 },
        )
      }
    } else {
      if (!perms.isOwner && !isSuper) {
        return Response.json(
          { error: 'Modelos do escritório: apenas o sócio fundador pode decidir.' },
          { status: 403 },
        )
      }
      if (
        sugestao.office_id &&
        perms.officeId &&
        sugestao.office_id !== perms.officeId &&
        !isSuper
      ) {
        return Response.json({ error: 'Escritório diferente.' }, { status: 403 })
      }
    }

    if (body.decisao === 'aprovar') {
      const res = await aprovarSugestao(supabase, {
        sugestaoId: id,
        lawyerId: user.id,
      })
      if (!res.ok) return Response.json({ error: res.error }, { status: 400 })
      return Response.json({
        ok: true,
        sugestao: res.sugestao,
        versao: res.versao,
        revisadoEm: res.sugestao?.revisado_em,
      })
    }

    const res = await rejeitarSugestao(supabase, {
      sugestaoId: id,
      lawyerId: user.id,
      motivo: body.motivo || null,
    })
    if (!res.ok) return Response.json({ error: res.error }, { status: 400 })
    return Response.json({ ok: true, sugestao: res.sugestao })
  } catch (e: unknown) {
    console.error('[modelos-correcao/decidir]', e)
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro ao decidir' },
      { status: 500 },
    )
  }
}

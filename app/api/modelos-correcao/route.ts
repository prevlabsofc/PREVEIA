/**
 * GET — lista fila de correção (Marple: super admin; escritório: dono).
 * POST — enfileira sugestão manual (opcional) / dispara varredura pontual.
 */

import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { carregarPermissoesUsuario } from '@/lib/permissions/office-roles'
import { resolveIsSuperAdmin } from '@/lib/auth/super-admin'
import { listarFilaCorrecao, enfileirarSugestao } from '@/lib/modelos-correcao/repositorio'
import { executarVarreduraModelos } from '@/lib/modelos-correcao/varredura'
import type {
  EscopoCorrecaoModelo,
  NovaSugestaoCorrecao,
  StatusCorrecaoModelo,
} from '@/lib/modelos-correcao/tipos'
import { createAdminClient, tryCreateAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const { sessao, acesso } = contexto
    const { supabase, user } = sessao
    const url = new URL(req.url)
    const escopoParam = (url.searchParams.get('escopo') || 'todos') as
      | EscopoCorrecaoModelo
      | 'todos'
    const statusParam = (url.searchParams.get('status') || 'pendente') as
      | StatusCorrecaoModelo
      | 'todos'

    const [perms, isSuper] = await Promise.all([
      carregarPermissoesUsuario(supabase, user.id),
      resolveIsSuperAdmin(supabase, user.id),
    ])

    if (escopoParam === 'marple' && !isSuper) {
      return Response.json({ error: 'Somente super admin' }, { status: 403 })
    }

    if (!isSuper && !perms.isOwner) {
      return Response.json(
        { error: 'Somente o sócio fundador do escritório pode ver a fila.' },
        { status: 403 },
      )
    }

    const { data, error } = await listarFilaCorrecao(supabase, {
      escopo: isSuper ? escopoParam : 'escritorio',
      officeId: isSuper && escopoParam === 'marple' ? null : acesso.officeId,
      status: statusParam,
      limite: 100,
    })

    if (error) {
      if (/relation .* does not exist|modelos_correcao_fila/i.test(error)) {
        return Response.json({ itens: [], migrationPendente: true, aviso: error })
      }
      return Response.json({ error }, { status: 500 })
    }

    return Response.json({
      itens: data,
      isSuperAdmin: isSuper,
      isOwner: perms.isOwner,
    })
  } catch (e: unknown) {
    console.error('[modelos-correcao GET]', e)
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro ao listar fila' },
      { status: 500 },
    )
  }
}

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const ip = req.headers.get('x-forwarded-for') || 'unknown'
    if (!rateLimit(`mp-correcao:${ip}`, 20, 60_000)) {
      return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
    }

    const { sessao } = contexto
    const { supabase, user } = sessao
    const body = (await req.json()) as {
      acao?: 'enfileirar' | 'varredura'
      sugestao?: NovaSugestaoCorrecao
    }

    const isSuper = await resolveIsSuperAdmin(supabase, user.id)

    if (body.acao === 'varredura') {
      if (!isSuper) {
        return Response.json({ error: 'Somente super admin' }, { status: 403 })
      }
      if (!tryCreateAdminClient()) {
        return Response.json({ error: 'Service role ausente' }, { status: 503 })
      }
      const admin = createAdminClient()
      const resultado = await executarVarreduraModelos(admin, { limitePorTipo: 40 })
      return Response.json(resultado)
    }

    if (!body.sugestao) {
      return Response.json({ error: 'sugestao obrigatória' }, { status: 400 })
    }

    const res = await enfileirarSugestao(supabase, {
      ...body.sugestao,
      created_by: user.id,
    })
    if (res.error) return Response.json({ error: res.error }, { status: 500 })
    return Response.json({ item: res.data, duplicada: Boolean(res.duplicada) })
  } catch (e: unknown) {
    console.error('[modelos-correcao POST]', e)
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro' },
      { status: 500 },
    )
  }
}

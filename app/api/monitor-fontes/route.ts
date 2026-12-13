/**
 * GET — listagem (pendentes / aplicados / fontes / contadores) + auth do painel
 * POST — simulação | aprovar | rejeitar | aprovar_todos | desfazer | toggle_fonte
 */

import { createServerComponentClient } from '@/lib/supabase/server'
import { createAdminClient, tryCreateAdminClient } from '@/lib/supabase/admin'
import {
  aprovarItemMonitor,
  aprovarTodosPendentes,
  rejeitarItemMonitor,
} from '@/lib/monitor-fontes/aprovacao'
import {
  podeVerPainelMonitor,
  resolverAuthMonitor,
} from '@/lib/monitor-fontes/auth'
import { executarRodadaMonitor } from '@/lib/monitor-fontes/pipeline'
import {
  alternarFonteAtiva,
  contadoresMonitor,
  listarFontes,
  listarMonitorItens,
  listarValoresAplicadosIa,
} from '@/lib/monitor-fontes/repositorio'
import { desfazerValorOficial } from '@/lib/monitor-fontes/valores'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function gate() {
  const supabase = await createServerComponentClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return {
      ok: false as const,
      response: Response.json({ error: 'unauthorized' }, { status: 401 }),
    }
  }
  if (!tryCreateAdminClient()) {
    return {
      ok: false as const,
      response: Response.json(
        { error: 'SUPABASE_SERVICE_ROLE_KEY ausente' },
        { status: 503 },
      ),
    }
  }
  const admin = createAdminClient()
  const auth = await resolverAuthMonitor(admin, user.id)
  if (!podeVerPainelMonitor(auth)) {
    return {
      ok: false as const,
      response: Response.json({ error: 'forbidden' }, { status: 403 }),
    }
  }
  return { ok: true as const, user, admin, auth }
}

export async function GET(req: Request) {
  const g = await gate()
  if (!g.ok) return g.response

  const url = new URL(req.url)
  const aba = url.searchParams.get('aba') || 'pendentes'
  const nivel = url.searchParams.get('nivel') || undefined
  const categoria = url.searchParams.get('categoria') || undefined

  const contadores = await contadoresMonitor(g.admin)

  if (aba === 'fontes') {
    const fontes = await listarFontes(g.admin)
    return Response.json({
      auth: g.auth,
      contadores,
      fontes: fontes.data,
      error: fontes.error,
    })
  }

  if (aba === 'aplicados') {
    const valores = await listarValoresAplicadosIa(g.admin)
    const itens = await listarMonitorItens(g.admin, {
      status: ['aplicado_ia', 'agendado'],
      nivel,
      categoria,
    })
    return Response.json({
      auth: g.auth,
      contadores,
      valores: valores.data,
      itens: itens.data,
      error: valores.error || itens.error,
    })
  }

  if (aba === 'historico') {
    const itens = await listarMonitorItens(g.admin, {
      status: ['aprovado', 'rejeitado', 'desfeito'],
      nivel,
      categoria,
    })
    return Response.json({
      auth: g.auth,
      contadores,
      itens: itens.data,
      error: itens.error,
    })
  }

  const itens = await listarMonitorItens(g.admin, {
    status: 'pendente',
    nivel,
    categoria,
  })
  return Response.json({
    auth: g.auth,
    contadores,
    itens: itens.data,
    error: itens.error,
  })
}

export async function POST(req: Request) {
  const g = await gate()
  if (!g.ok) return g.response

  let body: {
    acao?: string
    itemId?: string
    valorId?: string
    fonteId?: string
    ativo?: boolean
    comentario?: string | null
  }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return Response.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const acao = body.acao || ''

  if (acao === 'simulacao') {
    // Simulação: qualquer viewer do painel
    const result = await executarRodadaMonitor(g.admin, { simulacao: true })
    return Response.json({ ok: true, result })
  }

  if (acao === 'toggle_fonte') {
    if (!g.auth.podeAprovar && !g.auth.isAdminConteudo) {
      // Super admin leitura: pode ligar/desligar? Escopo diz Fontes editável no admin —
      // permitir admin_conteudo; super admin só se fallback OU isSuperAdmin para saúde
      if (!g.auth.isSuperAdmin) {
        return Response.json({ error: 'forbidden' }, { status: 403 })
      }
    }
    if (!body.fonteId || typeof body.ativo !== 'boolean') {
      return Response.json({ error: 'fonteId/ativo obrigatórios' }, { status: 400 })
    }
    const res = await alternarFonteAtiva(g.admin, body.fonteId, body.ativo)
    return Response.json(res)
  }

  if (acao === 'desfazer') {
    if (!g.auth.podeAprovar) {
      return Response.json(
        {
          error: g.auth.somenteLeitura
            ? 'Super admin em modo leitura'
            : 'Sem permissão',
        },
        { status: 403 },
      )
    }
    if (!body.valorId) {
      return Response.json({ error: 'valorId obrigatório' }, { status: 400 })
    }
    const res = await desfazerValorOficial(g.admin, body.valorId, g.user.id)
    return Response.json(res)
  }

  if (acao === 'aprovar' || acao === 'rejeitar' || acao === 'aprovar_todos') {
    if (!g.auth.podeAprovar) {
      return Response.json(
        {
          error: g.auth.somenteLeitura
            ? 'Super admin em modo leitura — aprovação só por admin_conteudo (ou fallback se não houver nenhum ativo)'
            : 'Sem permissão para aprovar',
          auth: g.auth,
        },
        { status: 403 },
      )
    }

    if (acao === 'aprovar_todos') {
      const res = await aprovarTodosPendentes(g.admin, {
        userId: g.user.id,
        comentario: body.comentario,
      })
      return Response.json(res)
    }

    if (!body.itemId) {
      return Response.json({ error: 'itemId obrigatório' }, { status: 400 })
    }

    if (acao === 'aprovar') {
      const res = await aprovarItemMonitor(g.admin, {
        itemId: body.itemId,
        userId: g.user.id,
        comentario: body.comentario,
      })
      return Response.json(res)
    }

    const res = await rejeitarItemMonitor(g.admin, {
      itemId: body.itemId,
      userId: g.user.id,
      comentario: body.comentario,
    })
    return Response.json(res)
  }

  return Response.json({ error: 'acao inválida' }, { status: 400 })
}

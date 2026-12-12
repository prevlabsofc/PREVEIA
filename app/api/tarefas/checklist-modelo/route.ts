/**
 * GET/POST — modelos de checklist do escritório (categoria × benefício).
 */

import { parseChecklist } from '@/lib/tasks'
import { isTaskCategoria } from '@/lib/tarefas/checklists'
import { carregarPermissoesUsuario, usuarioPode } from '@/lib/permissions/office-roles'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function officeFromReq(req: Request, body?: Record<string, unknown> | null): string | null {
  const url = new URL(req.url)
  const fromQuery = url.searchParams.get('office_id')
  if (fromQuery?.trim()) return fromQuery.trim()
  const header = req.headers.get('x-office-id')
  if (header?.trim()) return header.trim()
  if (body?.office_id) return String(body.office_id).trim() || null
  return null
}

/** GET ?categoria=&beneficio=&office_id= */
export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const url = new URL(req.url)
  const officeOverride = officeFromReq(req)
  const perms = await carregarPermissoesUsuario(
    sessao.supabase,
    sessao.user.id,
    officeOverride,
  )
  if (!perms.officeId) {
    return Response.json({ error: 'sem_escritorio', modelo: null }, { status: 200 })
  }

  const categoria = url.searchParams.get('categoria')
  const beneficio = (url.searchParams.get('beneficio') || '').trim()
  if (!isTaskCategoria(categoria) || !beneficio) {
    return Response.json({ error: 'params_invalidos' }, { status: 400 })
  }

  const { data, error } = await sessao.supabase
    .from('office_checklist_templates')
    .select('categoria, beneficio, itens, updated_at')
    .eq('office_id', perms.officeId)
    .eq('categoria', categoria)
    .eq('beneficio', beneficio)
    .maybeSingle()

  if (error) {
    if (error.message?.includes('does not exist') || error.code === '42P01') {
      return Response.json({ modelo: null, migration_pendente: true })
    }
    console.error('[checklist-modelo GET]', error.message, error.code, error.details)
    return Response.json({ error: error.message }, { status: 500 })
  }

  return Response.json({
    modelo: data
      ? {
          id: `${data.categoria}:${data.beneficio}`,
          categoria: data.categoria,
          beneficio: data.beneficio,
          itens: parseChecklist(data.itens),
          updated_at: data.updated_at,
        }
      : null,
  })
}

/** POST — salva/atualiza checklist do escritório */
export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return Response.json({ error: 'body_invalido' }, { status: 400 })

  const officeOverride = officeFromReq(req, body)
  const perms = await carregarPermissoesUsuario(
    sessao.supabase,
    sessao.user.id,
    officeOverride,
  )
  if (!perms.officeId) {
    return Response.json({ error: 'sem_escritorio' }, { status: 400 })
  }
  if (!usuarioPode(perms, 'create_assign_tasks') && !perms.isDono) {
    return Response.json({ error: 'sem_permissao' }, { status: 403 })
  }

  const categoria = body.categoria
  const beneficio = body.beneficio != null ? String(body.beneficio).trim() : ''
  if (!isTaskCategoria(categoria) || !beneficio) {
    return Response.json({ error: 'params_invalidos' }, { status: 400 })
  }

  const itens = parseChecklist(body.itens ?? body.checklist)
  const row = {
    office_id: perms.officeId,
    categoria,
    beneficio,
    itens,
    created_by: sessao.user.id,
    updated_at: new Date().toISOString(),
  }

  const { data, error } = await sessao.supabase
    .from('office_checklist_templates')
    .upsert(row, { onConflict: 'office_id,categoria,beneficio' })
    .select('categoria, beneficio, itens, updated_at')
    .maybeSingle()

  if (error) {
    console.error('[checklist-modelo POST]', error.message, error.code, error.details)
    if (error.message?.includes('does not exist') || error.code === '42P01') {
      return Response.json(
        { error: 'migration_pendente', hint: 'Execute _COPIAR_NO_SUPABASE_TASKS_CATEGORIA_BENEFICIO.sql' },
        { status: 503 },
      )
    }
    return Response.json({ error: error.message }, { status: 500 })
  }

  return Response.json({
    modelo: data
      ? {
          id: `${data.categoria}:${data.beneficio}`,
          categoria: data.categoria,
          beneficio: data.beneficio,
          itens: parseChecklist(data.itens),
          updated_at: data.updated_at,
        }
      : null,
  })
}

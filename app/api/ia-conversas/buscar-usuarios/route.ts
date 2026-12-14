/**
 * GET /api/ia-conversas/buscar-usuarios?q= — só usuários cadastrados (lawyers).
 * Prioriza membros do mesmo escritório.
 */

import { NextResponse } from 'next/server'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { carregarMembrosEscritorio } from '@/lib/equipe'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const { sessao, acesso } = contexto
  const { supabase, user } = sessao

  const url = new URL(req.url)
  const qRaw = (url.searchParams.get('q') || '').trim().toLowerCase()
  // Evita injeção em filtros PostgREST (.or)
  const q = qRaw.replace(/[%_,.()\\]/g, '').slice(0, 80)
  if (q.length < 2) {
    return NextResponse.json({ items: [] })
  }

  const officeIds = acesso.officeId ? [acesso.officeId] : []
  const membros = await carregarMembrosEscritorio(supabase, user.id, officeIds)
  const doEscritorio = membros
    .filter((m) => m.id !== user.id)
    .filter((m) => {
      const nome = (m.name || '').toLowerCase()
      const email = (m.email || '').toLowerCase()
      return nome.includes(q) || email.includes(q)
    })
    .slice(0, 12)
    .map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email ?? null,
      selfie_url: m.selfie_url ?? null,
      mesmo_escritorio: true,
    }))

  const idsEscritorio = new Set(doEscritorio.map((m) => m.id))

  // Busca global limitada (cadastrados) — sem dados de clientes
  const { data: extras } = await supabase
    .from('lawyers')
    .select('id, name, email, selfie_url, office_id')
    .or(`name.ilike.%${q}%,email.ilike.%${q}%`)
    .neq('id', user.id)
    .limit(20)

  const outros = (extras || [])
    .filter((l) => !idsEscritorio.has(l.id as string))
    .slice(0, 8)
    .map((l) => ({
      id: l.id as string,
      name: (l.name as string) || null,
      email: (l.email as string) || null,
      selfie_url: (l.selfie_url as string) || null,
      mesmo_escritorio: Boolean(
        acesso.officeId && l.office_id && l.office_id === acesso.officeId,
      ),
    }))

  return NextResponse.json({
    items: [...doEscritorio, ...outros].slice(0, 16),
  })
}

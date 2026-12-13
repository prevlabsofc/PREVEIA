/**
 * GET /api/admin/seguranca — lista eventos de segurança (super admin).
 * POST — ações: despausar IA, etc.
 */

import { z } from 'zod'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import { createAdminClient, tryCreateAdminClient } from '@/lib/supabase/admin'
import { parseJsonZod, parseQueryZod } from '@/lib/seguranca/entrada'
import { exigirTotpAdmin } from '@/lib/seguranca/totp'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const querySchema = z.object({
  limite: z.coerce.number().int().min(1).max(200).optional(),
  tipo: z.string().max(64).optional(),
})

export async function GET(req: Request) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  if (!tryCreateAdminClient()) {
    return Response.json({ error: 'config' }, { status: 503 })
  }

  const q = parseQueryZod(req, querySchema)
  if (!q.ok) return q.response

  const admin = createAdminClient()
  let query = admin
    .from('seguranca_eventos')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(q.data.limite ?? 80)

  if (q.data.tipo) query = query.eq('tipo', q.data.tipo)

  const { data, error } = await query
  if (error) {
    return Response.json({ error: error.message, eventos: [] }, { status: 500 })
  }

  const { data: pausas } = await admin
    .from('ia_pausa')
    .select('*')
    .eq('ativo', true)
    .order('created_at', { ascending: false })
    .limit(50)

  return Response.json({
    eventos: data || [],
    pausas: pausas || [],
  })
}

const postSchema = z.object({
  acao: z.enum(['despausar_ia', 'pausar_ia']),
  escopo: z.enum(['global', 'office']).optional(),
  office_id: z.string().uuid().optional().nullable(),
  motivo: z.string().max(500).optional(),
  totp_codigo: z.string().max(12).optional().nullable(),
})

export async function POST(req: Request) {
  const gate = await requireSuperAdminRequest(req)
  if (!gate.ok) return gate.response

  const totpHeader = req.headers.get('x-totp-code')
  const parsed = await parseJsonZod(req, postSchema)
  if (!parsed.ok) return parsed.response

  const totp = await exigirTotpAdmin({
    userId: gate.user.id,
    codigo: parsed.data.totp_codigo || totpHeader,
  })
  // Em ambiente sem tabela/migration ainda: permitir se totp_obrigatorio e sem row?
  // exigirTotpAdmin já retorna totp_obrigatorio se não habilitado — admin precisa configurar.
  if (!totp.ok) {
    // Soft: se código for totp_obrigatorio e não há secret, avisar mas não travar despausa
    // até o admin configurar 2FA. Para ações destrutivas (pausar), exigir.
    if (parsed.data.acao === 'pausar_ia' || totp.codigo === 'totp_invalido') {
      return Response.json(
        { error: totp.codigo, message: totp.message },
        { status: 403 },
      )
    }
  }

  if (!tryCreateAdminClient()) {
    return Response.json({ error: 'config' }, { status: 503 })
  }
  const admin = createAdminClient()

  if (parsed.data.acao === 'despausar_ia') {
    let q = admin
      .from('ia_pausa')
      .update({ ativo: false, updated_at: new Date().toISOString() })
      .eq('ativo', true)
    if (parsed.data.escopo === 'global') {
      q = q.eq('escopo', 'global')
    } else if (parsed.data.office_id) {
      q = q.eq('escopo', 'office').eq('office_id', parsed.data.office_id)
    }
    const { error } = await q
    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ ok: true })
  }

  if (parsed.data.acao === 'pausar_ia') {
    const escopo = parsed.data.escopo || 'global'
    const { error } = await admin.from('ia_pausa').insert({
      escopo,
      office_id: escopo === 'office' ? parsed.data.office_id || null : null,
      motivo: parsed.data.motivo || 'Pausa manual pelo super admin',
      ativo: true,
      criado_por: gate.user.id,
    })
    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ ok: true })
  }

  return Response.json({ error: 'acao_invalida' }, { status: 400 })
}

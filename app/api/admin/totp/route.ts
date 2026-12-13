/**
 * GET/POST /api/admin/totp — setup e verificação TOTP para admin (SEC-2).
 */

import { z } from 'zod'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import { createServerComponentClient } from '@/lib/supabase/server'
import { resolvePodeAcessarAdminMonitor } from '@/lib/auth/admin-conteudo'
import { createAdminClient, tryCreateAdminClient } from '@/lib/supabase/admin'
import { parseJsonZod } from '@/lib/seguranca/entrada'
import {
  criptografarSecret,
  gerarSecretTotp,
  otpauthUrl,
  statusTotpAdmin,
  verificarCodigoTotp,
  descriptografarSecret,
} from '@/lib/seguranca/totp'
import { registrarSegurancaEvento } from '@/lib/seguranca/eventos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function gateAdmin(req: Request) {
  const superGate = await requireSuperAdminRequest(req)
  if (superGate.ok) return superGate

  // Admin conteúdo via cookies
  try {
    const supabase = await createServerComponentClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return { ok: false as const, response: Response.json({ error: 'unauthorized' }, { status: 401 }) }
    }
    const pode = await resolvePodeAcessarAdminMonitor(supabase, user.id)
    if (!pode) {
      return { ok: false as const, response: Response.json({ error: 'forbidden' }, { status: 403 }) }
    }
    return { ok: true as const, user }
  } catch {
    return { ok: false as const, response: Response.json({ error: 'unauthorized' }, { status: 401 }) }
  }
}

export async function GET(req: Request) {
  const gate = await gateAdmin(req)
  if (!gate.ok) return gate.response

  const status = await statusTotpAdmin(gate.user.id)
  return Response.json({
    ...status,
    obrigatorio: true,
  })
}

const postSchema = z.object({
  acao: z.enum(['iniciar', 'confirmar', 'verificar']),
  codigo: z.string().max(12).optional().nullable(),
})

export async function POST(req: Request) {
  const gate = await gateAdmin(req)
  if (!gate.ok) return gate.response

  if (!tryCreateAdminClient()) {
    return Response.json({ error: 'config' }, { status: 503 })
  }

  const parsed = await parseJsonZod(req, postSchema)
  if (!parsed.ok) return parsed.response

  const admin = createAdminClient()
  const userId = gate.user.id
  const email = gate.user.email || 'admin'

  if (parsed.data.acao === 'iniciar') {
    const secret = gerarSecretTotp()
    const encrypted = criptografarSecret(secret)
    await admin.from('admin_totp').upsert({
      user_id: userId,
      secret_encrypted: encrypted,
      habilitado: false,
      updated_at: new Date().toISOString(),
    })
    return Response.json({
      ok: true,
      secret,
      otpauth_url: otpauthUrl({ secret, email }),
    })
  }

  if (parsed.data.acao === 'confirmar' || parsed.data.acao === 'verificar') {
    const { data } = await admin
      .from('admin_totp')
      .select('secret_encrypted, habilitado')
      .eq('user_id', userId)
      .maybeSingle()

    if (!data) {
      return Response.json(
        { error: 'totp_nao_iniciado', message: 'Inicie a configuração 2FA primeiro.' },
        { status: 400 },
      )
    }

    let secret: string
    try {
      secret = descriptografarSecret(String(data.secret_encrypted))
    } catch {
      return Response.json({ error: 'totp_erro' }, { status: 500 })
    }

    if (!verificarCodigoTotp(secret, String(parsed.data.codigo || ''))) {
      void registrarSegurancaEvento({
        tipo: 'totp_falha',
        severidade: 'alto',
        userId,
        rota: '/api/admin/totp',
      })
      return Response.json(
        { error: 'totp_invalido', message: 'Código 2FA inválido.' },
        { status: 403 },
      )
    }

    if (parsed.data.acao === 'confirmar' && !data.habilitado) {
      await admin
        .from('admin_totp')
        .update({
          habilitado: true,
          verificado_em: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', userId)
    }

    return Response.json({ ok: true, habilitado: true })
  }

  return Response.json({ error: 'acao_invalida' }, { status: 400 })
}

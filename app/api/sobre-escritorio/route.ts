import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerComponentClient } from '@/lib/supabase/server'
import {
  parseSobreEscritorio,
  sobreEscritorioSchema,
} from '@/lib/sobre-escritorio/schema'
import { carregarPermissoesUsuario } from '@/lib/permissions/office-roles'
import { can } from '@/lib/permissions/can'
import { asDbPatch } from '@/lib/supabase/as-db-patch'

export const runtime = 'nodejs'

const bodySchema = sobreEscritorioSchema.extend({
  modo: z.enum(['office', 'lawyer']),
})

/**
 * Persiste Sobre (escritório ou autônomo) com validação zod no servidor.
 * Cliente deve emitir marple:office-updated / profile-updated após ok.
 */
export async function POST(req: Request) {
  const supabase = await createServerComponentClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  }

  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 })
  }

  const parsedBody = bodySchema.safeParse(raw)
  if (!parsedBody.success) {
    const first = parsedBody.error.issues[0]
    return NextResponse.json(
      { error: first?.message || 'Dados inválidos.' },
      { status: 400 },
    )
  }

  const { modo, ...sobreRaw } = parsedBody.data
  const parsed = parseSobreEscritorio(sobreRaw)
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 })
  }
  const sobre = parsed.data
  const pDados = {
    sobre_slogan: sobre.sobre_slogan,
    sobre_texto: sobre.sobre_texto,
    sobre_areas: sobre.sobre_areas,
    sobre_exibir: sobre.sobre_exibir,
  }

  const { data: lawyer, error: lawyerErr } = await supabase
    .from('lawyers')
    .select('id, office_id')
    .eq('id', user.id)
    .maybeSingle()

  if (lawyerErr || !lawyer) {
    return NextResponse.json(
      { error: 'Perfil não encontrado.' },
      { status: 404 },
    )
  }

  if (modo === 'lawyer') {
    const { error } = await supabase
      .from('lawyers')
      .update(asDbPatch<'lawyers'>(pDados))
      .eq('id', user.id)

    if (error) {
      if (/column|42703|does not exist/i.test(error.message || '')) {
        return NextResponse.json(
          {
            error:
              'Colunas Sobre ainda não existem. Aplique a migration 20270108_D.',
          },
          { status: 503 },
        )
      }
      return NextResponse.json(
        { error: 'Não foi possível salvar.' },
        { status: 500 },
      )
    }

    return NextResponse.json({
      ok: true,
      event: 'marple:profile-updated',
    })
  }

  const officeId = lawyer.office_id
  if (!officeId) {
    return NextResponse.json(
      { error: 'Escritório não encontrado.' },
      { status: 400 },
    )
  }

  const { data: office } = await supabase
    .from('offices')
    .select('id, owner_id')
    .eq('id', officeId)
    .maybeSingle()

  const ownerId = office?.owner_id
  const perms = await carregarPermissoesUsuario(supabase, user.id, officeId)
  const podeEditar = Boolean(
    ownerId === user.id ||
      perms.isDono ||
      perms.context?.isDono ||
      can(perms.context, 'edit_office') ||
      perms.permissions?.edit_office,
  )

  if (!podeEditar) {
    return NextResponse.json({ error: 'Sem permissão.' }, { status: 403 })
  }

  // TODO-INTEGRACAO: tipar salvar_escritorio em Database['public']['Functions']
  // quando a assinatura jsonb estiver estável no types gerados.
  const { error: rpcErr } = await supabase.rpc('salvar_escritorio', {
    p_dados: pDados,
  })

  if (rpcErr) {
    const { error: updErr } = await supabase
      .from('offices')
      .update(asDbPatch<'offices'>(pDados))
      .eq('id', officeId)

    if (updErr) {
      if (/column|42703|does not exist/i.test(updErr.message || '')) {
        return NextResponse.json(
          {
            error:
              'Colunas Sobre ainda não existem. Aplique a migration 20270108_D.',
          },
          { status: 503 },
        )
      }
      return NextResponse.json(
        { error: 'Não foi possível salvar o escritório.' },
        { status: 500 },
      )
    }
  }

  return NextResponse.json({
    ok: true,
    event: 'marple:office-updated',
  })
}

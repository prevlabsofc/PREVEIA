import { asDbPatch } from '@/lib/supabase/as-db-patch'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import {
  usuarioPodeGerenciarGrupo,
  usuarioPodeGerenciarUnidade,
} from '@/lib/escritorio-grupo'
import { cnpjSomenteDigitos, type Office } from '@/lib/escritorio'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

type PatchBody = {
  nome?: string
  cnpj?: string | null
  oab_sociedade?: string | null
  cep?: string | null
  logradouro?: string | null
  numero?: string | null
  complemento?: string | null
  bairro?: string | null
  cidade?: string | null
  uf?: string | null
  telefone?: string | null
  email_intimacao?: string | null
  email_comercial?: string | null
  logo_url?: string | null
  team_name?: string | null
  descricao_curta?: string | null
  gestor_id?: string | null
  is_active?: boolean
  herda_modelos_matriz?: boolean
  herda_checklists_matriz?: boolean
  /** dados da matriz também editáveis */
  acao?: 'desativar' | 'reativar'
}

/**
 * PATCH /api/escritorio/filiais/[id]
 */
export async function PATCH(req: Request, ctx: Ctx) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  if (!id) return Response.json({ error: 'id_obrigatorio' }, { status: 400 })

  const { data: office } = await sessao.supabase
    .from('offices')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (!office) return Response.json({ error: 'nao_encontrado' }, { status: 404 })

  const pode = await usuarioPodeGerenciarUnidade(
    sessao.supabase,
    sessao.user.id,
    id,
  )
  if (!pode) return Response.json({ error: 'sem_permissao' }, { status: 403 })

  let body: PatchBody
  try {
    body = (await req.json()) as PatchBody
  } catch {
    return Response.json({ error: 'payload_invalido' }, { status: 400 })
  }

  if (body.acao === 'desativar') {
    if (!office.parent_office_id) {
      return Response.json({ error: 'nao_pode_desativar_matriz' }, { status: 400 })
    }
    const { error } = await sessao.supabase
      .from('offices')
      .update({ is_active: false })
      .eq('id', id)
    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ ok: true, is_active: false })
  }

  if (body.acao === 'reativar') {
    const { error } = await sessao.supabase
      .from('offices')
      .update({ is_active: true })
      .eq('id', id)
    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ ok: true, is_active: true })
  }

  const patch: Record<string, unknown> = {}
  if (body.nome !== undefined) patch.nome = String(body.nome).trim()
  if (body.cnpj !== undefined) {
    const d = body.cnpj ? cnpjSomenteDigitos(body.cnpj) : ''
    if (d && d.length !== 14) {
      return Response.json({ error: 'cnpj_invalido' }, { status: 400 })
    }
    patch.cnpj = d || null
  }
  if (body.oab_sociedade !== undefined) {
    patch.oab_sociedade = body.oab_sociedade?.trim() || null
  }
  if (body.cep !== undefined) patch.cep = body.cep?.replace(/\D/g, '') || null
  if (body.logradouro !== undefined) patch.logradouro = body.logradouro?.trim() || null
  if (body.numero !== undefined) patch.numero = body.numero?.trim() || null
  if (body.complemento !== undefined) patch.complemento = body.complemento?.trim() || null
  if (body.bairro !== undefined) patch.bairro = body.bairro?.trim() || null
  if (body.cidade !== undefined) patch.cidade = body.cidade?.trim() || null
  if (body.uf !== undefined) {
    patch.uf = body.uf?.trim()?.toUpperCase()?.slice(0, 2) || null
  }
  if (body.telefone !== undefined) patch.telefone = body.telefone?.trim() || null
  if (body.email_intimacao !== undefined) {
    patch.email_intimacao = body.email_intimacao?.trim() || null
  }
  if (body.email_comercial !== undefined) {
    patch.email_comercial = body.email_comercial?.trim() || null
  }
  if (body.logo_url !== undefined) patch.logo_url = body.logo_url?.trim() || null
  if (body.team_name !== undefined) patch.team_name = body.team_name?.trim() || null
  if (body.descricao_curta !== undefined) {
    const d = String(body.descricao_curta || '').trim().slice(0, 60)
    patch.descricao_curta = d || null
  }
  if (body.is_active !== undefined) patch.is_active = !!body.is_active
  if (body.herda_modelos_matriz !== undefined) {
    patch.herda_modelos_matriz = !!body.herda_modelos_matriz
  }
  if (body.herda_checklists_matriz !== undefined) {
    patch.herda_checklists_matriz = !!body.herda_checklists_matriz
  }

  if (Object.keys(patch).length > 0) {
    const { error } = await sessao.supabase.from('offices').update(asDbPatch<'offices'>(patch as Record<string, unknown>) as never).eq('id', id)
    if (error) return Response.json({ error: error.message }, { status: 500 })
  }

  if (body.gestor_id) {
    const { data: role } = await sessao.supabase
      .from('office_roles')
      .select('id')
      .eq('office_id', id)
      .ilike('nome', '%gestor%')
      .limit(1)
      .maybeSingle()

    await sessao.supabase.from('office_members').upsert(
      {
        office_id: id,
        lawyer_id: body.gestor_id,
        role: 'gestor',
        role_id: role?.id || null,
      },
      { onConflict: 'office_id,lawyer_id' },
    )
  }

  const { data: updated } = await sessao.supabase
    .from('offices')
    .select('*')
    .eq('id', id)
    .single()

  return Response.json({ ok: true, office: updated as Office })
}

/**
 * DELETE /api/escritorio/filiais/[id]
 * Só se não houver clientes nem documentos.
 */
export async function DELETE(_req: Request, ctx: Ctx) {
  const sessao = await sessaoDaRequisicao(_req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  if (!id) return Response.json({ error: 'id_obrigatorio' }, { status: 400 })

  const { data: office } = await sessao.supabase
    .from('offices')
    .select('id, parent_office_id')
    .eq('id', id)
    .maybeSingle()

  if (!office) return Response.json({ error: 'nao_encontrado' }, { status: 404 })
  if (!office.parent_office_id) {
    return Response.json({ error: 'nao_pode_excluir_matriz' }, { status: 400 })
  }

  const matrizId = office.parent_office_id as string
  const pode = await usuarioPodeGerenciarGrupo(
    sessao.supabase,
    sessao.user.id,
    matrizId,
  )
  if (!pode) return Response.json({ error: 'sem_permissao' }, { status: 403 })

  const [{ count: clientes }, { count: docs }] = await Promise.all([
    sessao.supabase
      .from('clients')
      .select('id', { count: 'exact', head: true })
      .eq('office_id', id),
    sessao.supabase
      .from('documents')
      .select('id', { count: 'exact', head: true })
      .eq('office_id', id),
  ])

  if ((clientes ?? 0) > 0 || (docs ?? 0) > 0) {
    return Response.json(
      {
        error: 'tem_dados',
        message: 'Exclua ou mova clientes e documentos antes de apagar a filial.',
        clientes: clientes ?? 0,
        documentos: docs ?? 0,
      },
      { status: 409 },
    )
  }

  const { error } = await sessao.supabase.from('offices').delete().eq('id', id)
  if (error) return Response.json({ error: error.message }, { status: 500 })

  return Response.json({ ok: true })
}

import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import {
  carregarMatrizEFiliais,
  usuarioPodeGerenciarGrupo,
} from '@/lib/escritorio-grupo'
import { ensureDefaultRoles } from '@/lib/permissions/office-roles'
import { cnpjSomenteDigitos, type Office } from '@/lib/escritorio'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Body = {
  matriz_id?: string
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
  gestor_id?: string | null
}

/**
 * POST /api/escritorio/filiais — cria filial sob a matriz.
 */
export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) return Response.json({ error: 'unauthorized' }, { status: 401 })

  let body: Body
  try {
    body = (await req.json()) as Body
  } catch {
    return Response.json({ error: 'payload_invalido' }, { status: 400 })
  }

  const matrizId = String(body.matriz_id || '').trim()
  const nome = String(body.nome || '').trim()
  if (!matrizId || !nome) {
    return Response.json({ error: 'matriz_e_nome_obrigatorios' }, { status: 400 })
  }

  const { matriz } = await carregarMatrizEFiliais(sessao.supabase, matrizId)
  if (!matriz || matriz.parent_office_id) {
    return Response.json({ error: 'matriz_invalida' }, { status: 400 })
  }

  const pode = await usuarioPodeGerenciarGrupo(
    sessao.supabase,
    sessao.user.id,
    matriz.id,
  )
  if (!pode) {
    return Response.json({ error: 'sem_permissao' }, { status: 403 })
  }

  const cnpj = body.cnpj ? cnpjSomenteDigitos(body.cnpj) : null
  if (cnpj && cnpj.length > 0 && cnpj.length !== 14) {
    return Response.json({ error: 'cnpj_invalido' }, { status: 400 })
  }

  const insert: Record<string, unknown> = {
    nome,
    // CNPJ opcional: null é válido (não herda da matriz automaticamente).
    cnpj: cnpj || null,
    oab_sociedade: body.oab_sociedade?.trim() || matriz.oab_sociedade || null,
    cep: body.cep?.replace(/\D/g, '') || null,
    logradouro: body.logradouro?.trim() || null,
    numero: body.numero?.trim() || null,
    complemento: body.complemento?.trim() || null,
    bairro: body.bairro?.trim() || null,
    cidade: body.cidade?.trim() || null,
    uf: body.uf?.trim()?.toUpperCase()?.slice(0, 2) || null,
    telefone: body.telefone?.trim() || null,
    email_intimacao: body.email_intimacao?.trim() || null,
    email_comercial: body.email_comercial?.trim() || null,
    logo_url: body.logo_url?.trim() || matriz.logo_url || null,
    team_name: body.team_name?.trim() || 'Equipe',
    owner_id: matriz.owner_id,
    parent_office_id: matriz.id,
    is_active: true,
    tipo_atuacao: 'escritorio',
    onboarding_escritorio_concluido: true,
    herda_modelos_matriz: true,
    herda_checklists_matriz: true,
  }

  const { data: filial, error } = await sessao.supabase
    .from('offices')
    .insert(insert)
    .select('*')
    .single()

  if (error || !filial) {
    // Colunas novas podem faltar no remoto
    if (error && /herda_|tipo_atuacao|onboarding/i.test(error.message)) {
      const {
        herda_modelos_matriz: _h1,
        herda_checklists_matriz: _h2,
        tipo_atuacao: _t,
        onboarding_escritorio_concluido: _o,
        ...legacy
      } = insert
      const retry = await sessao.supabase
        .from('offices')
        .insert(legacy)
        .select('*')
        .single()
      if (retry.error || !retry.data) {
        return Response.json(
          { error: retry.error?.message || error.message },
          { status: 500 },
        )
      }
      return finalizarFilial(sessao, retry.data as Office, body.gestor_id || null)
    }
    return Response.json({ error: error?.message || 'falha_criar' }, { status: 500 })
  }

  return finalizarFilial(sessao, filial as Office, body.gestor_id || null)
}

async function finalizarFilial(
  sessao: NonNullable<Awaited<ReturnType<typeof sessaoDaRequisicao>>>,
  filial: Office,
  gestorId: string | null,
) {
  await ensureDefaultRoles(sessao.supabase, filial.id)

  const { data: gestorRole } = await sessao.supabase
    .from('office_roles')
    .select('id')
    .eq('office_id', filial.id)
    .ilike('nome', '%gestor%')
    .limit(1)
    .maybeSingle()

  if (gestorId) {
    const { data: memOk } = await sessao.supabase
      .from('office_members')
      .select('lawyer_id')
      .eq('office_id', filial.parent_office_id!)
      .eq('lawyer_id', gestorId)
      .maybeSingle()

    // Gestor pode ser membro da matriz ou já da filial
    const { error: memErr } = await sessao.supabase.from('office_members').upsert(
      {
        office_id: filial.id,
        lawyer_id: gestorId,
        role: 'gestor',
        role_id: gestorRole?.id || null,
      },
      { onConflict: 'office_id,lawyer_id' },
    )
    if (memErr) {
      console.warn('[filiais] gestor:', memErr.message, memOk)
    }
  }

  // Dono da matriz também entra na filial como dono (visão)
  await sessao.supabase.from('office_members').upsert(
    {
      office_id: filial.id,
      lawyer_id: filial.owner_id,
      role: 'dono',
    },
    { onConflict: 'office_id,lawyer_id' },
  )

  try {
    await sessao.supabase.rpc('ensure_chat_geral_unidade', {
      p_office_id: filial.id,
    })
    if (filial.parent_office_id) {
      await sessao.supabase.rpc('ensure_chat_geral_todas_unidades', {
        p_matriz_id: filial.parent_office_id,
      })
    }
  } catch (e) {
    console.warn('[filiais] chat seed:', e)
  }

  return Response.json({ ok: true, filial })
}

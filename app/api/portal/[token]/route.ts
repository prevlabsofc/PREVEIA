import { asRows } from '@/lib/supabase/as-db-patch'
import { registrarAcessoPortal } from '@/lib/portal/acesso'
import {
  PORTAL_LGPD_TEXTO_CURTO,
  PORTAL_LGPD_VERSAO,
  type SnapshotPortal,
} from '@/lib/portal/shared'
import {
  adminPortal,
  buscarLinkPorToken,
  statusEfetivoLink,
} from '@/lib/portal/server'
import {
  atrasoUniforme,
  ipDaRequisicao,
  userAgentDaRequisicao,
} from '@/lib/portal/tokens'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ERRO_GENERICO = { error: 'link_indisponivel' as const }

type ChecklistPublico = {
  id: string
  titulo: string
  descricao: string | null
  obrigatorio: boolean
  status: string
  uploads: Array<{ id: string; nome: string; created_at: string }>
}

type EtapaPublica = {
  id: string
  chave: string
  titulo: string
  ordem: number
  status: string
}

type RecadoPublico = {
  id: string
  texto: string
  created_at: string
}

function snapshotPublico(snap: SnapshotPortal | Record<string, unknown>) {
  const s = snap as SnapshotPortal
  return {
    nome: s.nome ?? null,
    cpf_mascarado: s.cpf_mascarado ?? null,
    tem_cpf: Boolean(s.tem_cpf),
    tem_nascimento: Boolean(s.tem_nascimento),
    escritorio_nome: s.escritorio_nome ?? null,
    escritorio_logo_url: s.escritorio_logo_url ?? null,
    advogado_nome: s.advogado_nome ?? null,
  }
}

/**
 * Consulta pública do portal. Sempre demora ~mesmo tempo; erros genéricos.
 * Conteúdo completo só após identidade + LGPD.
 */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const started = Date.now()
  try {
    const { token } = await ctx.params
    const link = await buscarLinkPorToken(token)
    await atrasoUniforme(Math.max(0, 90 - (Date.now() - started)))

    if (!link) {
      return Response.json(ERRO_GENERICO, { status: 404 })
    }

    const status = await statusEfetivoLink(link)
    if (status !== 'ativo') {
      return Response.json(ERRO_GENERICO, { status: 404 })
    }

    const admin = adminPortal()
    await registrarAcessoPortal(admin, {
      linkId: link.id,
      clientId: link.client_id,
      officeId: link.office_id,
      acao: 'abrir',
      ip: ipDaRequisicao(req),
      userAgent: userAgentDaRequisicao(req),
    })

    const precisaIdentidade = !link.identity_confirmed_at
    const precisaLgpd = !link.lgpd_aceito_em
    const branding = snapshotPublico(link.snapshot)

    if (precisaIdentidade || precisaLgpd) {
      return Response.json(
        {
          status: 'ativo',
          expires_at: link.expires_at,
          precisa_identidade: precisaIdentidade,
          precisa_lgpd: precisaLgpd,
          lgpd_texto: precisaLgpd ? PORTAL_LGPD_TEXTO_CURTO : null,
          lgpd_versao: PORTAL_LGPD_VERSAO,
          branding,
        },
        { headers: { 'Cache-Control': 'no-store' } },
      )
    }

    const [checklistRes, uploadsRes, etapasRes, recadosRes] = await Promise.all([
      admin
        .from('portal_checklist_itens')
        .select('id, titulo, descricao, obrigatorio, status, ordem')
        .eq('client_id', link.client_id)
        .order('ordem', { ascending: true }),
      admin
        .from('portal_uploads')
        .select('id, checklist_item_id, nome, created_at')
        .eq('client_id', link.client_id)
        .order('created_at', { ascending: false }),
      admin
        .from('portal_etapas')
        .select('id, chave, titulo, ordem, status')
        .eq('client_id', link.client_id)
        .order('ordem', { ascending: true }),
      admin
        .from('portal_recados')
        .select('id, texto, created_at')
        .eq('client_id', link.client_id)
        .order('created_at', { ascending: false })
        .limit(10),
    ])

    const uploads = asRows<
      Array<{
        id: string
        checklist_item_id: string | null
        nome: string
        created_at: string
      }>
    >(uploadsRes.data || [])

    const checklist: ChecklistPublico[] = asRows<
      Array<{
        id: string
        titulo: string
        descricao: string | null
        obrigatorio: boolean
        status: string
      }>
    >(checklistRes.data || []).map((item) => ({
      id: item.id,
      titulo: item.titulo,
      descricao: item.descricao,
      obrigatorio: item.obrigatorio,
      status: item.status,
      uploads: uploads
        .filter((u) => u.checklist_item_id === item.id)
        .map((u) => ({
          id: u.id,
          nome: u.nome,
          created_at: u.created_at,
        })),
    }))

    const etapas: EtapaPublica[] = asRows<EtapaPublica[]>(etapasRes.data || [])
    const recados: RecadoPublico[] = asRows<RecadoPublico[]>(
      recadosRes.data || [],
    )

    // Marca recados como lidos
    if (recados.length) {
      await admin
        .from('portal_recados')
        .update({ lido_em: new Date().toISOString() })
        .eq('client_id', link.client_id)
        .is('lido_em', null)
    }

    const enviados = checklist.filter(
      (c) => c.status === 'enviado' || c.status === 'aprovado' || c.uploads.length > 0,
    ).length

    return Response.json(
      {
        status: 'ativo',
        expires_at: link.expires_at,
        precisa_identidade: false,
        precisa_lgpd: false,
        branding,
        checklist,
        etapas,
        recados,
        progresso: {
          total: checklist.length,
          enviados,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch {
    await atrasoUniforme(Math.max(0, 90 - (Date.now() - started)))
    return Response.json(ERRO_GENERICO, { status: 404 })
  }
}

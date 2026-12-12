/**
 * POST /api/exportar/tudo — solicita exportação completa em background.
 * GET  /api/exportar/tudo — lista pedidos recentes do usuário.
 * GET  ?id=…&download=1 — URL assinada do zip pronto.
 */

import { after } from 'next/server'
import { sessaoDaRequisicao } from '@/lib/permissions/sessao'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import {
  criarSolicitacaoExportacao,
  listarSolicitacoesExportacao,
} from '@/lib/exportacao/solicitar'
import { urlAssinadaExportacao } from '@/lib/exportacao/processar'
import { resolverEscopoExportacao } from '@/lib/exportacao/escopo'
import { processarExportacaoSolicitacao } from '@/lib/exportacao/processar'
import { asRows } from '@/lib/supabase/as-db-patch'
import type { ExportacaoSolicitacao } from '@/lib/exportacao/tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function GET(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const url = new URL(req.url)
  const id = url.searchParams.get('id')?.trim()
  const download = url.searchParams.get('download') === '1'

  if (id && download) {
    const admin = tryCreateAdminClient()
    if (!admin) {
      return Response.json({ error: 'config' }, { status: 503 })
    }
    const { data, error } = await sessao.supabase
      .from('exportacao_solicitacoes')
      .select('*')
      .eq('id', id)
      .maybeSingle()

    if (error) {
      if (/does not exist|schema cache/i.test(error.message)) {
        return Response.json({ migrationPendente: true }, { status: 503 })
      }
      return Response.json({ error: error.message }, { status: 500 })
    }
    if (!data) {
      return Response.json({ error: 'não encontrado' }, { status: 404 })
    }

    const row = asRows<ExportacaoSolicitacao>(data)
    if (row.lawyer_id !== sessao.user.id) {
      // dono do office também pode baixar
      const { data: office } = await sessao.supabase
        .from('offices')
        .select('owner_id')
        .eq('id', row.office_id)
        .maybeSingle()
      if (office?.owner_id !== sessao.user.id) {
        return Response.json({ error: 'forbidden' }, { status: 403 })
      }
    }

    const signed = await urlAssinadaExportacao(admin, row)
    if (signed.expirado) {
      await sessao.supabase
        .from('exportacao_solicitacoes')
        .update({ status: 'expirado', updated_at: new Date().toISOString() })
        .eq('id', id)
      return Response.json({ error: 'Link expirado', expirado: true }, { status: 410 })
    }
    if (!signed.url) {
      return Response.json({ error: signed.error || 'sem url' }, { status: 400 })
    }
    return Response.json({ url: signed.url, expira_em: row.link_expira_em })
  }

  const lista = await listarSolicitacoesExportacao(
    sessao.supabase,
    sessao.user.id,
  )
  return Response.json({
    itens: lista.itens,
    migrationPendente: lista.migrationPendente || false,
    error: lista.error,
  })
}

export async function POST(req: Request) {
  const sessao = await sessaoDaRequisicao(req)
  if (!sessao) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => ({}))) as {
    officeId?: string
  }

  const criado = await criarSolicitacaoExportacao(
    sessao.supabase,
    sessao.user.id,
    body.officeId || null,
  )

  if (!criado.ok || !criado.solicitacao) {
    return Response.json(
      {
        error: criado.error || 'falha',
        migrationPendente: criado.migrationPendente || false,
      },
      { status: criado.migrationPendente ? 503 : 400 },
    )
  }

  // Garante processamento mesmo se o fire-and-forget da lib for cortado
  const admin = tryCreateAdminClient()
  const escopo = await resolverEscopoExportacao(
    sessao.supabase,
    sessao.user.id,
    body.officeId || null,
  )
  if (admin && escopo && criado.solicitacao.status === 'pendente') {
    const sid = criado.solicitacao.id
    try {
      after(() => {
        void processarExportacaoSolicitacao(admin, sid, escopo)
      })
    } catch {
      void processarExportacaoSolicitacao(admin, sid, escopo)
    }
  }

  return Response.json({
    ok: true,
    solicitacao: criado.solicitacao,
  })
}

/**
 * GET  — lista memória + preferências
 * POST — cria item manual OU ações: esquecer_tudo | compartilhar_escritorio | preferencias
 */

import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { carregarPermissoesUsuario } from '@/lib/permissions/office-roles'
import { isGestaoRole } from '@/lib/escritorio'
import {
  apagarItemMemoria,
  atualizarItemMemoria,
  compartilharTodosComEscritorio,
  descricaoSimplesItem,
  ehTipoMemoria,
  esquecerTudoMemoria,
  listarMemoria,
  carregarPreferenciasMemoria,
  carregarPreferenciasMemoriaStatus,
  salvarPreferenciasMemoria,
  upsertItemMemoria,
  type PreferenciasMemoria,
  type TipoMemoria,
} from '@/lib/ia/memoria'
import { checarLimiteMemoriaAntesDeCriar } from '@/lib/armazenamento/memoria-limite'
import {
  HREF_COMPRAR_ESPACO,
  HREF_GERENCIAR_ARMAZENAMENTO,
} from '@/lib/armazenamento/tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function resolverPodePadraoEscritorio(
  supabase: Parameters<typeof carregarPermissoesUsuario>[0],
  userId: string,
  officeId: string | null,
): Promise<{
  pode: boolean
  isSuperAdmin: boolean
  isDono: boolean
}> {
  if (!officeId) {
    const { data: me } = await supabase
      .from('lawyers')
      .select('is_super_admin')
      .eq('id', userId)
      .maybeSingle()
    return {
      pode: false,
      isSuperAdmin: me?.is_super_admin === true,
      isDono: false,
    }
  }

  const [perms, memRes, meRes] = await Promise.all([
    carregarPermissoesUsuario(supabase, userId, officeId),
    supabase
      .from('office_members')
      .select('role')
      .eq('office_id', officeId)
      .eq('lawyer_id', userId)
      .maybeSingle(),
    supabase
      .from('lawyers')
      .select('is_super_admin')
      .eq('id', userId)
      .maybeSingle(),
  ])

  const isSuperAdmin = meRes.data?.is_super_admin === true
  const pode =
    perms.isDono ||
    Boolean(perms.context?.isSystemCeo) ||
    isGestaoRole(memRes.data?.role as string) ||
    isSuperAdmin

  return { pode, isSuperAdmin, isDono: perms.isDono }
}

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { sessao, acesso } = contexto
  const url = new URL(req.url)
  const tipo = url.searchParams.get('tipo')
  const tipoPeca = url.searchParams.get('tipo_peca')
  const beneficio = url.searchParams.get('beneficio')

  const [{ preferencias, migrationPendente }, listagem, authz] = await Promise.all([
    carregarPreferenciasMemoriaStatus(sessao.supabase, sessao.user.id),
    listarMemoria(sessao.supabase, {
      tipo: ehTipoMemoria(tipo) ? tipo : null,
      tipoPeca: tipoPeca || null,
      beneficio: beneficio || null,
      limite: 300,
    }),
    resolverPodePadraoEscritorio(sessao.supabase, sessao.user.id, acesso.officeId),
  ])

  if (listagem.error) return Response.json({ error: listagem.error }, { status: 500 })

  return Response.json({
    preferencias,
    migrationPendente,
    isSuperAdmin: authz.isSuperAdmin,
    itens: listagem.data.map((it) => ({
      ...it,
      rotulo: descricaoSimplesItem(it),
      proprio: it.lawyer_id === sessao.user.id,
    })),
    podeCompartilharEscritorio: Boolean(authz.pode && acesso.officeId),
    officeId: acesso.officeId,
  })
}

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const ip = req.headers.get('x-forwarded-for') || 'unknown'
    if (!rateLimit(`ia-memoria:${ip}`, 60, 60000)) {
      return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
    }

    const { sessao, acesso } = contexto
    const body = (await req.json()) as {
      acao?: string
      id?: string
      tipo?: string
      conteudo?: string
      tipo_peca?: string | null
      beneficio?: string | null
      compartilhado?: boolean
      ia_aprender?: boolean
      ia_compartilhar_memoria_escritorio?: boolean
    }

    const acao = String(body.acao || 'criar')

    if (acao === 'preferencias') {
      const atuais = await carregarPreferenciasMemoria(sessao.supabase, sessao.user.id)
      const authz = await resolverPodePadraoEscritorio(
        sessao.supabase,
        sessao.user.id,
        acesso.officeId,
      )

      const querMudarShare =
        body.ia_compartilhar_memoria_escritorio !== undefined &&
        Boolean(body.ia_compartilhar_memoria_escritorio) !==
          atuais.ia_compartilhar_memoria_escritorio

      if (querMudarShare && !authz.pode) {
        return Response.json(
          {
            error: 'Só o sócio fundador ou administrador pode ativar',
            preferencias: atuais,
          },
          { status: 403 },
        )
      }

      const patch: Partial<PreferenciasMemoria> = {}
      if (body.ia_aprender !== undefined) {
        patch.ia_aprender = Boolean(body.ia_aprender)
      }
      if (
        body.ia_compartilhar_memoria_escritorio !== undefined &&
        authz.pode
      ) {
        patch.ia_compartilhar_memoria_escritorio = Boolean(
          body.ia_compartilhar_memoria_escritorio,
        )
      }

      const res = await salvarPreferenciasMemoria(
        sessao.supabase,
        sessao.user.id,
        patch,
      )

      if (!res.ok) {
        // Mantém o valor enviado pelo cliente na resposta para não resetar a UI.
        const preferenciasLocais: PreferenciasMemoria = {
          ia_aprender:
            patch.ia_aprender !== undefined ? patch.ia_aprender : atuais.ia_aprender,
          ia_compartilhar_memoria_escritorio:
            patch.ia_compartilhar_memoria_escritorio !== undefined
              ? patch.ia_compartilhar_memoria_escritorio
              : atuais.ia_compartilhar_memoria_escritorio,
        }
        return Response.json(
          {
            preferencias: preferenciasLocais,
            migrationPendente: Boolean(res.migrationPendente),
            isSuperAdmin: authz.isSuperAdmin,
            warning: res.migrationPendente
              ? 'migration_pendente'
              : res.error || 'falha_ao_salvar',
            error: res.error,
          },
          { status: 200 },
        )
      }

      const shareFinal =
        patch.ia_compartilhar_memoria_escritorio !== undefined
          ? patch.ia_compartilhar_memoria_escritorio
          : atuais.ia_compartilhar_memoria_escritorio

      if (authz.pode && acesso.officeId && querMudarShare) {
        await compartilharTodosComEscritorio(
          sessao.supabase,
          sessao.user.id,
          acesso.officeId,
          shareFinal,
        )
      }

      const { preferencias, migrationPendente } =
        await carregarPreferenciasMemoriaStatus(sessao.supabase, sessao.user.id)

      return Response.json({
        preferencias,
        migrationPendente,
        isSuperAdmin: authz.isSuperAdmin,
      })
    }

    if (acao === 'esquecer_tudo') {
      const res = await esquecerTudoMemoria(sessao.supabase, sessao.user.id)
      if (!res.ok) return Response.json({ error: res.error }, { status: 500 })
      return Response.json({ ok: true, apagados: res.apagados })
    }

    if (acao === 'compartilhar_escritorio') {
      if (!acesso.officeId) {
        return Response.json({ error: 'Sem escritório vinculado.' }, { status: 400 })
      }
      const authz = await resolverPodePadraoEscritorio(
        sessao.supabase,
        sessao.user.id,
        acesso.officeId,
      )
      if (!authz.pode) {
        return Response.json(
          { error: 'Só o sócio fundador ou administrador pode ativar' },
          { status: 403 },
        )
      }
      const ligar = body.ia_compartilhar_memoria_escritorio !== false
      const res = await compartilharTodosComEscritorio(
        sessao.supabase,
        sessao.user.id,
        acesso.officeId,
        ligar,
      )
      if (!res.ok) return Response.json({ error: res.error }, { status: 500 })
      return Response.json({ ok: true, compartilhado: ligar })
    }

    if (acao === 'atualizar' && body.id) {
      const patch: {
        conteudo?: string
        tipo?: TipoMemoria
        tipo_peca?: string | null
        beneficio?: string | null
        compartilhado?: boolean
      } = {}
      if (body.conteudo !== undefined) patch.conteudo = String(body.conteudo)
      if (ehTipoMemoria(body.tipo)) patch.tipo = body.tipo
      if (body.tipo_peca !== undefined) patch.tipo_peca = body.tipo_peca
      if (body.beneficio !== undefined) patch.beneficio = body.beneficio
      if (body.compartilhado !== undefined) patch.compartilhado = Boolean(body.compartilhado)

      const { data, error } = await atualizarItemMemoria(
        sessao.supabase,
        body.id,
        sessao.user.id,
        patch,
      )
      if (error) return Response.json({ error }, { status: 500 })
      return Response.json({
        item: data
          ? { ...data, rotulo: descricaoSimplesItem(data), proprio: true }
          : null,
      })
    }

    if (acao === 'apagar' && body.id) {
      const res = await apagarItemMemoria(sessao.supabase, body.id, sessao.user.id)
      if (!res.ok) return Response.json({ error: res.error }, { status: 500 })
      return Response.json({ ok: true })
    }

    // criar item manual
    if (!ehTipoMemoria(body.tipo)) {
      return Response.json({ error: 'tipo inválido' }, { status: 400 })
    }
    if (!String(body.conteudo || '').trim()) {
      return Response.json({ error: 'conteudo obrigatório' }, { status: 400 })
    }

    const limiteMem = await checarLimiteMemoriaAntesDeCriar(
      sessao.supabase,
      sessao.user.id,
    )
    if (!limiteMem.ok) {
      const { respostaPlanLimiteAtingido } = await import(
        '@/lib/planos/plan-limite.server'
      )
      const { tryCreateAdminClient } = await import('@/lib/supabase/admin')
      const { resolverEscopoArmazenamento } = await import(
        '@/lib/armazenamento/uso'
      )
      const escopoArm = await resolverEscopoArmazenamento(
        sessao.supabase,
        sessao.user.id,
      )
      return respostaPlanLimiteAtingido({
        body: {
          recurso: 'memoria',
          planoAtual: escopoArm.planId,
          usado: limiteMem.usados,
          limite: limiteMem.limite,
          userId: sessao.user.id,
          officeId: acesso.officeId,
          supabase: tryCreateAdminClient(),
          escopo: 'usuario',
          renova_em: null,
          message: limiteMem.message,
        },
        userId: sessao.user.id,
        officeId: acesso.officeId,
        distinctId: sessao.user.id,
      })
    }

    const { data, error } = await upsertItemMemoria(sessao.supabase, {
      lawyer_id: sessao.user.id,
      office_id: acesso.officeId,
      tipo: body.tipo,
      conteudo: String(body.conteudo),
      tipo_peca: body.tipo_peca ?? null,
      beneficio: body.beneficio ?? null,
      compartilhado: Boolean(body.compartilhado),
      origem: 'manual',
    })
    if (error) return Response.json({ error }, { status: 500 })
    return Response.json({
      item: data
        ? { ...data, rotulo: descricaoSimplesItem(data), proprio: true }
        : null,
      memoria: {
        usados: limiteMem.usados + 1,
        limite: limiteMem.limite,
        aviso80: limiteMem.aviso80,
        aviso95: limiteMem.aviso95,
      },
    })
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'erro' },
      { status: 500 },
    )
  }
}

/**
 * GET  — lista memória + preferências
 * POST — cria item manual OU ações: esquecer_tudo | compartilhar_escritorio | preferencias
 */

import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { carregarPermissoesUsuario } from '@/lib/permissions/office-roles'
import {
  apagarItemMemoria,
  atualizarItemMemoria,
  compartilharTodosComEscritorio,
  descricaoSimplesItem,
  ehTipoMemoria,
  esquecerTudoMemoria,
  listarMemoria,
  carregarPreferenciasMemoria,
  salvarPreferenciasMemoria,
  upsertItemMemoria,
  type TipoMemoria,
} from '@/lib/ia/memoria'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { sessao, acesso } = contexto
  const url = new URL(req.url)
  const tipo = url.searchParams.get('tipo')
  const tipoPeca = url.searchParams.get('tipo_peca')
  const beneficio = url.searchParams.get('beneficio')

  const prefs = await carregarPreferenciasMemoria(sessao.supabase, sessao.user.id)
  const { data, error } = await listarMemoria(sessao.supabase, {
    tipo: ehTipoMemoria(tipo) ? tipo : null,
    tipoPeca: tipoPeca || null,
    beneficio: beneficio || null,
    limite: 300,
  })
  if (error) return Response.json({ error }, { status: 500 })

  const perms = await carregarPermissoesUsuario(
    sessao.supabase,
    sessao.user.id,
    acesso.officeId,
  )

  return Response.json({
    preferencias: prefs,
    itens: data.map((it) => ({
      ...it,
      rotulo: descricaoSimplesItem(it),
      proprio: it.lawyer_id === sessao.user.id,
    })),
    podeCompartilharEscritorio: Boolean(perms.isDono && acesso.officeId),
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
      const res = await salvarPreferenciasMemoria(sessao.supabase, sessao.user.id, {
        ia_aprender: body.ia_aprender,
        ia_compartilhar_memoria_escritorio: body.ia_compartilhar_memoria_escritorio,
      })
      if (!res.ok) {
        return Response.json(
          {
            preferencias: await carregarPreferenciasMemoria(
              sessao.supabase,
              sessao.user.id,
            ),
            warning: res.error || 'migration_pendente',
          },
          { status: 200 },
        )
      }
      // Se ligou compartilhamento geral e é dono, espelha nos itens
      if (body.ia_compartilhar_memoria_escritorio === true && acesso.officeId) {
        const perms = await carregarPermissoesUsuario(
          sessao.supabase,
          sessao.user.id,
          acesso.officeId,
        )
        if (perms.isDono) {
          await compartilharTodosComEscritorio(
            sessao.supabase,
            sessao.user.id,
            acesso.officeId,
            true,
          )
        }
      }
      if (body.ia_compartilhar_memoria_escritorio === false && acesso.officeId) {
        await compartilharTodosComEscritorio(
          sessao.supabase,
          sessao.user.id,
          acesso.officeId,
          false,
        )
      }
      const preferencias = await carregarPreferenciasMemoria(
        sessao.supabase,
        sessao.user.id,
      )
      return Response.json({ preferencias })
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
      const perms = await carregarPermissoesUsuario(
        sessao.supabase,
        sessao.user.id,
        acesso.officeId,
      )
      if (!perms.isDono) {
        return Response.json(
          { error: 'Só o dono/admin pode definir o padrão do escritório.' },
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
    })
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'erro' },
      { status: 500 },
    )
  }
}

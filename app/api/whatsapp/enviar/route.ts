/**
 * POST /api/whatsapp/enviar — envia template aprovado (escritório autenticado).
 * Body: { client_id, template_id, parametros?, link_portal?, lista_docs?, descricao?, data_prazo?, resumo? }
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { whatsappHabilitado } from '@/lib/whatsapp/config'
import {
  enviarTemplateWhatsApp,
  paramsAndamentoCaso,
  paramsDocumentosPendentes,
  paramsLembretePrazo,
  paramsLinkPortal,
} from '@/lib/whatsapp/enviar'
import { telefoneParaE164 } from '@/lib/whatsapp/telefone'
import type { WhatsAppTemplateId } from '@/lib/whatsapp/tipos'
import { WHATSAPP_TEMPLATE_NOMES } from '@/lib/whatsapp/tipos'
import { appBaseUrlWhatsApp } from '@/lib/whatsapp/opt-out-token'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const TEMPLATES = new Set<string>(Object.keys(WHATSAPP_TEMPLATE_NOMES))

export async function POST(req: Request) {
  if (!whatsappHabilitado()) {
    return Response.json(
      { error: 'desligado', message: 'WhatsApp Cloud API não configurado' },
      { status: 503 },
    )
  }

  const contexto = await sessaoComAcesso(req)
  if (!contexto) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { acesso } = contexto
  if (!acesso.acessoTotal && !acesso.legado) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const officeId = acesso.officeId
  if (!officeId) {
    return Response.json({ error: 'sem_escritorio' }, { status: 400 })
  }

  const body = await req.json().catch(() => ({}))
  const clientId =
    typeof body?.client_id === 'string' ? body.client_id.trim() : ''
  const templateIdRaw =
    typeof body?.template_id === 'string' ? body.template_id.trim() : ''

  if (!clientId || !TEMPLATES.has(templateIdRaw)) {
    return Response.json({ error: 'dados_invalidos' }, { status: 400 })
  }

  const templateId = templateIdRaw as WhatsAppTemplateId
  const admin = tryCreateAdminClient()
  if (!admin) {
    return Response.json({ error: 'config' }, { status: 503 })
  }

  const { data: client, error } = await admin
    .from('clients')
    .select(
      'id, name, office_id, whatsapp, phone, whatsapp_opt_in_em, whatsapp_opt_out_em',
    )
    .eq('id', clientId)
    .maybeSingle()

  if (error || !client) {
    return Response.json({ error: 'cliente_nao_encontrado' }, { status: 404 })
  }

  if (client.office_id && client.office_id !== officeId) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const telefone = telefoneParaE164(client.whatsapp || client.phone)
  if (!telefone) {
    return Response.json({ error: 'telefone_invalido' }, { status: 400 })
  }

  const { data: office } = await admin
    .from('offices')
    .select('nome')
    .eq('id', officeId)
    .maybeSingle()

  const nomeEscritorio = office?.nome || acesso.nome || 'Escritório'
  const nomeCliente = client.name || 'cliente'

  const linkPortal =
    typeof body?.link_portal === 'string' && body.link_portal.trim()
      ? body.link_portal.trim()
      : `${appBaseUrlWhatsApp()}/clientes`

  let parametros: string[]
  if (Array.isArray(body?.parametros) && body.parametros.every((p: unknown) => typeof p === 'string')) {
    parametros = (body.parametros as string[]).map((p) => p.slice(0, 300))
  } else if (templateId === 'documentos_pendentes') {
    const lista =
      typeof body?.lista_docs === 'string'
        ? body.lista_docs
        : Array.isArray(body?.docs)
          ? (body.docs as string[]).join(', ')
          : 'documentos pendentes'
    parametros = paramsDocumentosPendentes({
      nomeCliente,
      listaDocs: lista,
      linkPortal,
      nomeEscritorio,
    })
  } else if (templateId === 'lembrete_prazo') {
    parametros = paramsLembretePrazo({
      nomeCliente,
      descricao:
        typeof body?.descricao === 'string' ? body.descricao : 'compromisso',
      dataPrazo:
        typeof body?.data_prazo === 'string' ? body.data_prazo : '',
      nomeEscritorio,
    })
  } else if (templateId === 'andamento_caso') {
    parametros = paramsAndamentoCaso({
      nomeCliente,
      resumo: typeof body?.resumo === 'string' ? body.resumo : 'atualização',
      nomeEscritorio,
    })
  } else {
    parametros = paramsLinkPortal({
      nomeCliente,
      linkPortal:
        typeof body?.link_portal === 'string' && body.link_portal.trim()
          ? body.link_portal.trim()
          : linkPortal,
      nomeEscritorio,
    })
  }

  const result = await enviarTemplateWhatsApp(admin, {
    officeId,
    clientId,
    telefoneE164: telefone,
    templateId,
    parametros,
    categoria: 'utility',
    meta: { enviado_por: contexto.sessao.user.id },
  })

  if (!result.ok) {
    if (result.codigo === 'limite') {
      const { respostaPlanLimiteAtingido } = await import(
        '@/lib/planos/plan-limite.server'
      )
      const { limiteWhatsAppEscritorio } = await import('@/lib/whatsapp/custos')
      const { plano } = await limiteWhatsAppEscritorio(admin, officeId)
      return respostaPlanLimiteAtingido({
        body: {
          recurso: 'whatsapp',
          planoAtual: plano,
          usado: result.uso?.atual ?? 0,
          limite: result.uso?.limite ?? 0,
          userId: contexto.sessao.user.id,
          officeId,
          supabase: admin,
          escopo: 'escritorio',
          message: result.erro,
        },
        userId: contexto.sessao.user.id,
        officeId,
        distinctId: contexto.sessao.user.id,
      })
    }
    const status =
      result.codigo === 'sem_opt_in' || result.codigo === 'opt_out'
        ? 403
        : result.codigo === 'desligado'
          ? 503
          : 400
    return Response.json(
      {
        error: result.codigo,
        message: result.erro,
        uso: result.uso,
      },
      { status },
    )
  }

  return Response.json({
    ok: true,
    mensagem_id: result.mensagemId,
    wamid: result.wamid,
    conversa_id: result.conversaId,
    nova_conversa: result.novaConversa,
  })
}

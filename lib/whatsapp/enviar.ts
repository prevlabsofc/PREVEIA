/**
 * Envio de template WhatsApp com opt-in, limite e registro de custo.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '@/lib/supabase/database.types'
import { criarNotificacoes, NOTIF_TIPO } from '@/lib/notifications'
import { whatsappConfig, whatsappHabilitado } from '@/lib/whatsapp/config'
import { enviarTemplateCloudApi } from '@/lib/whatsapp/cloud-api'
import {
  obterConsentimentoCliente,
} from '@/lib/whatsapp/consentimento'
import {
  checarLimiteMensal,
  marcarAvisoLimite,
  obterOuCriarConversa,
} from '@/lib/whatsapp/custos'
import { telefoneParaE164 } from '@/lib/whatsapp/telefone'
import { WHATSAPP_TEMPLATE_NOMES } from '@/lib/whatsapp/tipos'
import type {
  EnviarTemplateInput,
  EnviarTemplateResult,
} from '@/lib/whatsapp/tipos'
import { urlOptOutWhatsApp } from '@/lib/whatsapp/opt-out-token'

type AdminClient = SupabaseClient<Database>

async function notificarLimiteEscritorio(
  db: AdminClient,
  officeId: string,
  atual: number,
  limite: number,
  tipo: 'aviso' | 'bloqueio',
): Promise<void> {
  const { data: office } = await db
    .from('offices')
    .select('owner_id, nome')
    .eq('id', officeId)
    .maybeSingle()

  const ownerId = office?.owner_id
  if (!ownerId) return

  const titulo =
    tipo === 'bloqueio'
      ? 'Limite de WhatsApp atingido'
      : 'WhatsApp próximo do limite mensal'

  const corpo =
    tipo === 'bloqueio'
      ? `O escritório usou ${atual}/${limite} conversas WhatsApp neste mês. Novos envios estão bloqueados até o próximo ciclo ou aumento do limite.`
      : `O escritório já usou ${atual}/${limite} conversas WhatsApp neste mês (~80%).`

  await criarNotificacoes(db, {
    userIds: [ownerId],
    titulo,
    corpo,
    tipo: NOTIF_TIPO.whatsappLimite,
    categoria: 'sistema',
    officeId,
    link: '/clientes',
    meta: { atual, limite, tipo },
  })
}

/**
 * Envia template oficial. Sem envs → desligado. Sem opt-in → recusa.
 */
export async function enviarTemplateWhatsApp(
  db: AdminClient,
  input: EnviarTemplateInput,
): Promise<EnviarTemplateResult> {
  if (!whatsappHabilitado() || !whatsappConfig()) {
    return {
      ok: false,
      codigo: 'desligado',
      erro: 'WhatsApp Cloud API desligado (variáveis de ambiente ausentes)',
    }
  }

  const telefone = telefoneParaE164(input.telefoneE164)
  if (!telefone) {
    return { ok: false, codigo: 'telefone_invalido', erro: 'Telefone inválido' }
  }

  const consent = await obterConsentimentoCliente(db, input.clientId)
  if (!consent.optedInEm) {
    return {
      ok: false,
      codigo: 'sem_opt_in',
      erro: 'Cliente sem opt-in WhatsApp registrado',
    }
  }
  if (!consent.podeEnviar) {
    return {
      ok: false,
      codigo: 'opt_out',
      erro: 'Cliente pediu para parar de receber WhatsApp',
    }
  }

  const limite = await checarLimiteMensal(db, input.officeId)
  if (!limite.ok) {
    await marcarAvisoLimite(db, input.officeId, limite.mesRef, 'limite')
    await notificarLimiteEscritorio(
      db,
      input.officeId,
      limite.atual,
      limite.limite,
      'bloqueio',
    )
    return {
      ok: false,
      codigo: 'limite',
      erro: `Limite mensal de conversas WhatsApp atingido (${limite.atual}/${limite.limite})`,
      uso: { atual: limite.atual, limite: limite.limite },
    }
  }

  if (limite.pertoDoLimite) {
    const { data: usoRow } = await db
      .from('whatsapp_uso_mensal')
      .select('aviso_80_enviado_em')
      .eq('office_id', input.officeId)
      .eq('mes_ref', limite.mesRef)
      .maybeSingle()

    if (!usoRow?.aviso_80_enviado_em) {
      await marcarAvisoLimite(db, input.officeId, limite.mesRef, 'aviso_80')
      await notificarLimiteEscritorio(
        db,
        input.officeId,
        limite.atual,
        limite.limite,
        'aviso',
      )
    }
  }

  const categoria = input.categoria || 'utility'
  let conversaId: string | null = null
  let novaConversa = false
  try {
    const conv = await obterOuCriarConversa(db, {
      officeId: input.officeId,
      clientId: input.clientId,
      telefoneE164: telefone,
      categoria,
    })
    conversaId = conv.conversaId
    novaConversa = conv.nova
  } catch (e: unknown) {
    return {
      ok: false,
      codigo: 'config',
      erro: e instanceof Error ? e.message : 'falha ao registrar conversa',
    }
  }

  const { data: msgRow, error: msgErr } = await db
    .from('whatsapp_mensagens')
    .insert({
      office_id: input.officeId,
      client_id: input.clientId,
      conversa_id: conversaId,
      direcao: 'outbound',
      template_nome: WHATSAPP_TEMPLATE_NOMES[input.templateId],
      corpo: input.parametros.join(' | '),
      status: 'queued',
      telefone_e164: telefone,
      meta: {
        ...(input.meta || {}),
        template_id: input.templateId,
        opt_out_url: urlOptOutWhatsApp(input.clientId),
      } as Json,
    })
    .select('id')
    .single()

  if (msgErr || !msgRow) {
    return {
      ok: false,
      codigo: 'config',
      erro: msgErr?.message || 'falha ao gravar mensagem',
    }
  }

  const api = await enviarTemplateCloudApi({
    toE164: telefone,
    templateId: input.templateId,
    parametros: input.parametros,
  })

  if (!api.ok) {
    await db
      .from('whatsapp_mensagens')
      .update({
        status: 'failed',
        status_em: new Date().toISOString(),
        erro_mensagem: api.erro.slice(0, 500),
        meta: { erro_raw: api.raw } as Json,
      })
      .eq('id', msgRow.id)

    return { ok: false, codigo: 'api_erro', erro: api.erro }
  }

  await db
    .from('whatsapp_mensagens')
    .update({
      wamid: api.wamid,
      status: 'sent',
      status_em: new Date().toISOString(),
    })
    .eq('id', msgRow.id)

  return {
    ok: true,
    mensagemId: msgRow.id,
    wamid: api.wamid,
    conversaId,
    novaConversa,
  }
}

/** Helpers de parâmetros por template (ordem = {{1}}, {{2}}, …). */
export function paramsDocumentosPendentes(opts: {
  nomeCliente: string
  listaDocs: string
  linkPortal: string
  nomeEscritorio: string
}): string[] {
  return [
    opts.nomeCliente.slice(0, 60) || 'cliente',
    opts.listaDocs.slice(0, 200) || 'documentos pendentes',
    opts.linkPortal.slice(0, 200),
    opts.nomeEscritorio.slice(0, 60) || 'seu escritório',
  ]
}

export function paramsLembretePrazo(opts: {
  nomeCliente: string
  descricao: string
  dataPrazo: string
  nomeEscritorio: string
}): string[] {
  return [
    opts.nomeCliente.slice(0, 60) || 'cliente',
    opts.descricao.slice(0, 200) || 'compromisso',
    opts.dataPrazo.slice(0, 40),
    opts.nomeEscritorio.slice(0, 60) || 'seu escritório',
  ]
}

export function paramsAndamentoCaso(opts: {
  nomeCliente: string
  resumo: string
  nomeEscritorio: string
}): string[] {
  return [
    opts.nomeCliente.slice(0, 60) || 'cliente',
    opts.resumo.slice(0, 300) || 'atualização do caso',
    opts.nomeEscritorio.slice(0, 60) || 'seu escritório',
  ]
}

export function paramsLinkPortal(opts: {
  nomeCliente: string
  linkPortal: string
  nomeEscritorio: string
}): string[] {
  return [
    opts.nomeCliente.slice(0, 60) || 'cliente',
    opts.linkPortal.slice(0, 200),
    opts.nomeEscritorio.slice(0, 60) || 'seu escritório',
  ]
}

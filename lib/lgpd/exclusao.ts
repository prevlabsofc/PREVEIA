/**
 * Exclusão de dados de um cliente (LGPD): anexos Storage, resumos IA,
 * histórico de IA ligado ao cliente e documentos não assinados.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { asDbPatch, asRows } from '@/lib/supabase/as-db-patch'
import { criarNotificacoes } from '@/lib/notifications'

export type OrigemExclusao = 'manual' | 'retencao_cron'

export type ResumoExclusao = {
  anexosStorage: number
  anexosRegistro: number
  resumosIa: number
  documentos: number
  conversasIa: number
  falhas: string[]
}

export type ResultadoExclusaoCliente = {
  ok: boolean
  resumo: ResumoExclusao
  logId: string | null
  erro?: string
}

type ArquivoRow = {
  id: string
  bucket: string
  path: string
}

type DocRow = {
  id: string
  status: string | null
  access_token: string | null
  form_data: Record<string, unknown> | null
  title: string | null
}

/** Documento considerado “assinado” — não apagar na exclusão LGPD. */
export function documentoEstaAssinado(doc: {
  status?: string | null
  access_token?: string | null
  form_data?: Record<string, unknown> | null
}): boolean {
  const st = String(doc.status || '').toLowerCase()
  if (['assinado', 'signed', 'aceito', 'aprovado'].includes(st)) return true
  const fd = doc.form_data || {}
  if (fd.assinado === true || fd.aceito_em || fd.assinado_em) return true
  if (typeof fd.aceite_status === 'string' && fd.aceite_status === 'aceito') {
    return true
  }
  return false
}

async function apagarStorage(
  admin: SupabaseClient,
  itens: ArquivoRow[],
): Promise<{ ok: number; falhas: string[] }> {
  const falhas: string[] = []
  let ok = 0
  const porBucket = new Map<string, string[]>()
  for (const a of itens) {
    if (!a.bucket || !a.path) continue
    const list = porBucket.get(a.bucket) || []
    list.push(a.path)
    porBucket.set(a.bucket, list)
  }
  for (const [bucket, paths] of porBucket) {
    // remove em lotes de 50
    for (let i = 0; i < paths.length; i += 50) {
      const slice = paths.slice(i, i + 50)
      const { error } = await admin.storage.from(bucket).remove(slice)
      if (error) {
        falhas.push(`${bucket}: ${error.message}`)
      } else {
        ok += slice.length
      }
    }
  }
  return { ok, falhas }
}

/**
 * Apaga dados pessoais/anexos do cliente. Usa client admin (service role)
 * para Storage e limpeza cross-tabela; registra auditoria.
 */
export async function apagarDadosCliente(opts: {
  admin: SupabaseClient
  clientId: string
  officeId?: string | null
  acionadoPor?: string | null
  origem: OrigemExclusao
}): Promise<ResultadoExclusaoCliente> {
  const resumo: ResumoExclusao = {
    anexosStorage: 0,
    anexosRegistro: 0,
    resumosIa: 0,
    documentos: 0,
    conversasIa: 0,
    falhas: [],
  }

  const { data: clienteRaw, error: clienteErr } = await opts.admin
    .from('clients')
    .select('id, name, office_id, lawyer_id')
    .eq('id', opts.clientId)
    .maybeSingle()

  if (clienteErr || !clienteRaw) {
    return {
      ok: false,
      resumo,
      logId: null,
      erro: clienteErr?.message || 'Cliente não encontrado',
    }
  }

  const cliente = asRows<{
    id: string
    name: string | null
    office_id: string | null
    lawyer_id: string | null
  }>(clienteRaw)

  const officeId = opts.officeId ?? cliente.office_id

  // 1) Arquivos registrados (armazenamento_arquivos)
  const { data: arqs } = await opts.admin
    .from('armazenamento_arquivos')
    .select('id, bucket, path')
    .eq('client_id', opts.clientId)

  const arquivos = asRows<ArquivoRow[]>(arqs || [])
  const st = await apagarStorage(opts.admin, arquivos)
  resumo.anexosStorage += st.ok
  resumo.falhas.push(...st.falhas)

  if (arquivos.length) {
    const ids = arquivos.map((a) => a.id)
    const { error: delArq } = await opts.admin
      .from('armazenamento_arquivos')
      .delete()
      .in('id', ids)
    if (delArq) resumo.falhas.push(`armazenamento: ${delArq.message}`)
    else resumo.anexosRegistro = ids.length
  }

  // 2) Paths em form_data de documentos (bucket provas / anexos)
  const { data: docsRaw } = await opts.admin
    .from('documents')
    .select('id, status, access_token, form_data, title')
    .eq('client_id', opts.clientId)

  const docs = asRows<DocRow[]>(docsRaw || [])
  const pathsExtras: ArquivoRow[] = []
  for (const d of docs) {
    const fd = d.form_data || {}
    const bucket = typeof fd.storage_bucket === 'string' ? fd.storage_bucket : null
    const path = typeof fd.storage_path === 'string' ? fd.storage_path : null
    if (bucket && path) {
      pathsExtras.push({
        id: d.id,
        bucket,
        path,
      })
    }
  }
  const st2 = await apagarStorage(opts.admin, pathsExtras)
  resumo.anexosStorage += st2.ok
  resumo.falhas.push(...st2.falhas)

  // 3) Documentos não assinados
  const paraApagar = docs.filter((d) => !documentoEstaAssinado(d)).map((d) => d.id)
  if (paraApagar.length) {
    const { error: delDocs } = await opts.admin
      .from('documents')
      .delete()
      .in('id', paraApagar)
    if (delDocs) resumo.falhas.push(`documents: ${delDocs.message}`)
    else resumo.documentos = paraApagar.length
  }

  // 4) Resumos de anexos IA
  const { data: resumos, error: resErr } = await opts.admin
    .from('ia_anexos_resumo')
    .delete()
    .eq('client_id', opts.clientId)
    .select('id')

  if (resErr) {
    if (!/does not exist|schema cache|Could not find/i.test(resErr.message)) {
      resumo.falhas.push(`ia_anexos_resumo: ${resErr.message}`)
    }
  } else {
    resumo.resumosIa = (resumos || []).length
  }

  // 5) Conversas IA com fatos_fixos.cliente_id (melhor esforço)
  try {
    const { data: convs } = await opts.admin
      .from('ia_conversations')
      .select('id, fatos_fixos')
      .limit(500)

    const idsConv: string[] = []
    for (const c of asRows<
      { id: string; fatos_fixos: Record<string, unknown> | null }[]
    >(convs || [])) {
      const ff = c.fatos_fixos || {}
      const cid =
        (typeof ff.cliente_id === 'string' && ff.cliente_id) ||
        (typeof ff.client_id === 'string' && ff.client_id) ||
        null
      if (cid === opts.clientId) idsConv.push(c.id)
    }
    if (idsConv.length) {
      // Anonimiza fatos fixos em vez de apagar histórico inteiro do advogado
      for (const id of idsConv) {
        const { error } = await opts.admin
          .from('ia_conversations')
          .update(
            asDbPatch<'ia_conversations'>({
              fatos_fixos: {},
              contexto_resumo: '[Dados do cliente removidos — LGPD]',
            }),
          )
          .eq('id', id)
        if (!error) resumo.conversasIa += 1
      }
    }
  } catch (e) {
    resumo.falhas.push(
      `ia_conversations: ${e instanceof Error ? e.message : 'erro'}`,
    )
  }

  // 6) Log de auditoria
  let logId: string | null = null
  const { data: logRow, error: logErr } = await opts.admin
    .from('lgpd_exclusoes_log')
    .insert({
      office_id: officeId,
      client_id: opts.clientId,
      client_nome: cliente.name,
      acionado_por: opts.acionadoPor ?? null,
      origem: opts.origem,
      resumo: {
        anexosStorage: resumo.anexosStorage,
        anexosRegistro: resumo.anexosRegistro,
        resumosIa: resumo.resumosIa,
        documentos: resumo.documentos,
        conversasIa: resumo.conversasIa,
        falhas: resumo.falhas,
      },
    })
    .select('id')
    .maybeSingle()

  if (logErr) {
    if (!/does not exist|schema cache|Could not find/i.test(logErr.message)) {
      resumo.falhas.push(`log: ${logErr.message}`)
    }
  } else if (logRow && typeof (logRow as { id?: string }).id === 'string') {
    logId = (logRow as { id: string }).id
  }

  // 7) Notifica dono do escritório (manual ou cron)
  if (officeId) {
    const { data: office } = await opts.admin
      .from('offices')
      .select('owner_id, nome')
      .eq('id', officeId)
      .maybeSingle()
    const ownerId =
      office && typeof (office as { owner_id?: string }).owner_id === 'string'
        ? (office as { owner_id: string }).owner_id
        : null
    if (ownerId) {
      await criarNotificacoes(opts.admin, {
        userIds: [ownerId],
        titulo:
          opts.origem === 'retencao_cron'
            ? 'Anexos excluídos por retenção (LGPD)'
            : 'Dados do cliente apagados (LGPD)',
        tipo: 'warning',
        corpo: `Cliente: ${cliente.name || opts.clientId}. Anexos: ${resumo.anexosRegistro}, documentos: ${resumo.documentos}, resumos: ${resumo.resumosIa}.`,
        officeId,
        categoria: 'sistema',
        refId: opts.clientId,
        meta: { origem: opts.origem, resumo },
      })
    }
  }

  return {
    ok: resumo.falhas.length === 0,
    resumo,
    logId,
  }
}

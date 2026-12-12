/**
 * Contagem e checagem de espaço no servidor.
 * Escopo: igual à cota (office só em planos com equipe / escopoCota=office).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  limitesDoPlano,
  normalizarPlano,
  obterPlanoEfetivo,
  periodoAtualYm,
  type EscopoCota,
  type PlanoLimiteId,
} from '@/lib/planos/limites'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { asRows } from '@/lib/supabase/as-db-patch'
import { nivelAvisoEspaco, pctUso } from '@/lib/armazenamento/format'
import {
  BUCKET_ARMAZENAMENTO,
  MSG_ESPACO_CHEIO,
  type ArquivoArmazenamento,
  type ContextoArmazenamento,
  type CotaMensalArmazenamento,
  type TipoArquivoArmazenamento,
  type UsoArmazenamento,
} from '@/lib/armazenamento/tipos'
import {
  maxBytesDoTipo,
  tipoArquivoDeMimeNome,
  validarAnexoContraPlano,
} from '@/lib/armazenamento/validacao'

export type EscopoArmazenamento = {
  escopo: EscopoCota
  userId: string
  officeId: string | null
  officeIdRaiz: string | null
  planId: PlanoLimiteId
  planNome: string
  isSuperAdmin: boolean
}

function adminOu(client: SupabaseClient): SupabaseClient {
  return tryCreateAdminClient() ?? client
}

function colunaBytesTipo(tipo: TipoArquivoArmazenamento):
  | 'bytes_pdf'
  | 'bytes_imagem'
  | 'bytes_documento'
  | 'bytes_outro' {
  if (tipo === 'pdf') return 'bytes_pdf'
  if (tipo === 'imagem') return 'bytes_imagem'
  if (tipo === 'documento_gerado') return 'bytes_documento'
  return 'bytes_outro'
}

export async function resolverEscopoArmazenamento(
  supabase: SupabaseClient,
  userId: string,
): Promise<EscopoArmazenamento> {
  const { data: me } = await supabase
    .from('lawyers')
    .select('id, office_id, plan, is_super_admin')
    .eq('id', userId)
    .maybeSingle()

  const officeId = (me?.office_id as string | null) || null
  const isSuperAdmin = me?.is_super_admin === true

  if (officeId) {
    const efetivo = await obterPlanoEfetivo(officeId)
    const lim = limitesDoPlano(efetivo.planId)
    return {
      escopo: lim.escopoCota,
      userId,
      officeId,
      officeIdRaiz: efetivo.officeIdRaiz,
      planId: efetivo.planId,
      planNome: efetivo.planNome,
      isSuperAdmin,
    }
  }

  const planId = normalizarPlano((me?.plan as string | null) || 'trial')
  const lim = limitesDoPlano(planId)
  return {
    escopo: 'user',
    userId,
    officeId: null,
    officeIdRaiz: null,
    planId,
    planNome: lim.nome,
    isSuperAdmin,
  }
}

async function lerBytesCache(
  admin: SupabaseClient,
  escopo: EscopoArmazenamento,
): Promise<{
  bytes_usados: number
  bytes_pdf: number
  bytes_imagem: number
  bytes_documento: number
  bytes_outro: number
} | null> {
  if (escopo.escopo === 'office' && escopo.officeIdRaiz) {
    const { data, error } = await admin
      .from('armazenamento_uso')
      .select(
        'bytes_usados, bytes_pdf, bytes_imagem, bytes_documento, bytes_outro',
      )
      .eq('escopo', 'office')
      .eq('office_id', escopo.officeIdRaiz)
      .maybeSingle()
    if (error) return null
    if (!data) return null
    return asRows(data)
  }

  const { data, error } = await admin
    .from('armazenamento_uso')
    .select('bytes_usados, bytes_pdf, bytes_imagem, bytes_documento, bytes_outro')
    .eq('escopo', 'user')
    .eq('user_id', escopo.userId)
    .maybeSingle()
  if (error) return null
  if (!data) return null
  return asRows(data)
}

async function somarBytesRpc(
  admin: SupabaseClient,
  escopo: EscopoArmazenamento,
): Promise<number> {
  const { data, error } = await admin.rpc('armazenamento_somar_bytes', {
    p_escopo: escopo.escopo,
    p_user_id: escopo.escopo === 'user' ? escopo.userId : null,
    p_office_id:
      escopo.escopo === 'office' ? escopo.officeIdRaiz || escopo.officeId : null,
  })
  if (error) {
    // Migration ainda não aplicada: trata como 0 (não bloqueia produção).
    return 0
  }
  return Number(data) || 0
}

export async function obterUsoArmazenamento(
  supabase: SupabaseClient,
  userId: string,
): Promise<UsoArmazenamento> {
  const escopo = await resolverEscopoArmazenamento(supabase, userId)
  const lim = limitesDoPlano(escopo.planId)
  const admin = adminOu(supabase)

  const cache = await lerBytesCache(admin, escopo)
  let bytes = cache?.bytes_usados
  if (bytes == null) {
    bytes = await somarBytesRpc(admin, escopo)
  }

  const limite = lim.espacoBytes
  const pct = pctUso(bytes, limite)
  const nivel = nivelAvisoEspaco(bytes, limite)

  return {
    escopo: escopo.escopo,
    user_id: escopo.escopo === 'user' ? escopo.userId : null,
    office_id:
      escopo.escopo === 'office'
        ? escopo.officeIdRaiz || escopo.officeId
        : null,
    bytes_usados: bytes,
    bytes_pdf: cache?.bytes_pdf ?? 0,
    bytes_imagem: cache?.bytes_imagem ?? 0,
    bytes_documento: cache?.bytes_documento ?? 0,
    bytes_outro: cache?.bytes_outro ?? 0,
    limite_bytes: limite,
    pct,
    aviso80: nivel === 'aviso80' || nivel === 'aviso95' || nivel === 'cheio',
    aviso95: nivel === 'aviso95' || nivel === 'cheio',
    cheio: nivel === 'cheio' && !escopo.isSuperAdmin,
    planId: escopo.planId,
    planNome: escopo.planNome,
  }
}

export type ChecagemUpload =
  | {
      ok: true
      tipo: TipoArquivoArmazenamento
      uso: UsoArmazenamento
      escopo: EscopoArmazenamento
    }
  | {
      ok: false
      codigo:
        | 'espaco_cheio'
        | 'tamanho'
        | 'vazio'
        | 'cota_pdf'
        | 'cota_imagem'
        | 'tipo'
      message: string
      uso?: UsoArmazenamento
    }

export async function checarUploadAntes(
  supabase: SupabaseClient,
  userId: string,
  file: { name: string; size: number; type?: string },
): Promise<ChecagemUpload> {
  const escopo = await resolverEscopoArmazenamento(supabase, userId)
  if (escopo.isSuperAdmin) {
    const uso = await obterUsoArmazenamento(supabase, userId)
    const tipo = tipoArquivoDeMimeNome({ name: file.name, mime: file.type })
    return { ok: true, tipo, uso, escopo }
  }

  const valid = validarAnexoContraPlano(file, escopo.planId)
  if (!valid.ok) {
    return { ok: false, codigo: valid.codigo, message: valid.erro }
  }

  const uso = await obterUsoArmazenamento(supabase, userId)
  if (uso.bytes_usados + file.size > uso.limite_bytes) {
    return {
      ok: false,
      codigo: 'espaco_cheio',
      message: MSG_ESPACO_CHEIO,
      uso,
    }
  }

  const lim = limitesDoPlano(escopo.planId)
  const cota = await obterCotaMensal(supabase, escopo)
  if (valid.tipo === 'pdf' && lim.pdfPorMes != null) {
    if (cota.pdf_count >= lim.pdfPorMes) {
      return {
        ok: false,
        codigo: 'cota_pdf',
        message: `Limite mensal de PDFs atingido (${lim.pdfPorMes}).`,
        uso,
      }
    }
  }
  if (valid.tipo === 'imagem' && lim.imagemPorMes != null) {
    if (cota.imagem_count >= lim.imagemPorMes) {
      return {
        ok: false,
        codigo: 'cota_imagem',
        message: `Limite mensal de imagens atingido (${lim.imagemPorMes}).`,
        uso,
      }
    }
  }

  return { ok: true, tipo: valid.tipo, uso, escopo }
}

async function obterCotaMensal(
  supabase: SupabaseClient,
  escopo: EscopoArmazenamento,
): Promise<CotaMensalArmazenamento> {
  const lim = limitesDoPlano(escopo.planId)
  const periodo = periodoAtualYm()
  const admin = adminOu(supabase)
  const vazio: CotaMensalArmazenamento = {
    periodo,
    pdf_count: 0,
    imagem_count: 0,
    paginas_leitura: 0,
    pdf_limite: lim.pdfPorMes,
    imagem_limite: lim.imagemPorMes,
    paginas_limite: lim.paginasLeituraPorMes,
  }

  let q = admin
    .from('armazenamento_cota_mensal')
    .select('pdf_count, imagem_count, paginas_leitura, periodo')
    .eq('periodo', periodo)
    .eq('escopo', escopo.escopo)

  if (escopo.escopo === 'office') {
    q = q.eq('office_id', escopo.officeIdRaiz || escopo.officeId)
  } else {
    q = q.eq('user_id', escopo.userId)
  }

  const { data, error } = await q.maybeSingle()
  if (error || !data) return vazio
  const row = asRows<{
    pdf_count: number
    imagem_count: number
    paginas_leitura: number
    periodo: string
  }>(data)
  return {
    periodo: row.periodo,
    pdf_count: row.pdf_count || 0,
    imagem_count: row.imagem_count || 0,
    paginas_leitura: row.paginas_leitura || 0,
    pdf_limite: lim.pdfPorMes,
    imagem_limite: lim.imagemPorMes,
    paginas_limite: lim.paginasLeituraPorMes,
  }
}

export async function registrarArquivoAposUpload(
  supabase: SupabaseClient,
  opts: {
    userId: string
    path: string
    nome: string
    mime: string
    sizeBytes: number
    bucket?: string
    clientId?: string | null
    contexto?: ContextoArmazenamento
    tipo?: TipoArquivoArmazenamento
  },
): Promise<{ ok: true; arquivo: ArquivoArmazenamento } | { ok: false; error: string }> {
  const checagem = await checarUploadAntes(supabase, opts.userId, {
    name: opts.nome,
    size: opts.sizeBytes,
    type: opts.mime,
  })
  if (!checagem.ok) {
    return { ok: false, error: checagem.message }
  }

  const admin = adminOu(supabase)
  const tipo = opts.tipo || checagem.tipo
  const officeId =
    checagem.escopo.escopo === 'office'
      ? checagem.escopo.officeIdRaiz || checagem.escopo.officeId
      : checagem.escopo.officeId

  const insertRow = {
    lawyer_id: opts.userId,
    office_id: officeId,
    client_id: opts.clientId ?? null,
    bucket: opts.bucket || BUCKET_ARMAZENAMENTO,
    path: opts.path,
    nome: opts.nome,
    mime: opts.mime,
    size_bytes: opts.sizeBytes,
    tipo,
    contexto: opts.contexto || 'ia',
  }

  const { data, error } = await admin
    .from('armazenamento_arquivos')
    .insert(insertRow)
    .select('*')
    .maybeSingle()

  if (error) {
    return { ok: false, error: error.message }
  }

  await ajustarUsoCache(admin, checagem.escopo, tipo, opts.sizeBytes)
  await incrementarCotaMensal(admin, checagem.escopo, tipo)

  return { ok: true, arquivo: asRows<ArquivoArmazenamento>(data) }
}

async function ajustarUsoCache(
  admin: SupabaseClient,
  escopo: EscopoArmazenamento,
  tipo: TipoArquivoArmazenamento,
  deltaBytes: number,
): Promise<void> {
  const col = colunaBytesTipo(tipo)
  const cache = await lerBytesCache(admin, escopo)
  const base = cache || {
    bytes_usados: 0,
    bytes_pdf: 0,
    bytes_imagem: 0,
    bytes_documento: 0,
    bytes_outro: 0,
  }

  const next = {
    bytes_usados: Math.max(0, base.bytes_usados + deltaBytes),
    bytes_pdf: Math.max(0, base.bytes_pdf + (col === 'bytes_pdf' ? deltaBytes : 0)),
    bytes_imagem: Math.max(
      0,
      base.bytes_imagem + (col === 'bytes_imagem' ? deltaBytes : 0),
    ),
    bytes_documento: Math.max(
      0,
      base.bytes_documento + (col === 'bytes_documento' ? deltaBytes : 0),
    ),
    bytes_outro: Math.max(
      0,
      base.bytes_outro + (col === 'bytes_outro' ? deltaBytes : 0),
    ),
    updated_at: new Date().toISOString(),
  }

  if (escopo.escopo === 'office' && (escopo.officeIdRaiz || escopo.officeId)) {
    const officeId = escopo.officeIdRaiz || escopo.officeId
    const { data: existente } = await admin
      .from('armazenamento_uso')
      .select('id')
      .eq('escopo', 'office')
      .eq('office_id', officeId)
      .maybeSingle()
    const row = asRows<{ id: string } | null>(existente)
    if (row?.id) {
      await admin.from('armazenamento_uso').update(next).eq('id', row.id)
    } else {
      await admin.from('armazenamento_uso').insert({
        escopo: 'office',
        office_id: officeId,
        user_id: null,
        ...next,
      })
    }
    return
  }

  const { data: existente } = await admin
    .from('armazenamento_uso')
    .select('id')
    .eq('escopo', 'user')
    .eq('user_id', escopo.userId)
    .maybeSingle()
  const row = asRows<{ id: string } | null>(existente)
  if (row?.id) {
    await admin.from('armazenamento_uso').update(next).eq('id', row.id)
  } else {
    await admin.from('armazenamento_uso').insert({
      escopo: 'user',
      user_id: escopo.userId,
      office_id: null,
      ...next,
    })
  }
}

async function incrementarCotaMensal(
  admin: SupabaseClient,
  escopo: EscopoArmazenamento,
  tipo: TipoArquivoArmazenamento,
): Promise<void> {
  if (tipo !== 'pdf' && tipo !== 'imagem') return
  const periodo = periodoAtualYm()
  const atual = await obterCotaMensal(admin, escopo)
  const pdfInc = tipo === 'pdf' ? 1 : 0
  const imgInc = tipo === 'imagem' ? 1 : 0

  const patch = {
    pdf_count: atual.pdf_count + pdfInc,
    imagem_count: atual.imagem_count + imgInc,
    paginas_leitura: atual.paginas_leitura,
    updated_at: new Date().toISOString(),
  }

  if (escopo.escopo === 'office' && (escopo.officeIdRaiz || escopo.officeId)) {
    const officeId = escopo.officeIdRaiz || escopo.officeId
    const { data: existente } = await admin
      .from('armazenamento_cota_mensal')
      .select('id')
      .eq('escopo', 'office')
      .eq('office_id', officeId)
      .eq('periodo', periodo)
      .maybeSingle()
    const row = asRows<{ id: string } | null>(existente)
    if (row?.id) {
      await admin.from('armazenamento_cota_mensal').update(patch).eq('id', row.id)
    } else {
      await admin.from('armazenamento_cota_mensal').insert({
        escopo: 'office',
        office_id: officeId,
        user_id: null,
        periodo,
        ...patch,
      })
    }
    return
  }

  const { data: existente } = await admin
    .from('armazenamento_cota_mensal')
    .select('id')
    .eq('escopo', 'user')
    .eq('user_id', escopo.userId)
    .eq('periodo', periodo)
    .maybeSingle()
  const row = asRows<{ id: string } | null>(existente)
  if (row?.id) {
    await admin.from('armazenamento_cota_mensal').update(patch).eq('id', row.id)
  } else {
    await admin.from('armazenamento_cota_mensal').insert({
      escopo: 'user',
      user_id: escopo.userId,
      office_id: null,
      periodo,
      ...patch,
    })
  }
}

/** Move para lixeira e libera espaço na hora. */
export async function moverParaLixeira(
  supabase: SupabaseClient,
  opts: { userId: string; arquivoId: string },
): Promise<{ ok: true; liberado: number } | { ok: false; error: string }> {
  const escopo = await resolverEscopoArmazenamento(supabase, opts.userId)
  const admin = adminOu(supabase)

  const { data, error } = await admin
    .from('armazenamento_arquivos')
    .select('*')
    .eq('id', opts.arquivoId)
    .is('deleted_at', null)
    .maybeSingle()

  if (error || !data) {
    return { ok: false, error: error?.message || 'Arquivo não encontrado.' }
  }

  const arq = asRows<ArquivoArmazenamento>(data)
  if (
    arq.lawyer_id !== opts.userId &&
    !(
      escopo.escopo === 'office' &&
      arq.office_id &&
      (arq.office_id === escopo.officeIdRaiz || arq.office_id === escopo.officeId)
    )
  ) {
    return { ok: false, error: 'Sem permissão para apagar este arquivo.' }
  }

  const { error: upErr } = await admin
    .from('armazenamento_arquivos')
    .update({
      deleted_at: new Date().toISOString(),
      deleted_by: opts.userId,
    })
    .eq('id', opts.arquivoId)

  if (upErr) return { ok: false, error: upErr.message }

  await ajustarUsoCache(admin, escopo, arq.tipo, -arq.size_bytes)
  return { ok: true, liberado: arq.size_bytes }
}

/** Restaura da lixeira se houver espaço. */
export async function restaurarDaLixeira(
  supabase: SupabaseClient,
  opts: { userId: string; arquivoId: string },
): Promise<{ ok: true } | { ok: false; error: string; codigo?: string }> {
  const escopo = await resolverEscopoArmazenamento(supabase, opts.userId)
  const admin = adminOu(supabase)

  const { data, error } = await admin
    .from('armazenamento_arquivos')
    .select('*')
    .eq('id', opts.arquivoId)
    .not('deleted_at', 'is', null)
    .maybeSingle()

  if (error || !data) {
    return { ok: false, error: error?.message || 'Arquivo não está na lixeira.' }
  }

  const arq = asRows<ArquivoArmazenamento>(data)
  const uso = await obterUsoArmazenamento(supabase, opts.userId)
  if (!escopo.isSuperAdmin && uso.bytes_usados + arq.size_bytes > uso.limite_bytes) {
    return {
      ok: false,
      codigo: 'espaco_cheio',
      error: MSG_ESPACO_CHEIO,
    }
  }

  const { error: upErr } = await admin
    .from('armazenamento_arquivos')
    .update({ deleted_at: null, deleted_by: null })
    .eq('id', opts.arquivoId)

  if (upErr) return { ok: false, error: upErr.message }

  await ajustarUsoCache(admin, escopo, arq.tipo, arq.size_bytes)
  return { ok: true }
}

/** Exclusão definitiva (Storage + banco). Já não conta no espaço. */
export async function apagarDefinitivo(
  supabase: SupabaseClient,
  opts: { arquivoId: string; removerStorage?: boolean },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const admin = adminOu(supabase)
  const { data, error } = await admin
    .from('armazenamento_arquivos')
    .select('*')
    .eq('id', opts.arquivoId)
    .maybeSingle()

  if (error || !data) {
    return { ok: false, error: error?.message || 'Arquivo não encontrado.' }
  }

  const arq = asRows<ArquivoArmazenamento>(data)

  if (opts.removerStorage !== false) {
    await admin.storage.from(arq.bucket).remove([arq.path])
  }

  // Se ainda estava ativo, libera espaço.
  if (!arq.deleted_at) {
    const escopoFake: EscopoArmazenamento = {
      escopo: arq.office_id ? 'office' : 'user',
      userId: arq.lawyer_id,
      officeId: arq.office_id,
      officeIdRaiz: arq.office_id,
      planId: 'starter',
      planNome: '',
      isSuperAdmin: false,
    }
    await ajustarUsoCache(admin, escopoFake, arq.tipo, -arq.size_bytes)
  }

  const { error: delErr } = await admin
    .from('armazenamento_arquivos')
    .delete()
    .eq('id', opts.arquivoId)

  if (delErr) return { ok: false, error: delErr.message }
  return { ok: true }
}

export async function listarArquivos(
  supabase: SupabaseClient,
  opts: {
    userId: string
    lixeira?: boolean
    clientId?: string | null
    ordem?: 'maiores' | 'antigos' | 'recentes'
    limite?: number
  },
): Promise<ArquivoArmazenamento[]> {
  const escopo = await resolverEscopoArmazenamento(supabase, opts.userId)
  let q = supabase.from('armazenamento_arquivos').select('*')

  if (opts.lixeira) {
    q = q.not('deleted_at', 'is', null)
  } else {
    q = q.is('deleted_at', null)
  }

  if (escopo.escopo === 'office' && (escopo.officeIdRaiz || escopo.officeId)) {
    q = q.eq('office_id', escopo.officeIdRaiz || escopo.officeId)
  } else {
    q = q.eq('lawyer_id', opts.userId)
  }

  if (opts.clientId) q = q.eq('client_id', opts.clientId)

  if (opts.ordem === 'maiores') {
    q = q.order('size_bytes', { ascending: false })
  } else if (opts.ordem === 'antigos') {
    q = q.order('created_at', { ascending: true })
  } else {
    q = q.order('created_at', { ascending: false })
  }

  const { data, error } = await q.limit(opts.limite ?? 100)
  if (error || !data) return []
  return asRows<ArquivoArmazenamento[]>(data)
}

export async function urlAssinadaTemporaria(
  supabase: SupabaseClient,
  opts: { bucket: string; path: string; expiresIn?: number },
): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(opts.bucket)
    .createSignedUrl(opts.path, opts.expiresIn ?? 3600)
  if (error) return null
  return data?.signedUrl || null
}

export function maxBytesPermitido(
  plan: string | null | undefined,
  tipo: TipoArquivoArmazenamento,
): number {
  return maxBytesDoTipo(tipo, limitesDoPlano(plan))
}

export { obterCotaMensal }

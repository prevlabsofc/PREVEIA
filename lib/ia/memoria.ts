/**
 * Memória do Escritório — padrões jurídicos aprendidos (LGPD-safe).
 * Não guarda dados pessoais de clientes; só estilo, teses, preferências e rejeições.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export const TIPOS_MEMORIA = [
  'modelo',
  'estilo',
  'tese',
  'preferencia',
  'rejeicao',
] as const

export type TipoMemoria = (typeof TIPOS_MEMORIA)[number]
export type OrigemMemoria = 'automatico' | 'manual'

export type ItemMemoria = {
  id: string
  lawyer_id: string
  office_id: string | null
  tipo: TipoMemoria
  tipo_peca: string | null
  beneficio: string | null
  conteudo: string
  fonte_modelo_id: string | null
  compartilhado: boolean
  origem: OrigemMemoria
  usos_count: number
  meta: Record<string, unknown>
  created_at: string
  updated_at: string
}

export type PreferenciasMemoria = {
  ia_aprender: boolean
  ia_compartilhar_memoria_escritorio: boolean
}

export type PreferenciasMemoriaStatus = {
  preferencias: PreferenciasMemoria
  /** Colunas `ia_aprender` / `ia_compartilhar_memoria_escritorio` ausentes em `lawyers`. */
  migrationPendente: boolean
}

const PREFS_MEMORIA_DEFAULT: PreferenciasMemoria = {
  ia_aprender: true,
  ia_compartilhar_memoria_escritorio: false,
}

function erroIndicaMigrationPreferencias(message: string): boolean {
  return /ia_aprender|ia_compartilhar_memoria|column|does not exist|schema cache|Could not find/i.test(
    message,
  )
}

export type ResumoMemoriaGeracao = {
  texto: string
  aviso: string | null
  modeloSugerido: {
    id: string
    nome: string
    usos: number
  } | null
  itensUsados: string[]
  tokensEstimados: number
}

/** ~4 chars ≈ 1 token (heurística). Limite ~1500 tokens. */
export const MAX_TOKENS_MEMORIA = 1500
const MAX_CHARS_MEMORIA = MAX_TOKENS_MEMORIA * 4

const LABEL_TIPO: Record<TipoMemoria, string> = {
  modelo: 'Modelo próprio',
  estilo: 'Estilo de redação',
  tese: 'Tese / fundamentação',
  preferencia: 'Preferência',
  rejeicao: 'O que evitar',
}

// ---------------------------------------------------------------------------
// LGPD — sanitização
// ---------------------------------------------------------------------------

const RE_CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g
const RE_NB = /\bNB\s*[:.nº°]*\s*\d{7,12}\b/gi
const RE_RG = /\b\d{1,2}\.?\d{3}\.?\d{3}-?[\dXx]\b/g
const RE_CEP = /\b\d{5}-?\d{3}\b/g
const RE_EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi
const RE_TELEFONE = /\b(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?\d{4,5}[-\s]?\d{4}\b/g
const RE_NASC = /\bnasc(?:ido|imento)?(?:\s+em)?\s*:?\s*\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/gi
const RE_ENDERECO =
  /\b(?:rua|av\.?|avenida|travessa|alameda|rodovia|estrada|praça|praca)\s+[^\n,;.]{3,80}/gi
const RE_NOME_COMPLETO =
  /\b(?:Sr\.?|Sra\.?|Dr\.?|Dra\.?)?\s*[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]+(?:\s+(?:de|da|do|das|dos|e)\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]+){1,5}\b/g

/** Remove PII de cliente; preserva referências jurídicas (Súmula, Lei, art.). */
export function sanitizarConteudoMemoria(texto: string): string {
  let t = String(texto || '')
  t = t.replace(RE_CPF, '[CPF omitido]')
  t = t.replace(RE_NB, '[NB omitido]')
  t = t.replace(RE_RG, '[RG omitido]')
  t = t.replace(RE_CEP, '[CEP omitido]')
  t = t.replace(RE_EMAIL, '[e-mail omitido]')
  t = t.replace(RE_TELEFONE, '[telefone omitido]')
  t = t.replace(RE_NASC, '[data omitida]')
  t = t.replace(RE_ENDERECO, '[endereço omitido]')
  // Nomes completos genéricos — só se não parecer citação jurídica
  t = t.replace(RE_NOME_COMPLETO, (m) => {
    const lower = m.toLowerCase()
    if (
      /s[uú]mula|tema\s+\d|stj|stf|trf|inss|lei\s|art\.|artigo|minist[eé]rio|ju[ií]zo|excelent[ií]ssim/i.test(
        lower,
      )
    ) {
      return m
    }
    // Mantém "Dr. Kauã" em nomes de modelo (curtos, com título)
    if (/^(Dr\.?|Dra\.?)\s+\S+$/i.test(m.trim()) && m.trim().split(/\s+/).length <= 2) {
      return m
    }
    return '[nome omitido]'
  })
  return t.replace(/\s{2,}/g, ' ').trim()
}

export function estimarTokens(texto: string): number {
  return Math.ceil(String(texto || '').length / 4)
}

export function rotuloTipoMemoria(tipo: TipoMemoria): string {
  return LABEL_TIPO[tipo] || tipo
}

export function ehTipoMemoria(v: unknown): v is TipoMemoria {
  return TIPOS_MEMORIA.includes(v as TipoMemoria)
}

function normalizeItem(row: Record<string, unknown>): ItemMemoria | null {
  if (!row?.id || !row.lawyer_id || !row.tipo || !row.conteudo) return null
  if (!ehTipoMemoria(row.tipo)) return null
  return {
    id: String(row.id),
    lawyer_id: String(row.lawyer_id),
    office_id: row.office_id ? String(row.office_id) : null,
    tipo: row.tipo,
    tipo_peca: row.tipo_peca ? String(row.tipo_peca) : null,
    beneficio: row.beneficio ? String(row.beneficio) : null,
    conteudo: String(row.conteudo),
    fonte_modelo_id: row.fonte_modelo_id ? String(row.fonte_modelo_id) : null,
    compartilhado: Boolean(row.compartilhado),
    origem: row.origem === 'manual' ? 'manual' : 'automatico',
    usos_count: Number(row.usos_count || 0),
    meta:
      row.meta && typeof row.meta === 'object' && !Array.isArray(row.meta)
        ? (row.meta as Record<string, unknown>)
        : {},
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || ''),
  }
}

// ---------------------------------------------------------------------------
// Preferências
// ---------------------------------------------------------------------------

export async function carregarPreferenciasMemoriaStatus(
  supabase: SupabaseClient,
  lawyerId: string,
): Promise<PreferenciasMemoriaStatus> {
  const { data, error } = await supabase
    .from('lawyers')
    .select('ia_aprender, ia_compartilhar_memoria_escritorio')
    .eq('id', lawyerId)
    .maybeSingle()
  if (error) {
    return {
      preferencias: { ...PREFS_MEMORIA_DEFAULT },
      migrationPendente: erroIndicaMigrationPreferencias(error.message),
    }
  }
  if (!data) {
    return { preferencias: { ...PREFS_MEMORIA_DEFAULT }, migrationPendente: false }
  }
  return {
    preferencias: {
      ia_aprender: data.ia_aprender !== false,
      ia_compartilhar_memoria_escritorio: Boolean(
        data.ia_compartilhar_memoria_escritorio,
      ),
    },
    migrationPendente: false,
  }
}

export async function carregarPreferenciasMemoria(
  supabase: SupabaseClient,
  lawyerId: string,
): Promise<PreferenciasMemoria> {
  const { preferencias } = await carregarPreferenciasMemoriaStatus(supabase, lawyerId)
  return preferencias
}

export async function salvarPreferenciasMemoria(
  supabase: SupabaseClient,
  lawyerId: string,
  prefs: Partial<PreferenciasMemoria>,
): Promise<{ ok: boolean; error?: string; migrationPendente?: boolean }> {
  const patch: Record<string, unknown> = {}
  if (prefs.ia_aprender !== undefined) patch.ia_aprender = Boolean(prefs.ia_aprender)
  if (prefs.ia_compartilhar_memoria_escritorio !== undefined) {
    patch.ia_compartilhar_memoria_escritorio = Boolean(
      prefs.ia_compartilhar_memoria_escritorio,
    )
  }
  if (!Object.keys(patch).length) return { ok: true }
  // Upsert por usuário: atualiza colunas independentes em lawyers (id = auth.uid).
  const { error } = await supabase.from('lawyers').update(patch).eq('id', lawyerId)
  if (error) {
    return {
      ok: false,
      error: error.message,
      migrationPendente: erroIndicaMigrationPreferencias(error.message),
    }
  }
  return { ok: true }
}

// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------

export async function listarMemoria(
  supabase: SupabaseClient,
  opts?: {
    lawyerId?: string
    tipo?: TipoMemoria | null
    tipoPeca?: string | null
    beneficio?: string | null
    limite?: number
  },
): Promise<{ data: ItemMemoria[]; error: string | null }> {
  let q = supabase
    .from('ia_memoria')
    .select('*')
    .order('origem', { ascending: false }) // manual antes de automatico (lexicográfico: m > a)
    .order('updated_at', { ascending: false })
    .limit(Math.min(Math.max(opts?.limite || 200, 1), 500))

  if (opts?.lawyerId) q = q.eq('lawyer_id', opts.lawyerId)
  if (opts?.tipo) q = q.eq('tipo', opts.tipo)
  if (opts?.tipoPeca) q = q.eq('tipo_peca', opts.tipoPeca)
  if (opts?.beneficio) q = q.eq('beneficio', opts.beneficio)

  const { data, error } = await q
  if (error) {
    // Tabela ainda não migrada
    if (/ia_memoria|column|schema/i.test(error.message)) {
      return { data: [], error: null }
    }
    return { data: [], error: error.message }
  }
  const items = (data || [])
    .map((r) => normalizeItem(r as Record<string, unknown>))
    .filter((x): x is ItemMemoria => !!x)
  // Garante manual > automatico
  items.sort((a, b) => {
    if (a.origem !== b.origem) return a.origem === 'manual' ? -1 : 1
    return String(b.updated_at).localeCompare(String(a.updated_at))
  })
  return { data: items, error: null }
}

export type NovoItemMemoria = {
  lawyer_id: string
  office_id?: string | null
  tipo: TipoMemoria
  conteudo: string
  tipo_peca?: string | null
  beneficio?: string | null
  fonte_modelo_id?: string | null
  compartilhado?: boolean
  origem?: OrigemMemoria
  meta?: Record<string, unknown>
}

export async function upsertItemMemoria(
  supabase: SupabaseClient,
  item: NovoItemMemoria,
  opts?: { dedupeKey?: string },
): Promise<{ data: ItemMemoria | null; error: string | null }> {
  const conteudo = sanitizarConteudoMemoria(item.conteudo)
  if (!conteudo || conteudo.length < 8) {
    return { data: null, error: 'conteudo_vazio_apos_sanitizacao' }
  }

  const prefs = await carregarPreferenciasMemoria(supabase, item.lawyer_id)
  if (!prefs.ia_aprender && item.origem !== 'manual') {
    return { data: null, error: null }
  }

  const compartilhado =
    item.compartilhado ??
    (prefs.ia_compartilhar_memoria_escritorio && Boolean(item.office_id))

  // Dedup: mesmo tipo + tipo_peca + fonte + trecho similar
  if (opts?.dedupeKey || item.fonte_modelo_id || item.tipo === 'modelo') {
    let q = supabase
      .from('ia_memoria')
      .select('id, conteudo, usos_count, meta')
      .eq('lawyer_id', item.lawyer_id)
      .eq('tipo', item.tipo)
      .limit(20)
    if (item.fonte_modelo_id) q = q.eq('fonte_modelo_id', item.fonte_modelo_id)
    if (item.tipo_peca) q = q.eq('tipo_peca', item.tipo_peca)
    const { data: existentes } = await q
    const chave = (opts?.dedupeKey || conteudo.slice(0, 120)).toLowerCase()
    const hit = (existentes || []).find((e) => {
      const c = String(e.conteudo || '').toLowerCase()
      const metaKey = String((e.meta as Record<string, unknown>)?.dedupe || '')
      return c.includes(chave.slice(0, 60)) || metaKey === chave || c.slice(0, 80) === chave.slice(0, 80)
    })
    if (hit?.id) {
      const meta = {
        ...((hit.meta as Record<string, unknown>) || {}),
        ...(item.meta || {}),
        dedupe: chave,
      }
      const { data, error } = await supabase
        .from('ia_memoria')
        .update({
          conteudo,
          compartilhado,
          office_id: item.office_id ?? null,
          beneficio: item.beneficio ?? null,
          origem: item.origem || 'automatico',
          meta,
          updated_at: new Date().toISOString(),
        })
        .eq('id', hit.id)
        .select('*')
        .single()
      if (error) return { data: null, error: error.message }
      return { data: normalizeItem(data as Record<string, unknown>), error: null }
    }
  }

  const row = {
    lawyer_id: item.lawyer_id,
    office_id: item.office_id ?? null,
    tipo: item.tipo,
    tipo_peca: item.tipo_peca ?? null,
    beneficio: item.beneficio ?? null,
    conteudo,
    fonte_modelo_id: item.fonte_modelo_id ?? null,
    compartilhado,
    origem: item.origem || 'automatico',
    meta: { ...(item.meta || {}), dedupe: opts?.dedupeKey || conteudo.slice(0, 120).toLowerCase() },
  }

  const { data, error } = await supabase
    .from('ia_memoria')
    .insert(row)
    .select('*')
    .single()
  if (error) {
    if (/ia_memoria|column|schema/i.test(error.message)) {
      return { data: null, error: null }
    }
    return { data: null, error: error.message }
  }
  return { data: normalizeItem(data as Record<string, unknown>), error: null }
}

export async function atualizarItemMemoria(
  supabase: SupabaseClient,
  id: string,
  lawyerId: string,
  patch: Partial<{
    conteudo: string
    tipo: TipoMemoria
    tipo_peca: string | null
    beneficio: string | null
    compartilhado: boolean
    origem: OrigemMemoria
    meta: Record<string, unknown>
  }>,
): Promise<{ data: ItemMemoria | null; error: string | null }> {
  const upd: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (patch.conteudo !== undefined) {
    upd.conteudo = sanitizarConteudoMemoria(patch.conteudo)
  }
  if (patch.tipo !== undefined && ehTipoMemoria(patch.tipo)) upd.tipo = patch.tipo
  if (patch.tipo_peca !== undefined) upd.tipo_peca = patch.tipo_peca
  if (patch.beneficio !== undefined) upd.beneficio = patch.beneficio
  if (patch.compartilhado !== undefined) upd.compartilhado = Boolean(patch.compartilhado)
  if (patch.origem !== undefined) upd.origem = patch.origem
  if (patch.meta !== undefined) upd.meta = patch.meta
  // Edição manual sempre vira origem manual (prioridade)
  if (patch.conteudo !== undefined || patch.tipo !== undefined) {
    upd.origem = 'manual'
  }

  const { data, error } = await supabase
    .from('ia_memoria')
    .update(upd)
    .eq('id', id)
    .eq('lawyer_id', lawyerId)
    .select('*')
    .single()
  if (error) return { data: null, error: error.message }
  return { data: normalizeItem(data as Record<string, unknown>), error: null }
}

export async function apagarItemMemoria(
  supabase: SupabaseClient,
  id: string,
  lawyerId: string,
): Promise<{ ok: boolean; error: string | null }> {
  const { error } = await supabase
    .from('ia_memoria')
    .delete()
    .eq('id', id)
    .eq('lawyer_id', lawyerId)
  if (error) return { ok: false, error: error.message }
  return { ok: true, error: null }
}

export async function esquecerTudoMemoria(
  supabase: SupabaseClient,
  lawyerId: string,
): Promise<{ ok: boolean; apagados: number; error: string | null }> {
  const { data, error } = await supabase
    .from('ia_memoria')
    .delete()
    .eq('lawyer_id', lawyerId)
    .select('id')
  if (error) return { ok: false, apagados: 0, error: error.message }
  return { ok: true, apagados: (data || []).length, error: null }
}

export async function compartilharTodosComEscritorio(
  supabase: SupabaseClient,
  lawyerId: string,
  officeId: string,
  ligar: boolean,
): Promise<{ ok: boolean; error: string | null }> {
  const prefs = await salvarPreferenciasMemoria(supabase, lawyerId, {
    ia_compartilhar_memoria_escritorio: ligar,
  })
  if (!prefs.ok) return { ok: false, error: prefs.error || 'falha_prefs' }

  const { error } = await supabase
    .from('ia_memoria')
    .update({
      compartilhado: ligar,
      office_id: officeId,
      updated_at: new Date().toISOString(),
    })
    .eq('lawyer_id', lawyerId)
  if (error) return { ok: false, error: error.message }
  return { ok: true, error: null }
}

// ---------------------------------------------------------------------------
// Aprendizado a partir de modelos / correções
// ---------------------------------------------------------------------------

/** Extrai padrões de estilo de um texto de modelo (já sem dados de cliente). */
export function extrairPadroesEstilo(textoModelo: string): string[] {
  const t = sanitizarConteudoMemoria(textoModelo)
  if (!t || t.length < 40) return []
  const pads: string[] = []

  const abertura = t.slice(0, 280).replace(/\s+/g, ' ').trim()
  if (abertura.length > 40) {
    pads.push(`Abertura típica: ${abertura}`)
  }

  const fechoMatch = t.match(
    /(?:Nestes termos|Termos em que|Pede deferimento|É o que se requer)[\s\S]{0,200}/i,
  )
  if (fechoMatch) {
    pads.push(`Fecho típico: ${sanitizarConteudoMemoria(fechoMatch[0]).slice(0, 220)}`)
  }

  const pedidos = [
    ...t.matchAll(/(?:^|\n)\s*(?:[IVXLC]+\s*[-–.)]|Pedido\s+[IVXLC\d]+|REQUER)[^\n]{10,160}/gi),
  ]
    .map((m) => sanitizarConteudoMemoria(m[0]).replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 6)
  if (pedidos.length) {
    pads.push(`Ordem/forma dos pedidos: ${pedidos.join(' | ')}`)
  }

  const usaCaixaAlta = (t.match(/\b[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{4,}\b/g) || []).length > 8
  const usaNegritoHint = /\*\*|__|<b>|NEGRITO/i.test(t)
  pads.push(
    `Formatação: ${usaCaixaAlta ? 'usa caixa alta em títulos/pedidos' : 'pouca caixa alta'}; ${
      usaNegritoHint ? 'usa negrito/destaque' : 'destaques discretos'
    }. Tamanho típico ~${Math.round(t.length / 100) * 100} caracteres.`,
  )

  const qualificacao = t.match(
    /(?:brasileir[oa]|segurad[oa]|trabalhador(?:a)?\s+rural|qualifica(?:da|do)?\s+como)[^\n.]{10,120}/i,
  )
  if (qualificacao) {
    pads.push(`Forma de qualificar a parte: ${sanitizarConteudoMemoria(qualificacao[0])}`)
  }

  const juizo = t.match(
    /(?:Excelent[ií]ssim[oa]\s+Senhor(?:a)?\s+Doutor(?:a)?|MM\.?\s*Ju[ií]z)[^\n.]{0,80}/i,
  )
  if (juizo) {
    pads.push(`Tratamento ao juízo: ${sanitizarConteudoMemoria(juizo[0])}`)
  }

  return pads.slice(0, 8)
}

export function extrairTesesDoTexto(textoModelo: string): string[] {
  const t = sanitizarConteudoMemoria(textoModelo)
  const hits = [
    ...t.matchAll(
      /(?:S[uú]mula\s+(?:n[ºo.]?\s*)?\d+[^\n.]{0,100}|Tema\s+\d+\s+do\s+(?:STJ|STF|TNU)[^\n.]{0,80}|art(?:igo|\.)\s*\d+[ºoª]?(?:\s*,?\s*(?:§|par[aá]grafo)[^\n.]{0,40})?(?:\s*da\s+Lei[^\n.]{0,60})?|Lei\s+(?:n[ºo.]?\s*)?[\d./]+[^\n.]{0,60})/gi,
    ),
  ]
  const uniq = new Set<string>()
  for (const m of hits) {
    const s = sanitizarConteudoMemoria(m[0]).replace(/\s+/g, ' ').trim()
    if (s.length >= 12) uniq.add(s.slice(0, 200))
  }
  return [...uniq].slice(0, 12)
}

export async function aprenderComModeloPessoal(
  supabase: SupabaseClient,
  opts: {
    lawyerId: string
    officeId?: string | null
    modeloId: string
    nomeModelo: string
    tipoPeca?: string | null
    beneficio?: string | null
    previewTexto?: string | null
    usosCount?: number
  },
): Promise<void> {
  const prefs = await carregarPreferenciasMemoria(supabase, opts.lawyerId)
  if (!prefs.ia_aprender) return

  const nome = sanitizarConteudoMemoria(opts.nomeModelo || 'Modelo pessoal')
  const tipoPeca = opts.tipoPeca || 'peticao'
  const beneficio = opts.beneficio || null

  await upsertItemMemoria(
    supabase,
    {
      lawyer_id: opts.lawyerId,
      office_id: opts.officeId,
      tipo: 'modelo',
      tipo_peca: tipoPeca,
      beneficio,
      fonte_modelo_id: opts.modeloId,
      conteudo: `Modelo próprio "${nome}" (tipo: ${tipoPeca}${
        beneficio ? `, benefício: ${beneficio}` : ''
      }). Usos: ${opts.usosCount ?? 0}.`,
      origem: 'automatico',
      meta: { nome_modelo: nome, usos: opts.usosCount ?? 0 },
    },
    { dedupeKey: `modelo:${opts.modeloId}` },
  )

  const texto = String(opts.previewTexto || '')
  if (texto.length > 80) {
    const estilos = extrairPadroesEstilo(texto)
    for (const e of estilos) {
      await upsertItemMemoria(
        supabase,
        {
          lawyer_id: opts.lawyerId,
          office_id: opts.officeId,
          tipo: 'estilo',
          tipo_peca: tipoPeca,
          beneficio,
          fonte_modelo_id: opts.modeloId,
          conteudo: e,
          origem: 'automatico',
          meta: { nome_modelo: nome },
        },
        { dedupeKey: `estilo:${opts.modeloId}:${e.slice(0, 40)}` },
      )
    }
    const teses = extrairTesesDoTexto(texto)
    for (const tese of teses) {
      await upsertItemMemoria(
        supabase,
        {
          lawyer_id: opts.lawyerId,
          office_id: opts.officeId,
          tipo: 'tese',
          tipo_peca: tipoPeca,
          beneficio,
          fonte_modelo_id: opts.modeloId,
          conteudo: `${tese} (fonte: modelo "${nome}")`,
          origem: 'automatico',
          meta: { nome_modelo: nome, fonte: tese },
        },
        { dedupeKey: `tese:${opts.modeloId}:${tese.slice(0, 50)}` },
      )
    }
  }
}

export async function aprenderCorrecao(
  supabase: SupabaseClient,
  opts: {
    lawyerId: string
    officeId?: string | null
    aprovada: boolean
    titulo: string
    trechoAtual?: string | null
    trechoProposto?: string | null
    tipoPeca?: string | null
    beneficio?: string | null
  },
): Promise<void> {
  const prefs = await carregarPreferenciasMemoria(supabase, opts.lawyerId)
  if (!prefs.ia_aprender) return

  const titulo = sanitizarConteudoMemoria(opts.titulo || 'correção')
  if (opts.aprovada) {
    const proposto = sanitizarConteudoMemoria(opts.trechoProposto || '').slice(0, 400)
    await upsertItemMemoria(
      supabase,
      {
        lawyer_id: opts.lawyerId,
        office_id: opts.officeId,
        tipo: 'preferencia',
        tipo_peca: opts.tipoPeca || null,
        beneficio: opts.beneficio || null,
        conteudo: proposto
          ? `Prefere: ${titulo}. Exemplo aprovado: ${proposto}`
          : `Prefere: ${titulo}`,
        origem: 'automatico',
        meta: { titulo },
      },
      { dedupeKey: `pref:${titulo.slice(0, 60)}` },
    )
  } else {
    const atual = sanitizarConteudoMemoria(opts.trechoAtual || opts.trechoProposto || '').slice(
      0,
      300,
    )
    await upsertItemMemoria(
      supabase,
      {
        lawyer_id: opts.lawyerId,
        office_id: opts.officeId,
        tipo: 'rejeicao',
        tipo_peca: opts.tipoPeca || null,
        beneficio: opts.beneficio || null,
        conteudo: atual
          ? `Não sugerir de novo: ${titulo}. Trecho rejeitado: ${atual}`
          : `Não sugerir de novo: ${titulo}`,
        origem: 'automatico',
        meta: { titulo },
      },
      { dedupeKey: `rej:${titulo.slice(0, 60)}` },
    )
  }
}

// ---------------------------------------------------------------------------
// Resumo para geração (~1500 tokens)
// ---------------------------------------------------------------------------

function relevanciaItem(
  item: ItemMemoria,
  tipoPeca: string | null,
  beneficio: string | null,
): number {
  let score = item.origem === 'manual' ? 100 : 40
  if (tipoPeca && item.tipo_peca === tipoPeca) score += 30
  else if (tipoPeca && item.tipo_peca && item.tipo_peca.includes(tipoPeca)) score += 15
  if (beneficio && item.beneficio && item.beneficio === beneficio) score += 25
  if (item.tipo === 'rejeicao') score += 10
  if (item.tipo === 'estilo') score += 8
  if (item.tipo === 'tese') score += 6
  if (item.tipo === 'modelo') score += 5
  score += Math.min(item.usos_count, 10)
  return score
}

export async function resumoMemoriaParaGeracao(
  supabase: SupabaseClient,
  opts: {
    lawyerId: string
    tipoPeca?: string | null
    beneficio?: string | null
    usarMemoria?: boolean
  },
): Promise<ResumoMemoriaGeracao> {
  const vazio: ResumoMemoriaGeracao = {
    texto: '',
    aviso: null,
    modeloSugerido: null,
    itensUsados: [],
    tokensEstimados: 0,
  }

  if (opts.usarMemoria === false) return vazio

  const prefs = await carregarPreferenciasMemoria(supabase, opts.lawyerId)
  // Mesmo com aprender=false, itens manuais/existentes ainda podem ser usados
  const { data: items } = await listarMemoria(supabase, {
    limite: 120,
  })
  if (!items.length) return vazio

  const tipoPeca = opts.tipoPeca || null
  const beneficio = opts.beneficio || null

  const ranked = [...items]
    .map((it) => ({ it, score: relevanciaItem(it, tipoPeca, beneficio) }))
    .filter(({ it, score }) => {
      // Inclui gerais (sem tipo_peca) e do mesmo tipo
      if (!tipoPeca) return true
      if (!it.tipo_peca) return score >= 40
      return (
        it.tipo_peca === tipoPeca ||
        it.tipo_peca.includes(tipoPeca) ||
        tipoPeca.includes(it.tipo_peca) ||
        score >= 70
      )
    })
    .sort((a, b) => b.score - a.score)

  const linhas: string[] = [
    'MEMÓRIA DO ADVOGADO (aplicar estilo/teses; respeitar rejeições; priorizar itens manuais):',
  ]
  const usados: string[] = []
  let chars = linhas[0].length
  let modeloNome: string | null = null
  let modeloId: string | null = null
  let modeloUsos = 0

  for (const { it } of ranked) {
    const linha = `- [${rotuloTipoMemoria(it.tipo)}${it.origem === 'manual' ? ', manual' : ''}] ${it.conteudo}`
    if (chars + linha.length + 1 > MAX_CHARS_MEMORIA) break
    linhas.push(linha)
    usados.push(it.id)
    chars += linha.length + 1

    if (it.tipo === 'modelo' && !modeloId) {
      modeloId = it.fonte_modelo_id
      modeloNome = String(it.meta?.nome_modelo || it.conteudo.match(/"([^"]+)"/)?.[1] || 'modelo próprio')
      modeloUsos = Number(it.meta?.usos ?? it.usos_count ?? 0)
    }
  }

  if (usados.length === 0) return vazio

  const texto = linhas.join('\n')
  const aviso = modeloNome
    ? `Usei seu estilo e o modelo '${modeloNome}'`
    : 'Usei seu estilo e preferências da memória'

  return {
    texto,
    aviso,
    modeloSugerido: modeloId
      ? { id: modeloId, nome: modeloNome || 'Modelo próprio', usos: modeloUsos }
      : null,
    itensUsados: usados,
    tokensEstimados: estimarTokens(texto),
  }
}

/** Lista modelos clonados (itens tipo=modelo) para a IA Geral. */
export async function listarModelosNaMemoria(
  supabase: SupabaseClient,
  lawyerId: string,
): Promise<
  Array<{
    id: string
    nome: string
    tipo_peca: string | null
    beneficio: string | null
    usos: number
    fonte_modelo_id: string | null
    compartilhado: boolean
    created_at: string
  }>
> {
  const { data } = await listarMemoria(supabase, {
    lawyerId,
    tipo: 'modelo',
    limite: 50,
  })
  return data.map((it) => ({
    id: it.id,
    nome: String(it.meta?.nome_modelo || it.conteudo.match(/"([^"]+)"/)?.[1] || 'Modelo'),
    tipo_peca: it.tipo_peca,
    beneficio: it.beneficio,
    usos: Number(it.meta?.usos ?? it.usos_count ?? 0),
    fonte_modelo_id: it.fonte_modelo_id,
    compartilhado: it.compartilhado,
    created_at: it.created_at,
  }))
}

export function descricaoSimplesItem(item: ItemMemoria): string {
  const base = rotuloTipoMemoria(item.tipo)
  const escopo = [
    item.tipo_peca,
    item.beneficio,
    item.origem === 'manual' ? 'editado por você' : null,
    item.compartilhado ? 'compartilhado com o escritório' : null,
  ]
    .filter(Boolean)
    .join(' · ')
  return escopo ? `${base} — ${escopo}` : base
}

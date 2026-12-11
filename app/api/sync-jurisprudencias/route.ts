import { createClient } from '@supabase/supabase-js'
import { createHash } from 'crypto'
import { requireSuperAdminRequest } from '@/lib/auth/require-super-admin-request'
import { executarOuEnfileirar } from '@/lib/ia/batches'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

type FeedItem = {
  tribunal?: string
  tipo?: string
  numero?: string
  assunto: string
  ementa: string
  relevancia?: number
  data_julgamento?: string | null
  url_original?: string | null
  chave_externa?: string | null
}

function admin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

function autorizar(req: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const auth = req.headers.get('authorization') || ''
  const bearer = auth.replace(/^Bearer\s+/i, '').trim()
  const header = req.headers.get('x-cron-secret') || ''
  // Vercel Cron envia Authorization: Bearer <CRON_SECRET> quando configurado.
  return bearer === secret || header === secret
}

function chaveDe(item: FeedItem): string {
  if (item.chave_externa) return item.chave_externa
  const base = [
    (item.tribunal || '').trim().toUpperCase(),
    (item.numero || '').trim(),
    (item.assunto || '').trim().toLowerCase(),
  ].join('|')
  return createHash('sha256').update(base || item.ementa.slice(0, 200)).digest('hex').slice(0, 40)
}

async function carregarFeed(): Promise<FeedItem[]> {
  const feedUrl = process.env.JURISPRUDENCIA_FEED_URL
  if (!feedUrl) return []
  const res = await fetch(feedUrl, {
    headers: { Accept: 'application/json' },
    next: { revalidate: 0 },
  })
  if (!res.ok) throw new Error(`Feed HTTP ${res.status}`)
  const data = await res.json()
  const lista = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : []
  return lista.filter((x: FeedItem) => x?.assunto && x?.ementa) as FeedItem[]
}

type NovoJuris = { id: string; assunto: string; ementa: string; tribunal: string; numero: string }

const ENRICH_SYSTEM = `Você resume jurisprudência previdenciária brasileira para indexação interna.
Responda APENAS JSON: {"resumo":"até 3 frases","tags":["tag1","tag2"]}
Tags: previdenciário, INSS, aposentadoria, BPC, benefício, recurso, etc. Máx. 6 tags.`

async function enriquecerNovosEmBatch(novos: NovoJuris[]): Promise<string | null> {
  if (process.env.JURIS_IA_ENRICH !== 'true' || novos.length === 0) return null
  const limite = novos.slice(0, 20)
  try {
    const exec = await executarOuEnfileirar({
      acao: 'jurisprudencia',
      forceSync: false,
      items: limite.map((j) => ({
        customId: j.id,
        system: ENRICH_SYSTEM,
        user: `Tribunal: ${j.tribunal}\nNúmero: ${j.numero}\nAssunto: ${j.assunto}\nEmenta:\n${j.ementa.slice(0, 2500)}`,
        maxTokens: 600,
      })),
    })
    if (exec.mode === 'batch') return exec.batchId
  } catch (e) {
    console.warn('[sync-juris] enrich batch:', e)
  }
  return null
}

async function sincronizar() {
  const supabase = admin()
  const agora = new Date().toISOString()
  const itens = await carregarFeed()
  let inseridos = 0
  let atualizados = 0
  let ignorados = 0
  const novosParaEnriquecer: NovoJuris[] = []

  for (const item of itens) {
    const chave = chaveDe(item)
    const payload = {
      tribunal: item.tribunal || 'STJ',
      tipo: item.tipo || '',
      numero: item.numero || '',
      assunto: item.assunto,
      ementa: item.ementa,
      relevancia: item.relevancia ?? 5,
      data_julgamento: item.data_julgamento || null,
      origem: 'automatico' as const,
      url_original: item.url_original || null,
      importado_em: agora,
      chave_externa: chave,
    }

    const { data: existente } = await supabase
      .from('jurisprudencias')
      .select('id')
      .eq('chave_externa', chave)
      .maybeSingle()

    if (existente?.id) {
      const { error } = await supabase
        .from('jurisprudencias')
        .update({
          ementa: payload.ementa,
          url_original: payload.url_original,
          importado_em: agora,
          origem: 'automatico',
          relevancia: payload.relevancia,
          data_julgamento: payload.data_julgamento,
        })
        .eq('id', existente.id)
      if (error) ignorados++
      else atualizados++
    } else {
      const { data: inserted, error } = await supabase
        .from('jurisprudencias')
        .insert(payload)
        .select('id, assunto, ementa, tribunal, numero')
        .maybeSingle()
      if (error) {
        // Concorrência / unique: tenta update
        if (error.code === '23505') {
          await supabase
            .from('jurisprudencias')
            .update({ importado_em: agora, origem: 'automatico', url_original: payload.url_original })
            .eq('chave_externa', chave)
          atualizados++
        } else ignorados++
      } else {
        inseridos++
        if (inserted?.id) {
          novosParaEnriquecer.push({
            id: inserted.id as string,
            assunto: String(inserted.assunto || item.assunto),
            ementa: String(inserted.ementa || item.ementa),
            tribunal: String(inserted.tribunal || payload.tribunal),
            numero: String(inserted.numero || payload.numero),
          })
        }
      }
    }
  }

  const enrichBatchId = await enriquecerNovosEmBatch(novosParaEnriquecer)

  return {
    ok: true,
    feed_configurado: Boolean(process.env.JURISPRUDENCIA_FEED_URL),
    total_feed: itens.length,
    inseridos,
    atualizados,
    ignorados,
    sincronizado_em: agora,
    ia_enrich: process.env.JURIS_IA_ENRICH === 'true',
    enrich_batch_id: enrichBatchId,
    enrich_pendentes: novosParaEnriquecer.length,
  }
}

/**
 * Cron (CRON_SECRET) OU sessão de super admin (painel).
 * Conta normal → 403.
 */
async function autorizarAdminOuCron(req: Request): Promise<Response | null> {
  if (autorizar(req)) return null
  const gate = await requireSuperAdminRequest(req)
  if (gate.ok) return null
  return gate.response
}

export async function GET(req: Request) {
  const denied = await autorizarAdminOuCron(req)
  if (denied) return denied
  try {
    const result = await sincronizar()
    return Response.json(result)
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'erro'
    return Response.json({ error: msg }, { status: 500 })
  }
}

export async function POST(req: Request) {
  return GET(req)
}

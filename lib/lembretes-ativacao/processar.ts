import type { SupabaseClient } from '@supabase/supabase-js'
import { enviarLembrete } from './enviar'
import {
  LAWYER_SELECT_LEMBRETES,
  selecionarLembretesDoDia,
  type DocMeta,
  type EnvioPrevio,
} from './selecionar'
import type { LembreteCandidato, LawyerLembreteRow } from './tipos'

const PAGE = 1000

async function carregarLawyers(db: SupabaseClient): Promise<LawyerLembreteRow[]> {
  const all: LawyerLembreteRow[] = []
  let from = 0
  for (;;) {
    const { data, error } = await db
      .from('lawyers')
      .select(LAWYER_SELECT_LEMBRETES)
      .or('receber_lembretes.is.null,receber_lembretes.eq.true')
      .range(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    const batch = (data || []) as LawyerLembreteRow[]
    all.push(...batch)
    if (batch.length < PAGE) break
    from += PAGE
  }
  return all
}

async function carregarPrevios(db: SupabaseClient): Promise<EnvioPrevio[]> {
  const all: EnvioPrevio[] = []
  let from = 0
  for (;;) {
    const { data, error } = await db
      .from('email_lembretes')
      .select('user_id, tipo, etapa, enviado_em')
      .range(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    const batch = (data || []) as EnvioPrevio[]
    all.push(...batch)
    if (batch.length < PAGE) break
    from += PAGE
  }
  return all
}

async function carregarDocsMeta(db: SupabaseClient): Promise<Map<string, DocMeta>> {
  const map = new Map<string, DocMeta>()
  let from = 0
  for (;;) {
    const { data, error } = await db
      .from('documents')
      .select('lawyer_id, created_at')
      .not('lawyer_id', 'is', null)
      .range(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    const batch = data || []
    for (const row of batch) {
      const id = row.lawyer_id as string
      if (!id) continue
      const cur = map.get(id)
      const created = String(row.created_at || '')
      if (!cur) {
        map.set(id, { lawyer_id: id, count: 1, lastCreatedAt: created || null })
      } else {
        cur.count += 1
        if (created && (!cur.lastCreatedAt || created > cur.lastCreatedAt)) {
          cur.lastCreatedAt = created
        }
      }
    }
    if (batch.length < PAGE) break
    from += PAGE
  }
  return map
}

export type ResultadoLembretes = {
  candidatos: number
  enviados: number
  falhas: number
  dry: boolean
  itens: Array<{
    userId: string
    email: string
    tipo: string
    etapa: number
    subject: string
    motivo: string
    status: 'dry' | 'enviado' | 'erro'
    erro?: string
  }>
}

export async function processarLembretesAtivacao(
  db: SupabaseClient,
  opts?: { dry?: boolean }
): Promise<ResultadoLembretes> {
  const dry = !!opts?.dry
  const [lawyers, previos, docsByLawyer] = await Promise.all([
    carregarLawyers(db),
    carregarPrevios(db),
    carregarDocsMeta(db),
  ])

  const selecionados = selecionarLembretesDoDia({
    lawyers,
    docsByLawyer,
    previos,
  })

  const itens: ResultadoLembretes['itens'] = []
  let enviados = 0
  let falhas = 0

  for (const cand of selecionados) {
    if (dry) {
      itens.push({
        userId: cand.userId,
        email: cand.email,
        tipo: cand.tipo,
        etapa: cand.etapa,
        subject: cand.subject,
        motivo: cand.motivo,
        status: 'dry',
      })
      continue
    }

    const result = await enviarLembrete(db, cand)
    if (result.ok) {
      enviados++
      itens.push({
        userId: cand.userId,
        email: cand.email,
        tipo: cand.tipo,
        etapa: cand.etapa,
        subject: cand.subject,
        motivo: cand.motivo,
        status: 'enviado',
      })
    } else {
      falhas++
      itens.push({
        userId: cand.userId,
        email: cand.email,
        tipo: cand.tipo,
        etapa: cand.etapa,
        subject: cand.subject,
        motivo: cand.motivo,
        status: 'erro',
        erro: result.erro,
      })
    }
  }

  return {
    candidatos: selecionados.length,
    enviados,
    falhas,
    dry,
    itens,
  }
}

export type { LembreteCandidato }

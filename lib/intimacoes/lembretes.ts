/**
 * Lembretes de prazo de intimação: 5, 2 e 1 dia antes do vencimento.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { formatIsoLocal, parseDataLocal } from '@/lib/calculos-previdenciarios'
import { notificarLembretePrazo } from './notificar'

export const DIAS_LEMBRETE_INTIMACAO = [5, 2, 1] as const

type PrazoLembreteRow = {
  id: string
  titulo: string
  data_prazo: string
  processo: string | null
  lawyer_id: string
  assigned_lawyer_id: string | null
  office_id: string | null
  confirmacao_status: string | null
  concluido: boolean
  lembretes_enviados: unknown
}

function parseLembretesEnviados(raw: unknown): number[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((n) => Number(n))
    .filter((n) => Number.isFinite(n) && n >= 0)
}

function diasAte(dataPrazo: string, hoje: Date): number | null {
  const prazo = parseDataLocal(dataPrazo)
  if (!prazo) return null
  const a = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  const b = Date.UTC(prazo.getFullYear(), prazo.getMonth(), prazo.getDate())
  return Math.round((b - a) / 86_400_000)
}

export type ResultadoLembretesIntimacao = {
  candidatos: number
  enviados: number
  pulados: number
  erros: number
}

export async function processarLembretesIntimacao(
  db: SupabaseClient,
  opts?: { dry?: boolean },
): Promise<ResultadoLembretesIntimacao> {
  const hoje = new Date()
  hoje.setHours(12, 0, 0, 0)
  const hojeIso = formatIsoLocal(hoje)
  const limite = new Date(hoje)
  limite.setDate(limite.getDate() + Math.max(...DIAS_LEMBRETE_INTIMACAO))
  const limiteIso = formatIsoLocal(limite)

  const { data, error } = await db
    .from('prazos')
    .select(
      'id, titulo, data_prazo, processo, lawyer_id, assigned_lawyer_id, office_id, confirmacao_status, concluido, lembretes_enviados',
    )
    .eq('concluido', false)
    .in('confirmacao_status', ['a_confirmar', 'confirmado', 'ajustado'])
    .gte('data_prazo', hojeIso)
    .lte('data_prazo', limiteIso)
    .limit(500)

  if (error) throw new Error(error.message)

  const rows = (data || []) as PrazoLembreteRow[]
  let candidatos = 0
  let enviados = 0
  let pulados = 0
  let erros = 0

  const lawyerIds = [
    ...new Set(
      rows.flatMap((r) =>
        [r.assigned_lawyer_id, r.lawyer_id].filter((id): id is string => Boolean(id)),
      ),
    ),
  ]
  const emailByLawyer = new Map<string, string | null>()
  if (lawyerIds.length > 0) {
    const { data: lawyers } = await db
      .from('lawyers')
      .select('id, email')
      .in('id', lawyerIds)
    for (const l of lawyers || []) {
      emailByLawyer.set(String(l.id), (l.email as string | null) || null)
    }
  }

  for (const row of rows) {
    const dias = diasAte(row.data_prazo, hoje)
    if (dias == null) continue
    if (!(DIAS_LEMBRETE_INTIMACAO as readonly number[]).includes(dias)) continue

    candidatos += 1
    const ja = parseLembretesEnviados(row.lembretes_enviados)
    if (ja.includes(dias)) {
      pulados += 1
      continue
    }

    const destinatario = row.assigned_lawyer_id || row.lawyer_id
    const titulo =
      dias === 1
        ? `Prazo amanhã: ${row.titulo}`
        : `Prazo em ${dias} dias: ${row.titulo}`
    const corpo = `Intimação/prazo DJEN vence em ${dias} dia(s) (${row.data_prazo}). Processo: ${row.processo || '—'}.`

    if (opts?.dry) {
      enviados += 1
      continue
    }

    try {
      await notificarLembretePrazo(db, {
        lawyerId: destinatario,
        officeId: row.office_id,
        prazoId: row.id,
        titulo,
        corpo,
        email: emailByLawyer.get(destinatario) || null,
        diasAntes: dias,
        dataPrazo: row.data_prazo,
      })

      const novos = [...new Set([...ja, dias])].sort((a, b) => b - a)
      const { error: upErr } = await db
        .from('prazos')
        .update({ lembretes_enviados: novos })
        .eq('id', row.id)
      if (upErr) {
        erros += 1
        console.warn('[intimacoes/lembretes] update:', upErr.message)
      } else {
        enviados += 1
      }
    } catch (e) {
      erros += 1
      console.warn(
        '[intimacoes/lembretes]',
        e instanceof Error ? e.message : e,
      )
    }
  }

  return { candidatos, enviados, pulados, erros }
}

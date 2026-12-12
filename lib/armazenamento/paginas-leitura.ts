/**
 * Contagem de páginas de leitura/OCR por mês.
 * Pronto para o fluxo de análise de anexo (Agente A) consumir.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { limitesDoPlano, periodoAtualYm } from '@/lib/planos/limites'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { asRows } from '@/lib/supabase/as-db-patch'
import {
  obterCotaMensal,
  resolverEscopoArmazenamento,
  type EscopoArmazenamento,
} from '@/lib/armazenamento/uso'

export type ChecagemPaginas =
  | { ok: true; usados: number; limite: number | null; restantes: number | null }
  | { ok: false; codigo: 'cota_paginas'; message: string; usados: number; limite: number }

export async function checarPaginasLeitura(
  supabase: SupabaseClient,
  userId: string,
  paginasNovas: number,
): Promise<ChecagemPaginas> {
  const escopo = await resolverEscopoArmazenamento(supabase, userId)
  if (escopo.isSuperAdmin) {
    return { ok: true, usados: 0, limite: null, restantes: null }
  }
  const lim = limitesDoPlano(escopo.planId).paginasLeituraPorMes
  const cota = await obterCotaMensal(supabase, escopo)
  if (lim == null) {
    return {
      ok: true,
      usados: cota.paginas_leitura,
      limite: null,
      restantes: null,
    }
  }
  if (cota.paginas_leitura + paginasNovas > lim) {
    return {
      ok: false,
      codigo: 'cota_paginas',
      message: `Limite mensal de páginas de leitura atingido (${lim}).`,
      usados: cota.paginas_leitura,
      limite: lim,
    }
  }
  return {
    ok: true,
    usados: cota.paginas_leitura,
    limite: lim,
    restantes: Math.max(0, lim - cota.paginas_leitura),
  }
}

export async function consumirPaginasLeitura(
  supabase: SupabaseClient,
  userId: string,
  paginas: number,
): Promise<{ ok: boolean; error?: string }> {
  if (paginas <= 0) return { ok: true }
  const checagem = await checarPaginasLeitura(supabase, userId, paginas)
  if (!checagem.ok) return { ok: false, error: checagem.message }

  const escopo = await resolverEscopoArmazenamento(supabase, userId)
  const admin = tryCreateAdminClient() ?? supabase
  const periodo = periodoAtualYm()
  const cota = await obterCotaMensal(supabase, escopo)
  const patch = {
    pdf_count: cota.pdf_count,
    imagem_count: cota.imagem_count,
    paginas_leitura: cota.paginas_leitura + paginas,
    updated_at: new Date().toISOString(),
  }

  await upsertCotaMensal(admin, escopo, periodo, patch)
  return { ok: true }
}

async function upsertCotaMensal(
  admin: SupabaseClient,
  escopo: EscopoArmazenamento,
  periodo: string,
  patch: {
    pdf_count: number
    imagem_count: number
    paginas_leitura: number
    updated_at: string
  },
): Promise<void> {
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

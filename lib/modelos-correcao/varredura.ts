/**
 * Varredura mensal: compara modelos com a base jurídica vigente e gera sugestões.
 * Nunca altera modelos — só enfileira.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { MODELOS_PADRAO } from '@/lib/modelos/padrao'
import {
  acharDivergenciasNoTextoAsync,
  carregarBaseVigente,
} from './base-vigente'
import { enfileirarSugestao } from './repositorio'

type AdminClient = SupabaseClient<Database>

export type ResultadoVarredura = {
  ok: boolean
  modelosAnalisados: number
  sugestoesCriadas: number
  sugestoesDuplicadas: number
  erros: string[]
  migrationPendente?: boolean
}

async function conteudoPadraoVigente(
  supabase: SupabaseClient,
  padraoId: string,
  conteudoCodigo: string,
): Promise<string> {
  const { data } = await supabase
    .from('modelos_sistema_versoes')
    .select('conteudo')
    .eq('padrao_id', padraoId)
    .order('versao', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (data && typeof (data as { conteudo?: string }).conteudo === 'string') {
    return String((data as { conteudo: string }).conteudo)
  }
  return conteudoCodigo
}

export async function executarVarreduraModelos(
  supabase: AdminClient,
  opts: { limitePorTipo?: number } = {},
): Promise<ResultadoVarredura> {
  const limite = Math.min(200, Math.max(1, opts.limitePorTipo || 80))
  const base = await carregarBaseVigente(supabase)
  let modelosAnalisados = 0
  let sugestoesCriadas = 0
  let sugestoesDuplicadas = 0
  const erros: string[] = []

  // 1) Modelos Marple (padrões)
  for (const padrao of MODELOS_PADRAO) {
    modelosAnalisados++
    const conteudo = await conteudoPadraoVigente(supabase, padrao.id, padrao.conteudo)
    const divs = await acharDivergenciasNoTextoAsync(conteudo, {
      client: supabase,
      base,
    })
    for (const d of divs) {
      const res = await enfileirarSugestao(supabase, {
        escopo: 'marple',
        modelo_tipo: 'padrao',
        modelo_ref: padrao.id,
        modelo_nome: padrao.nome,
        padrao_id: padrao.id,
        trecho_atual: d.trecho_atual,
        trecho_sugerido: d.trecho_sugerido,
        motivo: d.motivo,
        fonte_id: d.fonte.id,
        fonte_citacao: d.fonte.citacao,
        fonte_descricao: d.fonte.descricao,
        origem: 'varredura',
        origem_ref: `varredura:${new Date().toISOString().slice(0, 7)}`,
      })
      if (res.error) {
        if (/relation .* does not exist|modelos_correcao_fila/i.test(res.error)) {
          return {
            ok: true,
            modelosAnalisados,
            sugestoesCriadas,
            sugestoesDuplicadas,
            erros: [res.error],
            migrationPendente: true,
          }
        }
        erros.push(res.error)
      } else if (res.duplicada) sugestoesDuplicadas++
      else if (res.data) sugestoesCriadas++
    }
  }

  // 2) Modelos pessoais (escritório)
  const { data: pessoais, error: errP } = await supabase
    .from('modelos_pessoais')
    .select('id, nome, titulo, office_id, preview_clone, conteudo, status')
    .neq('status', 'arquivado')
    .order('updated_at', { ascending: false })
    .limit(limite)

  if (errP) {
    if (/relation .* does not exist/i.test(errP.message)) {
      /* ok */
    } else {
      erros.push(errP.message)
    }
  } else {
    for (const row of (pessoais as Record<string, unknown>[]) || []) {
      modelosAnalisados++
      const texto = String(row.preview_clone || row.conteudo || '')
      if (texto.length < 40) continue
      const divs = await acharDivergenciasNoTextoAsync(texto, {
        client: supabase,
        base,
      })
      for (const d of divs) {
        const res = await enfileirarSugestao(supabase, {
          escopo: 'escritorio',
          modelo_tipo: 'modelo_pessoal',
          modelo_ref: String(row.id),
          modelo_nome: String(row.nome || row.titulo || ''),
          modelo_pessoal_id: String(row.id),
          office_id: row.office_id ? String(row.office_id) : null,
          trecho_atual: d.trecho_atual,
          trecho_sugerido: d.trecho_sugerido,
          motivo: d.motivo,
          fonte_id: d.fonte.id,
          fonte_citacao: d.fonte.citacao,
          fonte_descricao: d.fonte.descricao,
          origem: 'varredura',
          origem_ref: `varredura:${new Date().toISOString().slice(0, 7)}`,
        })
        if (res.error) erros.push(res.error)
        else if (res.duplicada) sugestoesDuplicadas++
        else if (res.data) sugestoesCriadas++
      }
    }
  }

  // 3) Templates de escritório
  const { data: templates, error: errT } = await supabase
    .from('lawyer_templates')
    .select('id, nome, conteudo, lawyer_id')
    .order('updated_at', { ascending: false })
    .limit(limite)

  if (!errT) {
    for (const row of (templates as Record<string, unknown>[]) || []) {
      modelosAnalisados++
      const texto = String(row.conteudo || '')
      if (texto.length < 40) continue
      const divs = await acharDivergenciasNoTextoAsync(texto, {
        client: supabase,
        base,
      })

      let officeId: string | null = null
      if (row.lawyer_id) {
        const { data: law } = await supabase
          .from('lawyers')
          .select('office_id')
          .eq('id', String(row.lawyer_id))
          .maybeSingle()
        officeId = law?.office_id ? String(law.office_id) : null
      }

      for (const d of divs) {
        const res = await enfileirarSugestao(supabase, {
          escopo: 'escritorio',
          modelo_tipo: 'lawyer_template',
          modelo_ref: String(row.id),
          modelo_nome: String(row.nome || ''),
          lawyer_template_id: String(row.id),
          office_id: officeId,
          trecho_atual: d.trecho_atual,
          trecho_sugerido: d.trecho_sugerido,
          motivo: d.motivo,
          fonte_id: d.fonte.id,
          fonte_citacao: d.fonte.citacao,
          fonte_descricao: d.fonte.descricao,
          origem: 'varredura',
          origem_ref: `varredura:${new Date().toISOString().slice(0, 7)}`,
        })
        if (res.error) erros.push(res.error)
        else if (res.duplicada) sugestoesDuplicadas++
        else if (res.data) sugestoesCriadas++
      }
    }
  }

  return {
    ok: true,
    modelosAnalisados,
    sugestoesCriadas,
    sugestoesDuplicadas,
    erros: erros.slice(0, 20),
  }
}

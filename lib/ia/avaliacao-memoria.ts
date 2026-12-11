/**
 * Ponte entre avaliações aceitas/rejeitadas e a memória do escritório (item 8).
 * Sanitiza LGPD: só padrões jurídicos, sem dados pessoais de clientes.
 * Grava em `ia_memoria` quando a migration do item 8 existir; senão, no-op seguro.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { SugestaoMelhoria } from '@/lib/ia/avaliacao-peca'

const PADRAO_DADO_PESSOAL =
  /\b(\d{3}\.?\d{3}\.?\d{3}-?\d{2}|\d{11})\b/g

export function sanitizarTrechoMemoria(texto: string, max = 400): string {
  let t = String(texto || '')
    .replace(PADRAO_DADO_PESSOAL, '[redigido]')
    .replace(/\b\d{5}-?\d{3}\b/g, '[CEP]')
    .replace(/\s+/g, ' ')
    .trim()
  if (t.length > max) t = `${t.slice(0, max)}…`
  return t
}

/**
 * Registra preferência/rejeição a partir de Aplicar/Ignorar na avaliação.
 */
export async function registrarFeedbackAvaliacaoNaMemoria(opts: {
  supabase: SupabaseClient
  lawyerId: string
  officeId: string | null
  acao: 'aplicada' | 'ignorada'
  sugestao: Pick<SugestaoMelhoria, 'titulo' | 'atual' | 'proposto'>
  agentType?: string | null
  tipoPeca?: string | null
}): Promise<boolean> {
  const tipo = opts.acao === 'aplicada' ? 'preferencia' : 'rejeicao'
  const titulo = sanitizarTrechoMemoria(opts.sugestao.titulo, 120)
  const atual = sanitizarTrechoMemoria(opts.sugestao.atual, 280)
  const proposto = sanitizarTrechoMemoria(opts.sugestao.proposto, 280)
  const conteudo =
    opts.acao === 'aplicada'
      ? `Avaliação: aceitou melhoria "${titulo}". Prefere algo no sentido de: ${proposto || atual}`
      : `Avaliação: rejeitou melhoria "${titulo}". Não sugerir de novo: ${proposto || atual}`

  try {
    const row: Record<string, unknown> = {
      lawyer_id: opts.lawyerId,
      office_id: opts.officeId,
      tipo,
      tipo_peca: opts.tipoPeca || opts.agentType || null,
      beneficio: null,
      conteudo,
      compartilhado: false,
    }
    // Colunas opcionais (podem existir no item 8 com nomes ligeiramente diferentes)
    row.fonte = 'avaliacao_peca'

    const { error } = await opts.supabase.from('ia_memoria').insert(row)
    if (error) {
      if (/ia_memoria|schema cache|does not exist|Could not find/i.test(error.message)) {
        return false
      }
      // Sem coluna `fonte` — tenta de novo sem ela
      if (/fonte|column/i.test(error.message)) {
        delete row.fonte
        const retry = await opts.supabase.from('ia_memoria').insert(row)
        if (retry.error) {
          console.warn('[avaliacao-memoria]', retry.error.message)
          return false
        }
        return true
      }
      console.warn('[avaliacao-memoria]', error.message)
      return false
    }
    return true
  } catch (e) {
    console.warn('[avaliacao-memoria]', e)
    return false
  }
}

/**
 * Gate de qualidade: só permite ativar híbrido se A/B aceite + regressão OK.
 */

import { createAdminClient } from '@/lib/supabase/admin'
import { FLAG_PETICAO_HIBRIDA_SM_RURAL } from '@/lib/peticoes/hibrida/blocos-sm-rural'

export type QaGateRow = {
  chave: string
  ab_aceite_ok: boolean
  ab_sessao_id: string | null
  regressao_ok: boolean
  regressao_run_id: string | null
  pode_ativar: boolean
  mensagem: string | null
  updated_at: string
  updated_by: string | null
}

function admin() {
  return createAdminClient()
}

export async function lerQaGate(
  chave = FLAG_PETICAO_HIBRIDA_SM_RURAL,
): Promise<QaGateRow | null> {
  const { data, error } = await admin()
    .from('peticao_qa_gate')
    .select('*')
    .eq('chave', chave)
    .maybeSingle()
  if (error || !data) return null
  return data as QaGateRow
}

export async function atualizarQaGate(opts: {
  chave?: string
  ab_aceite_ok?: boolean
  ab_sessao_id?: string | null
  regressao_ok?: boolean
  regressao_run_id?: string | null
  updated_by?: string | null
}): Promise<QaGateRow> {
  const chave = opts.chave || FLAG_PETICAO_HIBRIDA_SM_RURAL
  const atual = await lerQaGate(chave)
  const ab = opts.ab_aceite_ok ?? atual?.ab_aceite_ok ?? false
  const reg = opts.regressao_ok ?? atual?.regressao_ok ?? false
  const pode = ab && reg
  const mensagem = !ab && !reg
    ? 'Aguardando teste A/B às cegas e regressão. Não ativar.'
    : !ab
      ? 'A/B: Híbrido ainda não atingiu Sonnet em todos os critérios. Não ativar.'
      : !reg
        ? 'Regressão abaixo do mínimo. Não ativar.'
        : 'A/B e regressão OK — pode ativar a flag híbrida.'

  const row = {
    chave,
    ab_aceite_ok: ab,
    ab_sessao_id:
      opts.ab_sessao_id !== undefined
        ? opts.ab_sessao_id
        : (atual?.ab_sessao_id ?? null),
    regressao_ok: reg,
    regressao_run_id:
      opts.regressao_run_id !== undefined
        ? opts.regressao_run_id
        : (atual?.regressao_run_id ?? null),
    pode_ativar: pode,
    mensagem,
    updated_at: new Date().toISOString(),
    updated_by: opts.updated_by ?? null,
  }

  const { data, error } = await admin()
    .from('peticao_qa_gate')
    .upsert(row, { onConflict: 'chave' })
    .select('*')
    .maybeSingle()

  if (error) throw new Error(error.message)
  return (data || row) as QaGateRow
}

/**
 * Invalida regressão (e o gate) quando mudam modelo, prompt ou base jurídica.
 * Força re-rodar a regressão no /admin antes de reativar.
 */
export async function invalidarGatePorMudanca(opts: {
  motivo: 'modelo' | 'prompt' | 'base'
  updated_by?: string | null
}): Promise<void> {
  const label =
    opts.motivo === 'modelo'
      ? 'modelo'
      : opts.motivo === 'prompt'
        ? 'prompt'
        : 'base jurídica'
  try {
    await atualizarQaGate({
      regressao_ok: false,
      regressao_run_id: null,
      updated_by: opts.updated_by ?? null,
    })
    const gate = await lerQaGate()
    if (gate) {
      await admin()
        .from('peticao_qa_gate')
        .update({
          mensagem: `Mudança de ${label} detectada — rode a regressão de novo. Não ativar até passar.`,
          pode_ativar: false,
          updated_at: new Date().toISOString(),
        })
        .eq('chave', FLAG_PETICAO_HIBRIDA_SM_RURAL)
    }
  } catch {
    // tabela pode ainda não existir no ambiente
  }
}

/** Bloqueia ligar a flag híbrida se o gate não permitir. */
export async function podeAtivarFlagHibrida(
  chave: string,
): Promise<{ ok: boolean; mensagem: string }> {
  if (chave !== FLAG_PETICAO_HIBRIDA_SM_RURAL) {
    return { ok: true, mensagem: '' }
  }
  const gate = await lerQaGate(chave)
  if (!gate) {
    return {
      ok: false,
      mensagem:
        'Não ativar: rode o teste A/B às cegas e a regressão antes (migration Prompt O).',
    }
  }
  if (!gate.pode_ativar) {
    return {
      ok: false,
      mensagem: gate.mensagem || 'Não ativar: gate de qualidade não liberado.',
    }
  }
  return { ok: true, mensagem: gate.mensagem || 'OK' }
}

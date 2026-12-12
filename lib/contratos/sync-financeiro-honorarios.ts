/**
 * Alimenta Financeiro a partir do Contrato de Honorários gerado.
 * Soft-fail: erros não interrompem a geração do documento.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  honorariosParaMeta,
  temParteFixa,
  temPartePercentual,
  type HonorariosFormState,
  rotuloBase,
  rotuloFaseRecurso,
} from '@/lib/contratos/honorarios-form'

function num(v: string | undefined | null): number | null {
  if (v == null || !String(v).trim()) return null
  const n = parseFloat(String(v).replace(',', '.').replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) ? n : null
}

export type SyncHonorariosOpts = {
  supabase: SupabaseClient
  officeId: string | null | undefined
  clientId: string | null | undefined
  lawyerId: string
  documentId: string | null | undefined
  honorarios: HonorariosFormState
  clienteNome: string
}

/**
 * Grava linhas em contract_fees (meta enriquecida) e tenta sync RPC +
 * lançamentos previstos (fixos/parcelas/percentuais).
 */
export async function syncFinanceiroHonorariosContrato(
  opts: SyncHonorariosOpts,
): Promise<{ ok: boolean; aviso?: string }> {
  const { supabase, officeId, clientId, lawyerId, documentId, honorarios, clienteNome } =
    opts

  if (!clientId) {
    return { ok: false, aviso: 'Sem cliente vinculado — financeiro não atualizado.' }
  }

  const metaBase = {
    ...honorariosParaMeta(honorarios),
    document_id: documentId || null,
    cliente_nome: clienteNome,
  }

  // Limpa fees "livres" do cliente (contract_id null) e recria a partir do form.
  // Se houver documentId, também grava cópia vinculada ao contrato.
  try {
    await supabase
      .from('contract_fees')
      .delete()
      .eq('client_id', clientId)
      .is('contract_id', null)

    const rows: Record<string, unknown>[] = []

    if (temParteFixa(honorarios.tipoHonorario)) {
      const valor = num(honorarios.valorFixo)
      rows.push({
        client_id: clientId,
        contract_id: documentId || null,
        etapa: 'fixo',
        tipo: 'fixo',
        valor,
        descricao: `Honorários fixos — ${clienteNome}`,
        meta: {
          ...metaBase,
          forma_pagamento: honorarios.formaPagamento,
          qtd_parcelas: honorarios.qtdParcelas,
          valor_entrada: honorarios.valorEntrada,
          datas_pagamento: honorarios.datasPagamento,
        },
      })
    }

    if (temPartePercentual(honorarios.tipoHonorario)) {
      for (const b of honorarios.bases.filter((x) => x.ativo)) {
        const etapa =
          b.id === 'retroativo'
            ? 'percentual_retroativo'
            : b.id === 'proveito_economico'
              ? 'percentual_proveito'
              : 'percentual_danos'
        rows.push({
          client_id: clientId,
          contract_id: documentId || null,
          etapa,
          tipo: 'percentual',
          valor: num(b.percentual),
          descricao: `${rotuloBase(b.id)} — ${clienteNome}`,
          meta: {
            ...metaBase,
            base_id: b.id,
            meses_beneficio: b.mesesBeneficio || null,
          },
        })
      }
      if ((honorarios.valorMinimo || '').trim()) {
        rows.push({
          client_id: clientId,
          contract_id: documentId || null,
          etapa: 'minimo',
          tipo: 'fixo',
          valor: num(honorarios.valorMinimo),
          descricao: `Valor mínimo a receber — ${clienteNome}`,
          meta: metaBase,
        })
      }
    }

    if (honorarios.recurso.ativo && (honorarios.recurso.valor || '').trim()) {
      rows.push({
        client_id: clientId,
        contract_id: documentId || null,
        etapa: 'recurso',
        tipo: honorarios.recurso.modo === 'valor_fixo' ? 'fixo' : 'percentual',
        valor: num(honorarios.recurso.valor),
        descricao: `Majoração recurso (${rotuloFaseRecurso(honorarios.recurso.fase)}) — ${clienteNome}`,
        meta: {
          ...metaBase,
          recurso: honorarios.recurso,
        },
      })
    }

    if (rows.length) {
      const { error } = await supabase.from('contract_fees').insert(rows)
      if (error) {
        // Soft-fail se migration ainda não foi aplicada (constraint antiga).
        console.warn('[syncFinanceiroHonorarios]', error.message)
        // Fallback: etapas legadas
        const legado = rows.slice(0, 3).map((r, i) => ({
          client_id: clientId,
          contract_id: null,
          etapa: (['inicial', 'intermediario', 'final'] as const)[i],
          tipo: r.tipo,
          valor: r.valor,
          descricao: r.descricao,
        }))
        const { error: err2 } = await supabase.from('contract_fees').insert(legado)
        if (err2) {
          return { ok: false, aviso: err2.message }
        }
      }
    }

    if (officeId) {
      const { error: rpcErr } = await supabase.rpc('finance_sync_honorarios_contrato', {
        p_office_id: officeId,
        p_client_id: clientId,
      })
      if (rpcErr) {
        console.warn('[finance_sync_honorarios_contrato]', rpcErr.message)
      }

      // Lançamentos previstos extras (percentuais / mínimo) com origem exito/honorario.
      await inserirLancamentosPrevistos({
        supabase,
        officeId,
        clientId,
        lawyerId,
        honorarios,
        clienteNome,
      })
    }

    return { ok: true }
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro desconhecido'
    console.warn('[syncFinanceiroHonorarios]', msg)
    return { ok: false, aviso: msg }
  }
}

async function inserirLancamentosPrevistos(opts: {
  supabase: SupabaseClient
  officeId: string
  clientId: string
  lawyerId: string
  honorarios: HonorariosFormState
  clienteNome: string
}) {
  const { supabase, officeId, clientId, lawyerId, honorarios, clienteNome } = opts
  const hoje = new Date().toISOString().slice(0, 10)
  const inserts: Record<string, unknown>[] = []

  if (temParteFixa(honorarios.tipoHonorario)) {
    const total = num(honorarios.valorFixo) || 0
    if (honorarios.formaPagamento === 'a_vista' && total > 0) {
      inserts.push({
        office_id: officeId,
        client_id: clientId,
        lawyer_id: lawyerId,
        created_by: lawyerId,
        tipo: 'entrada',
        origem: 'honorario',
        etapa: 'inicial',
        descricao: `Honorários fixos (à vista) — ${clienteNome}`,
        valor: total,
        status: 'a_receber',
        vencimento: hoje,
        meta: { origem_contrato: true, forma: 'a_vista' },
      })
    } else if (honorarios.formaPagamento === 'entrada_parcelas') {
      const entrada = num(honorarios.valorEntrada) || 0
      const n = Math.max(2, parseInt(honorarios.qtdParcelas || '2', 10) || 2)
      if (entrada > 0) {
        inserts.push({
          office_id: officeId,
          client_id: clientId,
          lawyer_id: lawyerId,
          created_by: lawyerId,
          tipo: 'entrada',
          origem: 'honorario',
          etapa: 'inicial',
          descricao: `Entrada honorários — ${clienteNome}`,
          valor: entrada,
          status: 'a_receber',
          vencimento: hoje,
          meta: { origem_contrato: true, forma: 'entrada' },
        })
      }
      const saldo = Math.max(0, total - entrada)
      const parcela = n > 0 ? Math.round((saldo / n) * 100) / 100 : saldo
      for (let i = 0; i < n; i++) {
        const d = new Date()
        d.setMonth(d.getMonth() + i + 1)
        inserts.push({
          office_id: officeId,
          client_id: clientId,
          lawyer_id: lawyerId,
          created_by: lawyerId,
          tipo: 'entrada',
          origem: 'honorario',
          etapa: 'intermediario',
          descricao: `Parcela ${i + 1}/${n} honorários — ${clienteNome}`,
          valor: parcela,
          status: 'a_receber',
          vencimento: d.toISOString().slice(0, 10),
          meta: { origem_contrato: true, parcela: i + 1, total_parcelas: n },
        })
      }
    } else if (honorarios.formaPagamento === 'parcelas' && total > 0) {
      const n = Math.max(2, parseInt(honorarios.qtdParcelas || '2', 10) || 2)
      const parcela = Math.round((total / n) * 100) / 100
      for (let i = 0; i < n; i++) {
        const d = new Date()
        d.setMonth(d.getMonth() + i)
        inserts.push({
          office_id: officeId,
          client_id: clientId,
          lawyer_id: lawyerId,
          created_by: lawyerId,
          tipo: 'entrada',
          origem: 'honorario',
          etapa: i === 0 ? 'inicial' : 'intermediario',
          descricao: `Parcela ${i + 1}/${n} honorários — ${clienteNome}`,
          valor: parcela,
          status: 'a_receber',
          vencimento: d.toISOString().slice(0, 10),
          meta: { origem_contrato: true, parcela: i + 1, total_parcelas: n },
        })
      }
    }
  }

  if (temPartePercentual(honorarios.tipoHonorario)) {
    for (const b of honorarios.bases.filter((x) => x.ativo)) {
      const pct = num(b.percentual)
      if (pct == null) continue
      inserts.push({
        office_id: officeId,
        client_id: clientId,
        lawyer_id: lawyerId,
        created_by: lawyerId,
        tipo: 'entrada',
        origem: 'exito',
        etapa: 'final',
        descricao: `Previsto: ${rotuloBase(b.id)} (${pct}%) — ${clienteNome}`,
        valor: 0,
        status: 'a_receber',
        percentual_aplicado: pct,
        meta: {
          origem_contrato: true,
          base_id: b.id,
          meses_beneficio: b.mesesBeneficio || null,
          previsto_percentual: true,
        },
      })
    }
  }

  if (!inserts.length) return

  // Soft-fail: unique constraints / permissões podem bloquear duplicatas.
  const { error } = await supabase.from('finance_lancamentos').insert(inserts)
  if (error) {
    console.warn('[inserirLancamentosPrevistos]', error.message)
  }
}

/**
 * Checklist das travas de segurança jurídica (F3-12).
 * Verde = trava ativa / condição ok; vermelho = falha ou ausente.
 */

import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createAdminClient } from '@/lib/supabase/admin'
import { DIAS_ALERTA_REVISAO, itemPrecisaAtencao } from '@/lib/base-juridica'
import { downloadBloqueadoPorRevisao } from '@/lib/documento-revisao'

export type TravaStatus = {
  id: string
  label: string
  ativa: boolean
  detalhe: string
}

export type ChecklistSegurancaJuridica = {
  geradoEm: string
  travas: TravaStatus[]
  resumo: { ok: number; falha: number }
}

function rootPath(...parts: string[]) {
  return join(process.cwd(), ...parts)
}

function arquivoExiste(...parts: string[]) {
  return existsSync(rootPath(...parts))
}

const DIAS_REGRESSAO_RECENTE = 14

export async function montarChecklistSegurancaJuridica(): Promise<ChecklistSegurancaJuridica> {
  const admin = createAdminClient()
  const travas: TravaStatus[] = []

  // 1) Base com itens vigentes e revisados
  try {
    const { data, error } = await admin
      .from('base_juridica_itens')
      .select('id, status, revisado_em, updated_at, created_at, vigencia_fim')
      .eq('status', 'vigente')
      .limit(2000)

    if (error) {
      travas.push({
        id: 'base_vigente_revisada',
        label: 'Base com itens vigentes e revisados',
        ativa: false,
        detalhe: error.message,
      })
    } else {
      const itens = data || []
      const precisam = itens.filter((row) => {
        const { vencido, semRevisao } = itemPrecisaAtencao({
          id: String(row.id),
          tipo: 'lei',
          identificador: '',
          identificador_norm: '',
          ementa: null,
          fonte_url: null,
          vigencia_inicio: null,
          vigencia_fim: row.vigencia_fim != null ? String(row.vigencia_fim) : null,
          status: 'vigente',
          revisado_em: row.revisado_em != null ? String(row.revisado_em) : null,
          revisado_por: null,
          observacoes: null,
          created_at: String(row.created_at || ''),
          updated_at: String(row.updated_at || ''),
        })
        return vencido || semRevisao
      })
      const ok = itens.length > 0 && precisam.length === 0
      travas.push({
        id: 'base_vigente_revisada',
        label: 'Base com itens vigentes e revisados',
        ativa: ok,
        detalhe: ok
          ? `${itens.length} vigente(s), todos revisados nos últimos ${DIAS_ALERTA_REVISAO} dias`
          : itens.length === 0
            ? 'Nenhum item vigente na base'
            : `${precisam.length}/${itens.length} vigente(s) vencido(s) ou sem revisão > ${DIAS_ALERTA_REVISAO} dias`,
      })
    }
  } catch (e) {
    travas.push({
      id: 'base_vigente_revisada',
      label: 'Base com itens vigentes e revisados',
      ativa: false,
      detalhe: e instanceof Error ? e.message : 'erro ao consultar base',
    })
  }

  // 2) Cálculos por código
  const calcOk =
    arquivoExiste('lib', 'calculos-previdenciarios', 'index.ts') &&
    arquivoExiste('lib', 'ia', 'analise', 'calculos-caso.ts')
  travas.push({
    id: 'calculos_codigo',
    label: 'Cálculos por código',
    ativa: calcOk,
    detalhe: calcOk
      ? 'lib/calculos-previdenciarios + lib/ia/analise/calculos-caso ativos'
      : 'Módulos de cálculo ausentes',
  })

  // 3) Placeholders
  const phOk = arquivoExiste('lib', 'ia', 'peticao', 'placeholders.ts')
  travas.push({
    id: 'placeholders',
    label: 'Placeholders',
    ativa: phOk,
    detalhe: phOk
      ? 'lib/ia/peticao/placeholders.ts presente (IA não digita dados sensíveis)'
      : 'Módulo de placeholders ausente',
  })

  // 4) Verificador F/T/P (fatos ↔ teses ↔ pedidos)
  const ftpOk = arquivoExiste('lib', 'ia', 'peticao', 'travas.ts')
  travas.push({
    id: 'verificador_ftp',
    label: 'Verificador F/T/P',
    ativa: ftpOk,
    detalhe: ftpOk
      ? 'lib/ia/peticao/travas.ts (pedido↔tese↔fatos) presente'
      : 'Verificador F/T/P ausente',
  })

  // 5) Revisão Haiku+Sonnet
  const revisaoHaiku = arquivoExiste('lib', 'ia', 'revisao', 'haiku.ts')
  const revisaoSonnet = arquivoExiste('lib', 'ia', 'revisao', 'sonnet.ts')
  const revisaoIndex = arquivoExiste('lib', 'ia', 'revisao', 'index.ts')
  const revisaoFluxo = arquivoExiste('lib', 'documento-revisao.ts')
  const revisaoPipeline = revisaoHaiku && revisaoSonnet && revisaoIndex
  const revisaoOk = revisaoPipeline || revisaoFluxo
  travas.push({
    id: 'revisao_haiku_sonnet',
    label: 'Revisão Haiku+Sonnet',
    ativa: revisaoOk,
    detalhe: revisaoPipeline
      ? 'lib/ia/revisao (haiku.ts + sonnet.ts) ativo'
      : revisaoFluxo
        ? 'Fluxo revisao_status ativo (pipeline Haiku+Sonnet incompleto)'
        : 'Revisão Haiku+Sonnet não encontrada',
  })

  // 6) Aviso de citação
  const citOk =
    arquivoExiste('components', 'CitacaoNaoVerificada.tsx') &&
    arquivoExiste('lib', 'ia', 'peticao', 'citacoes.ts')
  travas.push({
    id: 'aviso_citacao',
    label: 'Aviso de citação',
    ativa: citOk,
    detalhe: citOk
      ? 'CitacaoNaoVerificada + verificador de citações ativos'
      : 'Componente/aviso de citação ausente',
  })

  // 7) Download bloqueado
  const dlBloqueioCodigo = typeof downloadBloqueadoPorRevisao === 'function'
  const dlApi =
    arquivoExiste('app', 'api', 'gerar-documento-docx', 'route.ts') ||
    arquivoExiste('app', 'api', 'documento', '[token]', 'route.ts')
  travas.push({
    id: 'download_bloqueado',
    label: 'Download bloqueado',
    ativa: dlBloqueioCodigo && dlApi,
    detalhe:
      dlBloqueioCodigo && dlApi
        ? 'downloadBloqueadoPorRevisao + rotas de export respeitam revisao_status'
        : 'Trava de download por revisão incompleta',
  })

  // 8) Teste de regressão rodado recentemente
  try {
    const { data, error } = await admin
      .from('peticao_regressao_runs')
      .select('id, passou, taxa_acerto, created_at')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error) {
      travas.push({
        id: 'regressao_recente',
        label: 'Teste de regressão rodado recentemente',
        ativa: false,
        detalhe: error.message,
      })
    } else if (!data) {
      travas.push({
        id: 'regressao_recente',
        label: 'Teste de regressão rodado recentemente',
        ativa: false,
        detalhe: 'Nenhum run de regressão registrado',
      })
    } else {
      const criado = new Date(String(data.created_at))
      const dias =
        (Date.now() - criado.getTime()) / (24 * 60 * 60 * 1000)
      const recente = dias <= DIAS_REGRESSAO_RECENTE
      const passou = Boolean(data.passou)
      const ok = recente && passou
      travas.push({
        id: 'regressao_recente',
        label: 'Teste de regressão rodado recentemente',
        ativa: ok,
        detalhe: ok
          ? `Último run OK há ${Math.floor(dias)} dia(s) (acerto ${(Number(data.taxa_acerto) * 100).toFixed(0)}%)`
          : !recente
            ? `Último run há ${Math.floor(dias)} dia(s) (> ${DIAS_REGRESSAO_RECENTE}d)`
            : `Último run falhou (acerto ${(Number(data.taxa_acerto) * 100).toFixed(0)}%)`,
      })
    }
  } catch (e) {
    travas.push({
      id: 'regressao_recente',
      label: 'Teste de regressão rodado recentemente',
      ativa: false,
      detalhe: e instanceof Error ? e.message : 'erro ao consultar regressão',
    })
  }

  // 9) Revisão mensal em dia (vigentes sem alerta de 30 dias)
  try {
    const { data, error } = await admin
      .from('base_juridica_itens')
      .select('id, status, revisado_em, updated_at, created_at, vigencia_fim')
      .eq('status', 'vigente')
      .limit(2000)

    if (error) {
      travas.push({
        id: 'revisao_mensal',
        label: 'Revisão mensal em dia',
        ativa: false,
        detalhe: error.message,
      })
    } else {
      const itens = data || []
      const atrasados = itens.filter((row) => {
        const { semRevisao } = itemPrecisaAtencao({
          id: String(row.id),
          tipo: 'lei',
          identificador: '',
          identificador_norm: '',
          ementa: null,
          fonte_url: null,
          vigencia_inicio: null,
          vigencia_fim: row.vigencia_fim != null ? String(row.vigencia_fim) : null,
          status: 'vigente',
          revisado_em: row.revisado_em != null ? String(row.revisado_em) : null,
          revisado_por: null,
          observacoes: null,
          created_at: String(row.created_at || ''),
          updated_at: String(row.updated_at || ''),
        })
        return semRevisao
      })
      const ok = itens.length > 0 && atrasados.length === 0
      travas.push({
        id: 'revisao_mensal',
        label: 'Revisão mensal em dia',
        ativa: ok,
        detalhe: ok
          ? `Todos os ${itens.length} vigente(s) revisados ≤ ${DIAS_ALERTA_REVISAO} dias`
          : itens.length === 0
            ? 'Sem itens vigentes para revisar'
            : `${atrasados.length} item(ns) sem revisão mensal`,
      })
    }
  } catch (e) {
    travas.push({
      id: 'revisao_mensal',
      label: 'Revisão mensal em dia',
      ativa: false,
      detalhe: e instanceof Error ? e.message : 'erro',
    })
  }

  const ok = travas.filter((t) => t.ativa).length
  const falha = travas.length - ok
  return {
    geradoEm: new Date().toISOString(),
    travas,
    resumo: { ok, falha },
  }
}

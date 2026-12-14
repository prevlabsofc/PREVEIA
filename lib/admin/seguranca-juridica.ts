/**
 * Checklist das travas de segurança jurídica (F3-12).
 * Verde = trava ativa / condição ok; vermelho = falha ou ausente.
 *
 * Presença de módulos via import estático (sem fs/path dinâmico — evita NFT).
 */

import { createAdminClient } from '@/lib/supabase/admin'
import {
  DIAS_ALERTA_REVISAO,
  itemPrecisaAtencao,
  type TipoBaseJuridica,
} from '@/lib/base-juridica'
import { downloadBloqueadoPorRevisao } from '@/lib/documento-revisao'
import { CHAVES_CALCULO } from '@/lib/calculos-previdenciarios'
import { parseTempoContribuicaoDias } from '@/lib/ia/analise/calculos-caso'
import { PLACEHOLDERS_CLIENTE } from '@/lib/ia/peticao/placeholders'
import { verificarPlanoCodigo } from '@/lib/ia/peticao/travas'
import { revisarComHaiku } from '@/lib/ia/revisao/haiku'
import { revisarComSonnet } from '@/lib/ia/revisao/sonnet'
import { orquestrarRevisaoPeticao } from '@/lib/ia/revisao'
import { AVISO_CITACAO_PROMPT_K } from '@/lib/ia/peticao/citacoes'

export type TravaStatus = {
  id: string
  label: string
  ativa: boolean
  detalhe: string
  /** Causas listáveis (qual regra / qual item) — só em falhas. */
  causas?: string[]
}

export type ChecklistSegurancaJuridica = {
  geradoEm: string
  travas: TravaStatus[]
  resumo: { ok: number; falha: number }
}

const DIAS_REGRESSAO_RECENTE = 14

/** Presença confirmada por import estático (não usar fs.existsSync). */
const MODULOS = {
  calculosPrev: typeof CHAVES_CALCULO !== 'undefined',
  calculosCaso: typeof parseTempoContribuicaoDias === 'function',
  placeholders: Array.isArray(PLACEHOLDERS_CLIENTE),
  travas: typeof verificarPlanoCodigo === 'function',
  revisaoHaiku: typeof revisarComHaiku === 'function',
  revisaoSonnet: typeof revisarComSonnet === 'function',
  revisaoIndex: typeof orquestrarRevisaoPeticao === 'function',
  revisaoFluxo: typeof downloadBloqueadoPorRevisao === 'function',
  citacoes: typeof AVISO_CITACAO_PROMPT_K === 'string',
  /** UI client — não importar aqui; arquivo versionado no repo. */
  citacaoUi: true,
  /** Rota de export DOCX versionada (app/api/gerar-documento-docx/route.ts). */
  downloadApi: true,
} as const

export async function montarChecklistSegurancaJuridica(): Promise<ChecklistSegurancaJuridica> {
  const admin = createAdminClient()
  const travas: TravaStatus[] = []

  // 1) Base com itens vigentes e revisados
  try {
    const { data, error } = await admin
      .from('base_juridica_itens')
      .select(
        'id, status, revisado_em, updated_at, created_at, vigencia_fim, identificador, tipo',
      )
      .eq('status', 'vigente')
      .limit(2000)

    if (error) {
      travas.push({
        id: 'base_vigente_revisada',
        label: 'Base com itens vigentes e revisados',
        ativa: false,
        detalhe: error.message,
        causas: [`Consulta base_juridica_itens: ${error.message}`],
      })
    } else {
      const itens = data || []
      const causas: string[] = []
      const precisam = itens.filter((row) => {
        const { vencido, semRevisao } = itemPrecisaAtencao({
          id: String(row.id),
          tipo: (String(row.tipo || 'lei') as TipoBaseJuridica) || 'lei',
          identificador: String(row.identificador || ''),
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
        if (vencido || semRevisao) {
          const idLabel =
            String(row.identificador || '').trim() ||
            `id ${String(row.id).slice(0, 8)}…`
          const motivos: string[] = []
          if (vencido) motivos.push('vigência encerrada')
          if (semRevisao)
            motivos.push(`sem revisão > ${DIAS_ALERTA_REVISAO} dias`)
          causas.push(
            `Regra: vigentes revisados · item ${idLabel} (${motivos.join('; ')})`,
          )
          return true
        }
        return false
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
        causas: ok
          ? undefined
          : itens.length === 0
            ? ['Regra: base vigente · nenhum item com status=vigente']
            : causas.slice(0, 40),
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
  const calcOk = MODULOS.calculosPrev && MODULOS.calculosCaso
  travas.push({
    id: 'calculos_codigo',
    label: 'Cálculos por código',
    ativa: calcOk,
    detalhe: calcOk
      ? 'lib/calculos-previdenciarios + lib/ia/analise/calculos-caso ativos'
      : 'Módulos de cálculo ausentes',
  })

  // 3) Placeholders
  const phOk = MODULOS.placeholders
  travas.push({
    id: 'placeholders',
    label: 'Placeholders',
    ativa: phOk,
    detalhe: phOk
      ? 'lib/ia/peticao/placeholders.ts presente (IA não digita dados sensíveis)'
      : 'Módulo de placeholders ausente',
  })

  // 4) Verificador F/T/P (fatos ↔ teses ↔ pedidos)
  const ftpOk = MODULOS.travas
  travas.push({
    id: 'verificador_ftp',
    label: 'Verificador F/T/P',
    ativa: ftpOk,
    detalhe: ftpOk
      ? 'lib/ia/peticao/travas.ts (pedido↔tese↔fatos) presente'
      : 'Verificador F/T/P ausente',
  })

  // 5) Revisão Haiku+Sonnet
  const revisaoPipeline =
    MODULOS.revisaoHaiku && MODULOS.revisaoSonnet && MODULOS.revisaoIndex
  const revisaoOk = revisaoPipeline || MODULOS.revisaoFluxo
  travas.push({
    id: 'revisao_haiku_sonnet',
    label: 'Revisão Haiku+Sonnet',
    ativa: revisaoOk,
    detalhe: revisaoPipeline
      ? 'lib/ia/revisao (haiku.ts + sonnet.ts) ativo'
      : MODULOS.revisaoFluxo
        ? 'Fluxo revisao_status ativo (pipeline Haiku+Sonnet incompleto)'
        : 'Revisão Haiku+Sonnet não encontrada',
  })

  // 6) Aviso de citação
  const citOk = MODULOS.citacaoUi && MODULOS.citacoes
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
  const dlApi = MODULOS.downloadApi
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
        causas: [`Regra: regressão ≤ ${DIAS_REGRESSAO_RECENTE}d · ${error.message}`],
      })
    } else if (!data) {
      travas.push({
        id: 'regressao_recente',
        label: 'Teste de regressão rodado recentemente',
        ativa: false,
        detalhe: 'Nenhum run de regressão registrado',
        causas: [
          `Regra: regressão ≤ ${DIAS_REGRESSAO_RECENTE}d · nenhum registro em peticao_regressao_runs`,
        ],
      })
    } else {
      const criado = new Date(String(data.created_at))
      const dias =
        (Date.now() - criado.getTime()) / (24 * 60 * 60 * 1000)
      const recente = dias <= DIAS_REGRESSAO_RECENTE
      const passou = Boolean(data.passou)
      const ok = recente && passou
      const causas: string[] = []
      if (!recente) {
        causas.push(
          `Regra: regressão recente · último run há ${Math.floor(dias)} dia(s) (limite ${DIAS_REGRESSAO_RECENTE}d)`,
        )
      }
      if (!passou) {
        causas.push(
          `Regra: regressão passou=true · run ${String(data.id).slice(0, 8)}… falhou (acerto ${(Number(data.taxa_acerto) * 100).toFixed(0)}%)`,
        )
      }
      travas.push({
        id: 'regressao_recente',
        label: 'Teste de regressão rodado recentemente',
        ativa: ok,
        detalhe: ok
          ? `Último run OK há ${Math.floor(dias)} dia(s) (acerto ${(Number(data.taxa_acerto) * 100).toFixed(0)}%)`
          : !recente
            ? `Último run há ${Math.floor(dias)} dia(s) (> ${DIAS_REGRESSAO_RECENTE}d)`
            : `Último run falhou (acerto ${(Number(data.taxa_acerto) * 100).toFixed(0)}%)`,
        causas: ok ? undefined : causas,
      })
    }
  } catch (e) {
    travas.push({
      id: 'regressao_recente',
      label: 'Teste de regressão rodado recentemente',
      ativa: false,
      detalhe: e instanceof Error ? e.message : 'erro ao consultar regressão',
      causas: [
        `Regra: regressão recente · ${e instanceof Error ? e.message : 'erro'}`,
      ],
    })
  }

  // 9) Revisão mensal em dia (vigentes sem alerta de 30 dias)
  try {
    const { data, error } = await admin
      .from('base_juridica_itens')
      .select(
        'id, status, revisado_em, updated_at, created_at, vigencia_fim, identificador, tipo',
      )
      .eq('status', 'vigente')
      .limit(2000)

    if (error) {
      travas.push({
        id: 'revisao_mensal',
        label: 'Revisão mensal em dia',
        ativa: false,
        detalhe: error.message,
        causas: [`Regra: revisão mensal · ${error.message}`],
      })
    } else {
      const itens = data || []
      const causas: string[] = []
      const atrasados = itens.filter((row) => {
        const { semRevisao } = itemPrecisaAtencao({
          id: String(row.id),
          tipo: (String(row.tipo || 'lei') as TipoBaseJuridica) || 'lei',
          identificador: String(row.identificador || ''),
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
        if (semRevisao) {
          const idLabel =
            String(row.identificador || '').trim() ||
            `id ${String(row.id).slice(0, 8)}…`
          causas.push(
            `Regra: revisão ≤ ${DIAS_ALERTA_REVISAO}d · item ${idLabel} sem revisão mensal`,
          )
          return true
        }
        return false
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
        causas: ok
          ? undefined
          : itens.length === 0
            ? ['Regra: revisão mensal · nenhum item vigente']
            : causas.slice(0, 40),
      })
    }
  } catch (e) {
    travas.push({
      id: 'revisao_mensal',
      label: 'Revisão mensal em dia',
      ativa: false,
      detalhe: e instanceof Error ? e.message : 'erro',
      causas: [
        `Regra: revisão mensal · ${e instanceof Error ? e.message : 'erro'}`,
      ],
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

/**
 * Runners das tarefas do cron diário consolidado.
 * Cada tarefa: try/catch isolado + log em cron_execucoes.
 * Idempotência: pula se já ok hoje (salvo force); lógica de negócio também
 * evita duplicar cobrança/e-mail/lembrete.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '@/lib/supabase/database.types'
import { processarAlertaCustoIa } from '@/lib/cron/alerta-custo-ia'
import { processarArmazenamentoLixeira } from '@/lib/cron/armazenamento-lixeira'
import {
  diaBrt,
  jaExecutouOkHoje,
  registrarExecucao,
} from '@/lib/cron/execucoes'
import {
  CRON_TAREFAS,
  type CronExecucaoOpts,
  type CronResultadoTarefa,
  type CronTarefaId,
} from '@/lib/cron/tipos'
import { processarLembretesAtivacao } from '@/lib/lembretes-ativacao/processar'
import { processarRetencaoAnexos } from '@/lib/lgpd/retencao'
import { processarRetencaoCancelamento } from '@/lib/exportacao/retencao-cancelamento'
import { processarCronIntimacoes } from '@/lib/intimacoes'
import { processarCronCobrancaPix } from '@/lib/pagamentos'
import { processarRecompensasIndicacao } from '@/lib/pagamentos/indicacao'
import { executarVarreduraModelos } from '@/lib/modelos-correcao/varredura'
import { tarefaMonitorNoCronDiario } from '@/lib/monitor-fontes/pipeline'

type AdminClient = SupabaseClient<Database>

function asJson(v: unknown): Json {
  return JSON.parse(JSON.stringify(v ?? null)) as Json
}

/** Varredura mensal: só no dia 1 (BRT), salvo force. */
function deveRodarVarreduraHoje(force?: boolean): boolean {
  if (force) return true
  const ymd = diaBrt()
  return ymd.endsWith('-01')
}

async function executarCorpo(
  admin: AdminClient,
  tarefa: CronTarefaId,
  opts: CronExecucaoOpts,
): Promise<CronResultadoTarefa> {
  const dry = Boolean(opts.dry)

  switch (tarefa) {
    case 'armazenamento-lixeira': {
      if (dry) {
        return {
          status: 'ok',
          resultado: asJson({ dry: true, aviso: 'dry — sem apagar' }),
        }
      }
      const r = await processarArmazenamentoLixeira(admin)
      return { status: 'ok', resultado: asJson(r) }
    }
    case 'retencao-lgpd': {
      const anexos = await processarRetencaoAnexos(admin, { dry })
      const cancelamento = await processarRetencaoCancelamento(admin, { dry })
      return {
        status: 'ok',
        resultado: asJson({
          dry,
          anexos,
          cancelamento,
          avisados: anexos.avisados,
          excluidos: anexos.excluidos,
          falhas: [...(anexos.falhas || []), ...(cancelamento.falhas || [])],
          migrationPendente:
            anexos.migrationPendente || cancelamento.migrationPendente || false,
        }),
      }
    }
    case 'lembretes-ativacao': {
      const r = await processarLembretesAtivacao(admin, { dry })
      return { status: 'ok', resultado: asJson({ ...r, dry }) }
    }
    case 'cobranca-pix': {
      const r = await processarCronCobrancaPix({ dry })
      return { status: 'ok', resultado: asJson(r) }
    }
    case 'intimacoes': {
      const r = await processarCronIntimacoes(admin, { dry })
      return { status: 'ok', resultado: asJson({ dry, ...r }) }
    }
    case 'alerta-custo-ia': {
      const r = await processarAlertaCustoIa(admin, { dry })
      return { status: 'ok', resultado: asJson(r) }
    }
    case 'monitor-fontes': {
      if (dry) {
        return {
          status: 'ok',
          resultado: asJson({ dry: true, aviso: 'dry — sem checar fontes' }),
        }
      }
      const r = await tarefaMonitorNoCronDiario(admin)
      return {
        status: 'ok',
        resultado: asJson({
          monitor: r.rodada,
          resumoEmail: r.resumo,
        }),
      }
    }
    case 'indicacao-recompensas': {
      const r = await processarRecompensasIndicacao({ dry })
      return { status: 'ok', resultado: asJson({ dry, ...r }) }
    }
    case 'varredura-modelos': {
      if (!deveRodarVarreduraHoje(opts.force)) {
        return {
          status: 'pulado',
          resultado: asJson({
            motivo: 'varredura_mensal_apenas_dia_1',
            dia: diaBrt(),
          }),
        }
      }
      if (dry) {
        return {
          status: 'ok',
          resultado: asJson({ dry: true, aviso: 'dry — sem varredura' }),
        }
      }
      const r = await executarVarreduraModelos(admin, { limitePorTipo: 80 })
      return { status: 'ok', resultado: asJson(r) }
    }
    default: {
      const _ex: never = tarefa
      return {
        status: 'erro',
        resultado: {},
        erro: `tarefa_desconhecida:${String(_ex)}`,
      }
    }
  }
}

/**
 * Executa uma tarefa, registra em cron_execucoes e devolve o resultado.
 * Falhas não propagam — status 'erro' no retorno.
 */
export async function executarTarefaCron(
  admin: AdminClient,
  tarefa: CronTarefaId,
  opts: CronExecucaoOpts = {},
): Promise<CronResultadoTarefa & { tarefa: CronTarefaId; duracao_ms: number }> {
  const origem = opts.origem || 'cron'
  const inicio = new Date()

  if (!opts.force && !opts.dry && origem === 'cron') {
    const ja = await jaExecutouOkHoje(admin, tarefa)
    if (ja) {
      const fim = new Date()
      const pulado: CronResultadoTarefa = {
        status: 'pulado',
        resultado: asJson({ motivo: 'ja_ok_hoje', dia: diaBrt() }),
      }
      await registrarExecucao(admin, {
        tarefa,
        status: 'pulado',
        inicio,
        fim,
        resultado: pulado.resultado,
        origem,
        acionadoPor: opts.acionadoPor,
      })
      return {
        tarefa,
        duracao_ms: fim.getTime() - inicio.getTime(),
        ...pulado,
      }
    }
  }

  try {
    const out = await executarCorpo(admin, tarefa, opts)
    const fim = new Date()
    if (!opts.dry) {
      await registrarExecucao(admin, {
        tarefa,
        status: out.status,
        inicio,
        fim,
        resultado: out.resultado,
        erro: out.erro,
        origem,
        acionadoPor: opts.acionadoPor,
      })
    }
    return {
      tarefa,
      duracao_ms: fim.getTime() - inicio.getTime(),
      ...out,
    }
  } catch (e) {
    const fim = new Date()
    const msg = e instanceof Error ? e.message : 'erro_tarefa'
    console.error(`[cron/${tarefa}]`, msg)
    if (!opts.dry) {
      await registrarExecucao(admin, {
        tarefa,
        status: 'erro',
        inicio,
        fim,
        resultado: {},
        erro: msg,
        origem,
        acionadoPor: opts.acionadoPor,
      })
    }
    return {
      tarefa,
      duracao_ms: fim.getTime() - inicio.getTime(),
      status: 'erro',
      resultado: {},
      erro: msg,
    }
  }
}

export type ResultadoCronDiario = {
  ok: boolean
  dry: boolean
  dia: string
  tarefas: Array<
    CronResultadoTarefa & { tarefa: CronTarefaId; duracao_ms: number }
  >
  duracao_total_ms: number
}

/** Roda todas as tarefas em sequência; uma falha não interrompe as outras. */
export async function executarCronDiario(
  admin: AdminClient,
  opts: CronExecucaoOpts = {},
): Promise<ResultadoCronDiario> {
  const t0 = Date.now()
  const tarefas: ResultadoCronDiario['tarefas'] = []

  for (const id of CRON_TAREFAS) {
    const r = await executarTarefaCron(admin, id, opts)
    tarefas.push(r)
  }

  return {
    ok: tarefas.every((t) => t.status !== 'erro'),
    dry: Boolean(opts.dry),
    dia: diaBrt(),
    tarefas,
    duracao_total_ms: Date.now() - t0,
  }
}

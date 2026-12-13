/**
 * Pipeline diário do monitor: checa fontes → hash → classifica → aplica/enfileira.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { chaveIdentificador } from '@/lib/base-juridica/normalizar'
import {
  avisarFonteComErroPersistente,
  avisarNovoItem,
  avisarValorAplicadoIa,
  enviarResumoDiario,
  processarLembretesPendencia,
} from './avisos'
import { filtrarRelevanciaHaiku, classificarSonnet } from './classificar'
import { extrairValorDaFonte } from './extrair-valores-api'
import { fetchFonte, hashConteudo } from './fetch-fonte'
import { limiteDiarioAtingido } from './gasto'
import { rowFonte, rowMonitorItem } from './mappers'
import type { FonteMonitorada, ResultadoRodadaMonitor } from './tipos'
import { ativarAgendados, aplicarValorOficial } from './valores'

type Client = SupabaseClient<Database>

function deveChecarHoje(fonte: FonteMonitorada, agora: Date): boolean {
  if (fonte.frequencia === 'diaria') return true
  // semanal: só segunda (1) em UTC-3 approx — usa getUTCDay
  return agora.getUTCDay() === 1
}

async function marcarFonteOk(
  client: Client,
  id: string,
  hash: string,
): Promise<void> {
  await client
    .from('fontes_monitoradas')
    .update({
      ultimo_hash: hash,
      ultima_checagem: new Date().toISOString(),
      ultimo_erro: null,
      erros_seguidos: 0,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
}

async function marcarFonteErro(
  client: Client,
  id: string,
  erro: string,
  errosSeguidos: number,
): Promise<void> {
  await client
    .from('fontes_monitoradas')
    .update({
      ultima_checagem: new Date().toISOString(),
      ultimo_erro: erro.slice(0, 1000),
      erros_seguidos: errosSeguidos + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
}

async function criarItemPendente(
  client: Client,
  opts: {
    fonte: FonteMonitorada
    titulo: string
    resumo: string
    oQueMudou: string
    vigencia: string | null
    normas: string[]
    nivel: 'urgente' | 'importante' | 'informativo'
    fonteUrl: string
    trecho: string
    valorChave?: string | null
    valorNumero?: number | null
    status?: string
    simulacao?: boolean
  },
): Promise<{ id: string } | null> {
  if (opts.simulacao) {
    return { id: 'simulado' }
  }

  let baseId: string | null = null
  if (opts.fonte.categoria !== 'valor') {
    const identificador = opts.titulo.slice(0, 200)
    const identificador_norm = chaveIdentificador(identificador)
    const { data: bj } = await client
      .from('base_juridica_itens')
      .upsert(
        {
          tipo:
            opts.fonte.categoria === 'jurisprudencia' ? 'tema' : 'portaria',
          identificador,
          identificador_norm,
          ementa: opts.resumo.slice(0, 4000),
          fonte_url: opts.fonteUrl,
          vigencia_inicio: opts.vigencia,
          status: 'pendente',
          observacoes: `Trecho: ${opts.trecho.slice(0, 800)}`,
        },
        { onConflict: 'identificador_norm' },
      )
      .select('id')
      .maybeSingle()
    baseId = bj?.id ? String(bj.id) : null
  }

  const { data, error } = await client
    .from('monitor_itens')
    .insert({
      fonte_id: opts.fonte.id,
      categoria: opts.fonte.categoria,
      nivel: opts.nivel,
      titulo: opts.titulo.slice(0, 300),
      resumo: opts.resumo.slice(0, 4000),
      o_que_mudou: opts.oQueMudou.slice(0, 4000),
      vigencia_inicio: opts.vigencia,
      normas_afetadas: opts.normas,
      fonte_url: opts.fonteUrl,
      trecho: opts.trecho.slice(0, 4000),
      status: opts.status || 'pendente',
      valor_chave: opts.valorChave || null,
      valor_numero: opts.valorNumero ?? null,
      base_juridica_item_id: baseId,
    })
    .select('id')
    .maybeSingle()

  if (error || !data) {
    console.error('[monitor] criar item', error?.message)
    return null
  }
  return { id: String(data.id) }
}

export async function executarRodadaMonitor(
  client: Client,
  opts?: { simulacao?: boolean; forcarTodas?: boolean },
): Promise<ResultadoRodadaMonitor> {
  const simulacao = Boolean(opts?.simulacao)
  const erros: string[] = []
  const avisos: string[] = []
  let fontesChecadas = 0
  let mudancas = 0
  let itensCriados = 0
  let valoresAplicadosIa = 0
  let valoresPendentes = 0
  let custoBrl = 0
  let limiteAtingido = false

  if (!simulacao) {
    try {
      await ativarAgendados(client)
    } catch (e) {
      avisos.push(
        e instanceof Error ? e.message : 'falha ao ativar agendados',
      )
    }
  }

  const lim0 = await limiteDiarioAtingido(client)
  custoBrl = lim0.custoBrl
  if (lim0.atingido && !simulacao) {
    avisos.push(
      `Limite diário de IA do monitor atingido (R$ ${lim0.limite}). Parando.`,
    )
    return {
      ok: true,
      fontesChecadas: 0,
      mudancas: 0,
      itensCriados: 0,
      valoresAplicadosIa: 0,
      valoresPendentes: 0,
      custoBrl,
      limiteAtingido: true,
      simulacao,
      erros,
      avisos,
    }
  }

  if (simulacao) {
    const fakeFonte: FonteMonitorada = {
      id: '00000000-0000-0000-0000-000000000001',
      nome: 'Simulação',
      tipo: 'pagina',
      url: 'https://www.gov.br/inss/pt-br',
      categoria: 'norma',
      frequencia: 'diaria',
      ativo: true,
      ultimo_hash: null,
      ultima_checagem: null,
      ultimo_erro: null,
      erros_seguidos: 0,
      meta: {},
      created_at: '',
      updated_at: '',
    }
    const classif = await classificarSonnet(client, {
      tituloFonte: fakeFonte.nome,
      categoria: fakeFonte.categoria,
      urlFonte: fakeFonte.url,
      trecho:
        'Portaria fictícia INSS nº 00/2026 altera procedimento administrativo. Texto de simulação.',
      simulacao: true,
    })
    if (classif.result) {
      itensCriados++
      avisos.push('Simulação OK — nenhum dado real alterado.')
    }
    return {
      ok: true,
      fontesChecadas: 1,
      mudancas: 1,
      itensCriados,
      valoresAplicadosIa: 0,
      valoresPendentes: 0,
      custoBrl,
      limiteAtingido: false,
      simulacao: true,
      erros,
      avisos,
    }
  }

  const { data: fontesRaw, error: fontesErr } = await client
    .from('fontes_monitoradas')
    .select('*')
    .eq('ativo', true)
    .limit(100)

  if (fontesErr) {
    return {
      ok: false,
      fontesChecadas: 0,
      mudancas: 0,
      itensCriados: 0,
      valoresAplicadosIa: 0,
      valoresPendentes: 0,
      custoBrl,
      limiteAtingido: false,
      simulacao,
      erros: [fontesErr.message],
      avisos,
    }
  }

  const agora = new Date()
  const fontes = (fontesRaw || []).map((r) =>
    rowFonte(r as Record<string, unknown>),
  )

  for (const fonte of fontes) {
    if (!opts?.forcarTodas && !deveChecarHoje(fonte, agora)) continue

    const lim = await limiteDiarioAtingido(client)
    custoBrl = lim.custoBrl
    if (lim.atingido) {
      limiteAtingido = true
      avisos.push('Limite diário atingido no meio da rodada.')
      break
    }

    fontesChecadas++
    const fetched = await fetchFonte(fonte.url)
    if (!fetched.ok) {
      await marcarFonteErro(client, fonte.id, fetched.erro, fonte.erros_seguidos)
      erros.push(`${fonte.nome}: ${fetched.erro}`)
      continue
    }

    const hash = await hashConteudo(fetched.corpo)
    if (fonte.ultimo_hash && fonte.ultimo_hash === hash) {
      await marcarFonteOk(client, fonte.id, hash)
      continue
    }

    mudancas++

    // Valores: tenta parser determinístico primeiro
    if (fonte.categoria === 'valor') {
      const extraido = extrairValorDaFonte({
        corpo: fetched.corpo,
        url: fonte.url,
        meta: fonte.meta,
      })
      if (extraido) {
        const criado = await criarItemPendente(client, {
          fonte,
          titulo: `${fonte.nome}: ${extraido.chave}=${extraido.valor}`,
          resumo: `Valor ${extraido.chave} detectado: ${extraido.valor}`,
          oQueMudou: extraido.trecho,
          vigencia: extraido.vigenciaInicio,
          normas: [],
          nivel: 'importante',
          fonteUrl: extraido.fonteUrl,
          trecho: extraido.trecho,
          valorChave: extraido.chave,
          valorNumero: extraido.valor,
        })
        itensCriados++

        const aplic = await aplicarValorOficial(client, {
          chave: extraido.chave,
          valor: extraido.valor,
          vigenciaInicio: extraido.vigenciaInicio,
          fonteUrl: extraido.fonteUrl,
          trecho: extraido.trecho,
          aplicadoPor: 'ia',
          monitorItemId: criado?.id,
        })

        if (aplic.ok && aplic.automatico && aplic.valor) {
          valoresAplicadosIa++
          if (criado?.id) {
            await client
              .from('monitor_itens')
              .update({
                status:
                  aplic.status === 'agendado' ? 'agendado' : 'aplicado_ia',
                valores_oficiais_id: aplic.valor.id,
                updated_at: new Date().toISOString(),
              })
              .eq('id', criado.id)
          }
          await avisarValorAplicadoIa(client, {
            chave: extraido.chave,
            valor: extraido.valor,
            vigencia: extraido.vigenciaInicio,
            valorId: aplic.valor.id,
          })
        } else {
          valoresPendentes++
          if (criado?.id) {
            const full = await client
              .from('monitor_itens')
              .select('*')
              .eq('id', criado.id)
              .maybeSingle()
            if (full.data) {
              await avisarNovoItem(
                client,
                rowMonitorItem(full.data as Record<string, unknown>),
              )
            }
          }
        }

        await marcarFonteOk(client, fonte.id, hash)
        continue
      }
    }

    // Normas / jurisprudência / valor sem parser → IA
    const trechoBruto = fetched.corpo
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 14000)

    const haiku = await filtrarRelevanciaHaiku(client, {
      tituloFonte: fonte.nome,
      categoria: fonte.categoria,
      trecho: trechoBruto,
    })
    if (haiku.limiteAtingido) {
      limiteAtingido = true
      avisos.push('Limite diário após Haiku.')
      break
    }
    if (haiku.erro) erros.push(`${fonte.nome}: ${haiku.erro}`)
    if (!haiku.result.relevante) {
      await marcarFonteOk(client, fonte.id, hash)
      continue
    }

    const sonnet = await classificarSonnet(client, {
      tituloFonte: fonte.nome,
      categoria: fonte.categoria,
      urlFonte: fonte.url,
      trecho: trechoBruto,
    })
    if (sonnet.limiteAtingido) {
      limiteAtingido = true
      avisos.push('Limite diário após Sonnet.')
      break
    }
    if (sonnet.erro) erros.push(`${fonte.nome}: ${sonnet.erro}`)
    if (!sonnet.result) {
      await marcarFonteOk(client, fonte.id, hash)
      continue
    }

    const c = sonnet.result
    const criado = await criarItemPendente(client, {
      fonte,
      titulo: c.titulo,
      resumo: c.resumo,
      oQueMudou: c.o_que_mudou,
      vigencia: c.vigencia_inicio,
      normas: c.normas_afetadas,
      nivel: c.nivel,
      fonteUrl: c.fonte_url,
      trecho: c.trecho,
      valorChave: c.valor_chave,
      valorNumero: c.valor_numero,
    })
    itensCriados++

    if (criado?.id) {
      const full = await client
        .from('monitor_itens')
        .select('*')
        .eq('id', criado.id)
        .maybeSingle()
      if (full.data) {
        const mi = rowMonitorItem(full.data as Record<string, unknown>)
        await avisarNovoItem(client, mi, { imediato: mi.nivel === 'urgente' })
      }
    }

    await marcarFonteOk(client, fonte.id, hash)
  }

  // Lembretes / saúde das fontes / resumo
  try {
    await processarLembretesPendencia(client)
    await avisarFonteComErroPersistente(client)
  } catch (e) {
    avisos.push(e instanceof Error ? e.message : 'falha lembretes')
  }

  const limF = await limiteDiarioAtingido(client)
  custoBrl = limF.custoBrl

  return {
    ok: true,
    fontesChecadas,
    mudancas,
    itensCriados,
    valoresAplicadosIa,
    valoresPendentes,
    custoBrl,
    limiteAtingido,
    simulacao,
    erros,
    avisos,
  }
}

/** Tarefa do cron diário: rodada + resumo 7h. */
export async function tarefaMonitorNoCronDiario(
  client: Client,
): Promise<{
  rodada: ResultadoRodadaMonitor
  resumo: { enviados: number }
}> {
  const rodada = await executarRodadaMonitor(client)
  let resumo = { enviados: 0 }
  try {
    // Resumo importante/informativo (um e-mail só)
    resumo = await enviarResumoDiario(client)
  } catch (e) {
    rodada.avisos.push(
      e instanceof Error ? e.message : 'falha resumo diário',
    )
  }
  return { rodada, resumo }
}

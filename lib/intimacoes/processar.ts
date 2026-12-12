/**
 * Orquestra busca DJEN → triagem Haiku → cálculo de prazo → vínculo → prazo a confirmar.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  consultarComunicacoesPorOab,
  type ComunicacaoDjen,
} from '@/lib/djen'
import {
  calcularPrazoIntimacao,
  resolverParametrosPrazo,
} from './calcular-prazo'
import { notificarIntimacaoNova } from './notificar'
import { triarIntimacaoComHaiku } from './triagem'
import { vincularPorNumeroProcesso } from './vincular'
import type {
  ImportacaoIntimacaoOpts,
  OabAlvo,
  ResultadoImportacaoIntimacao,
} from './tipos'

function isoDiasAtras(dias: number): string {
  const d = new Date()
  d.setDate(d.getDate() - dias)
  return d.toISOString().slice(0, 10)
}

function hojeIso(): string {
  return new Date().toISOString().slice(0, 10)
}

/** Escritórios ativos = offices com owner e lawyers com plan ≠ cancelado. */
export async function listarOabsAtivas(db: SupabaseClient): Promise<OabAlvo[]> {
  const { data: oabs, error } = await db
    .from('lawyer_oabs')
    .select('lawyer_id, numero, uf')
    .limit(2000)

  if (error) throw new Error(error.message)
  if (!oabs?.length) return []

  const lawyerIds = [...new Set(oabs.map((o) => String(o.lawyer_id)))]
  const { data: lawyers, error: lawErr } = await db
    .from('lawyers')
    .select('id, email, name, office_id, plan')
    .in('id', lawyerIds)

  if (lawErr) throw new Error(lawErr.message)

  const lawyerMap = new Map(
    (lawyers || []).map((l) => [
      String(l.id),
      {
        id: String(l.id),
        email: (l.email as string | null) || null,
        name: (l.name as string | null) || null,
        office_id: (l.office_id as string | null) || null,
        plan: String(l.plan || '').toLowerCase(),
      },
    ]),
  )

  const officeIds = [
    ...new Set(
      [...lawyerMap.values()]
        .map((l) => l.office_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ]

  const ownerByOffice = new Map<string, string | null>()
  if (officeIds.length > 0) {
    const { data: offices } = await db
      .from('offices')
      .select('id, owner_id')
      .in('id', officeIds)
    for (const o of offices || []) {
      ownerByOffice.set(String(o.id), (o.owner_id as string | null) || null)
    }
  }

  const out: OabAlvo[] = []
  const vistos = new Set<string>()

  for (const oab of oabs) {
    const lawyer = lawyerMap.get(String(oab.lawyer_id))
    if (!lawyer) continue
    if (!lawyer.office_id) continue
    if (lawyer.plan === 'canceled' || lawyer.plan === 'cancelado' || lawyer.plan === 'blocked') {
      continue
    }
    if (!ownerByOffice.has(lawyer.office_id)) continue

    const numero = String(oab.numero || '').replace(/\D/g, '')
    const uf = String(oab.uf || '').trim().toUpperCase()
    if (numero.length < 3 || uf.length !== 2) continue

    const chave = `${lawyer.id}:${numero}:${uf}`
    if (vistos.has(chave)) continue
    vistos.add(chave)

    out.push({
      lawyerId: lawyer.id,
      officeId: lawyer.office_id,
      oabNumero: numero,
      oabUf: uf,
      email: lawyer.email,
      nome: lawyer.name,
      ownerId: ownerByOffice.get(lawyer.office_id) || null,
    })
  }

  return out
}

async function idsJaImportados(
  db: SupabaseClient,
  lawyerId: string,
  externoIds: string[],
): Promise<Set<string>> {
  if (externoIds.length === 0) return new Set()
  const { data } = await db
    .from('prazos')
    .select('origem_externo_id')
    .eq('lawyer_id', lawyerId)
    .in('origem_externo_id', externoIds)
  return new Set(
    (data || [])
      .map((r) => r.origem_externo_id as string | null)
      .filter((id): id is string => Boolean(id)),
  )
}

function montarLinhaPrazo(opts: {
  lawyerId: string
  officeId: string | null
  comunicacao: ComunicacaoDjen
  triagemResumo: string
  pedido: string
  tipoAto: string
  contaTexto: string
  dataPrazo: string
  dias: number
  contagem: 'uteis' | 'corridos'
  dataDisponibilizacao: string
  vinculo: 'vinculado' | 'sem_vinculo'
  processoId: string | null
  clientId: string | null
  clienteNome: string
  responsavelId: string
  linkTeor: string
}) {
  const c = opts.comunicacao
  const titulo = `${opts.tipoAto}${c.tipoDocumento ? ` — ${c.tipoDocumento}` : ''}`.trim()
  const observacao = [
    opts.pedido,
    opts.contaTexto,
    `Importado do DJEN/CNJ (${c.tribunal || 'tribunal n/d'}, ${c.orgao || 'órgão n/d'}).`,
    opts.linkTeor ? `Teor: ${opts.linkTeor}` : '',
  ]
    .filter(Boolean)
    .join(' ')

  return {
    lawyer_id: opts.lawyerId,
    office_id: opts.officeId,
    titulo: titulo.slice(0, 200),
    tipo: opts.tipoAto.slice(0, 80) || 'Intimação',
    data_prazo: opts.dataPrazo,
    data_prazo_sugerida: opts.dataPrazo,
    data_disponibilizacao: opts.dataDisponibilizacao,
    processo: c.numeroProcessoFormatado || c.numeroProcesso,
    cliente: opts.clienteNome,
    prioridade: /cita[cç][aã]o/i.test(c.tipoComunicacao) ? 'alta' : 'normal',
    concluido: false,
    origem: 'djen',
    origem_externo_id: String(c.id),
    observacao: observacao.slice(0, 4000),
    assigned_lawyer_id: opts.responsavelId,
    confirmacao_status: 'a_confirmar',
    resumo_ia: opts.triagemResumo.slice(0, 500),
    conta_prazo: opts.contaTexto.slice(0, 1000),
    prazo_dias: opts.dias,
    prazo_contagem: opts.contagem,
    processo_id: opts.processoId,
    client_id: opts.clientId,
    vinculo: opts.vinculo,
    lembretes_enviados: [],
  }
}

/**
 * Importa comunicações DJEN como prazos "a confirmar" (manual ou cron).
 */
export async function importarIntimacoesDjen(
  db: SupabaseClient,
  opts: ImportacaoIntimacaoOpts & { oabNumero: string; oabUf: string },
): Promise<ResultadoImportacaoIntimacao | { ok: false; erro: string; mensagem: string }> {
  const dataInicio = opts.dataInicio || isoDiasAtras(30)
  const dataFim = opts.dataFim || hojeIso()

  const resultado = await consultarComunicacoesPorOab(opts.oabNumero, opts.oabUf, {
    tribunal: opts.tribunal,
    dataInicio,
    dataFim,
  })

  if (!resultado.ok) {
    return { ok: false, erro: resultado.erro, mensagem: resultado.mensagem }
  }

  if (resultado.comunicacoes.length === 0) {
    return {
      ok: true,
      encontradas: 0,
      novas: 0,
      jaImportadas: 0,
      parcial: resultado.parcial,
      prazos: [],
      errosTriagem: 0,
    }
  }

  const ids = resultado.comunicacoes.map((c) => String(c.id))
  const existentes = await idsJaImportados(db, opts.lawyerId, ids)
  const novas = resultado.comunicacoes.filter((c) => !existentes.has(String(c.id)))

  if (novas.length === 0) {
    return {
      ok: true,
      encontradas: resultado.comunicacoes.length,
      novas: 0,
      jaImportadas: resultado.comunicacoes.length,
      parcial: resultado.parcial,
      prazos: [],
      errosTriagem: 0,
    }
  }

  const inseridos: Record<string, unknown>[] = []
  let errosTriagem = 0
  const usarIa = opts.usarIa !== false

  for (const comunicacao of novas) {
    try {
      const triagem = await triarIntimacaoComHaiku(comunicacao, { pularIa: !usarIa })
      const params = resolverParametrosPrazo({
        tipoComunicacao: comunicacao.tipoComunicacao,
        tipoDocumento: comunicacao.tipoDocumento,
        resumo: comunicacao.resumo,
        prazoDiasIa: triagem.prazoDiasSugerido,
        contagemIa: triagem.contagemSugerida,
      })

      const dataDisp =
        comunicacao.dataDisponibilizacao || hojeIso()
      const conta = calcularPrazoIntimacao({
        dataDisponibilizacao: dataDisp,
        dias: params.dias,
        contagem: params.contagem,
      })

      if (!conta) {
        errosTriagem += 1
        continue
      }

      const vinculo = await vincularPorNumeroProcesso(db, {
        numeroProcesso: comunicacao.numeroProcesso,
        officeId: opts.officeId,
        lawyerId: opts.lawyerId,
        ownerId: opts.ownerId || null,
      })

      const responsavelId =
        vinculo.responsavelId || opts.ownerId || opts.lawyerId

      const linha = montarLinhaPrazo({
        lawyerId: opts.lawyerId,
        officeId: opts.officeId,
        comunicacao,
        triagemResumo: triagem.resumo,
        pedido: triagem.pedido,
        tipoAto: triagem.tipoAto,
        contaTexto: `${conta.contaTexto} (${params.motivo}).`,
        dataPrazo: conta.dataPrazo,
        dias: conta.dias,
        contagem: conta.contagem,
        dataDisponibilizacao: dataDisp,
        vinculo: vinculo.vinculo,
        processoId: vinculo.processoId,
        clientId: vinculo.clientId,
        clienteNome: vinculo.clienteNome,
        responsavelId,
        linkTeor: comunicacao.link,
      })

      const { data: row, error: insErr } = await db
        .from('prazos')
        .insert(linha)
        .select()
        .single()

      if (insErr || !row) {
        // corrida de dedupe
        if (insErr?.code === '23505') continue
        console.warn('[intimacoes] insert:', insErr?.message)
        errosTriagem += 1
        continue
      }

      const prazoRow = row as Record<string, unknown>
      inseridos.push(prazoRow)

      if (opts.notificar !== false) {
        const semVinculo = vinculo.vinculo === 'sem_vinculo'
        await notificarIntimacaoNova(db, {
          lawyerId: responsavelId,
          officeId: opts.officeId,
          prazoId: String(prazoRow.id),
          titulo: semVinculo
            ? `Nova intimação (sem vínculo): ${linha.titulo}`
            : `Nova intimação a confirmar: ${linha.titulo}`,
          corpo:
            `${triagem.resumo} ${conta.contaTexto}` +
            (semVinculo
              ? ' Sem vínculo automático — associe o cliente na tela de Prazos.'
              : ''),
          email: opts.emailResponsavel || null,
          dataPrazo: conta.dataPrazo,
          processo: linha.processo,
          semVinculo,
        })
      }
    } catch (e) {
      errosTriagem += 1
      console.warn(
        '[intimacoes] item:',
        e instanceof Error ? e.message : e,
      )
    }
  }

  return {
    ok: true,
    encontradas: resultado.comunicacoes.length,
    novas: inseridos.length,
    jaImportadas: resultado.comunicacoes.length - novas.length,
    parcial: resultado.parcial,
    prazos: inseridos,
    errosTriagem,
  }
}

export type ResultadoCronIntimacoes = {
  oabs: number
  encontradas: number
  novas: number
  jaImportadas: number
  errosOab: number
  errosTriagem: number
  lembretes: Awaited<ReturnType<typeof import('./lembretes').processarLembretesIntimacao>>
}

/**
 * Cron diário: varre OABs ativas (janela curta) + envia lembretes 5/2/1.
 */
export async function processarCronIntimacoes(
  db: SupabaseClient,
  opts?: { dry?: boolean; maxOabs?: number },
): Promise<ResultadoCronIntimacoes> {
  const { processarLembretesIntimacao } = await import('./lembretes')

  const oabs = await listarOabsAtivas(db)
  const limite = opts?.maxOabs ?? 80
  const lote = oabs.slice(0, limite)

  let encontradas = 0
  let novas = 0
  let jaImportadas = 0
  let errosOab = 0
  let errosTriagem = 0

  // Janela curta no cron (Hobby / tempo de função): últimos 3 dias.
  const dataInicio = isoDiasAtras(3)
  const dataFim = hojeIso()

  for (const alvo of lote) {
    if (opts?.dry) continue
    try {
      const r = await importarIntimacoesDjen(db, {
        lawyerId: alvo.lawyerId,
        officeId: alvo.officeId,
        oabNumero: alvo.oabNumero,
        oabUf: alvo.oabUf,
        ownerId: alvo.ownerId,
        emailResponsavel: alvo.email,
        nomeResponsavel: alvo.nome,
        dataInicio,
        dataFim,
        usarIa: true,
        notificar: true,
      })
      if (!r.ok) {
        errosOab += 1
        continue
      }
      encontradas += r.encontradas
      novas += r.novas
      jaImportadas += r.jaImportadas
      errosTriagem += r.errosTriagem
    } catch (e) {
      errosOab += 1
      console.warn(
        '[cron/intimacoes] OAB',
        alvo.oabNumero,
        alvo.oabUf,
        e instanceof Error ? e.message : e,
      )
    }
  }

  const lembretes = await processarLembretesIntimacao(db, { dry: opts?.dry })

  return {
    oabs: lote.length,
    encontradas,
    novas,
    jaImportadas,
    errosOab,
    errosTriagem,
    lembretes,
  }
}

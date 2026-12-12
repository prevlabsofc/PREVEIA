/**
 * Retenção de anexos: caso ativo permanece; após encerramento + N meses, apaga.
 * Avisa o dono 7 dias antes.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { asRows } from '@/lib/supabase/as-db-patch'
import { criarNotificacoes } from '@/lib/notifications'
import { apagarDadosCliente } from '@/lib/lgpd/exclusao'
import {
  RETENCAO_AVISO_DIAS,
  RETENCAO_MESES_PADRAO,
} from '@/lib/lgpd/constantes'

export type CandidatoRetencao = {
  client_id: string
  client_nome: string | null
  office_id: string
  owner_id: string | null
  meses: number
  encerrado_em: string
  exclusao_em: string
  dias_restantes: number
}

function addMonths(iso: string, months: number): Date {
  const d = new Date(iso)
  d.setUTCMonth(d.getUTCMonth() + months)
  return d
}

function diasEntre(a: Date, b: Date): number {
  return Math.ceil((b.getTime() - a.getTime()) / (24 * 60 * 60 * 1000))
}

export async function listarCandidatosRetencao(
  admin: SupabaseClient,
  agora = new Date(),
): Promise<CandidatoRetencao[]> {
  const { data: offices, error: offErr } = await admin
    .from('offices')
    .select('id, owner_id, retencao_anexos_meses')

  if (offErr) {
    // Coluna ainda não existe — tenta sem ela
    if (/retencao_anexos_meses|does not exist|schema cache/i.test(offErr.message)) {
      return []
    }
    throw offErr
  }

  const candidatos: CandidatoRetencao[] = []

  for (const o of asRows<
    {
      id: string
      owner_id: string | null
      retencao_anexos_meses?: number | null
    }[]
  >(offices || [])) {
    const meses =
      typeof o.retencao_anexos_meses === 'number' && o.retencao_anexos_meses > 0
        ? o.retencao_anexos_meses
        : RETENCAO_MESES_PADRAO

    const { data: clients } = await admin
      .from('clients')
      .select('id, name, status, caso_encerrado_em, updated_at, office_id')
      .eq('office_id', o.id)
      .eq('status', 'archived')

    for (const c of asRows<
      {
        id: string
        name: string | null
        status: string | null
        caso_encerrado_em: string | null
        updated_at: string | null
        office_id: string | null
      }[]
    >(clients || [])) {
      const encerrado = c.caso_encerrado_em || c.updated_at
      if (!encerrado) continue
      const exclusao = addMonths(encerrado, meses)
      const dias = diasEntre(agora, exclusao)
      candidatos.push({
        client_id: c.id,
        client_nome: c.name,
        office_id: o.id,
        owner_id: o.owner_id,
        meses,
        encerrado_em: encerrado,
        exclusao_em: exclusao.toISOString(),
        dias_restantes: dias,
      })
    }
  }

  return candidatos
}

export type ResultadoCronRetencao = {
  avisados: number
  excluidos: number
  falhas: string[]
  migrationPendente?: boolean
}

export async function processarRetencaoAnexos(
  admin: SupabaseClient,
  opts?: { dry?: boolean },
): Promise<ResultadoCronRetencao> {
  const dry = Boolean(opts?.dry)
  const falhas: string[] = []
  let avisados = 0
  let excluidos = 0

  let candidatos: CandidatoRetencao[]
  try {
    candidatos = await listarCandidatosRetencao(admin)
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'erro'
    if (/does not exist|schema cache|Could not find|retencao/i.test(msg)) {
      return { avisados: 0, excluidos: 0, falhas: [], migrationPendente: true }
    }
    throw e
  }

  const agora = new Date()

  for (const c of candidatos) {
    // Já passou da retenção → apagar
    if (c.dias_restantes <= 0) {
      if (dry) {
        excluidos += 1
        continue
      }
      try {
        const r = await apagarDadosCliente({
          admin,
          clientId: c.client_id,
          officeId: c.office_id,
          acionadoPor: null,
          origem: 'retencao_cron',
        })
        if (!r.ok && r.resumo.falhas.length) {
          falhas.push(`${c.client_id}: ${r.resumo.falhas.join('; ')}`)
        }
        excluidos += 1
        await admin
          .from('lgpd_retencao_avisos')
          .delete()
          .eq('client_id', c.client_id)
      } catch (e) {
        falhas.push(
          `${c.client_id}: ${e instanceof Error ? e.message : 'erro'}`,
        )
      }
      continue
    }

    // Janela de aviso (7 dias ou menos, ainda não passou)
    if (c.dias_restantes <= RETENCAO_AVISO_DIAS && c.owner_id) {
      if (dry) {
        avisados += 1
        continue
      }
      const { data: ja } = await admin
        .from('lgpd_retencao_avisos')
        .select('id')
        .eq('client_id', c.client_id)
        .maybeSingle()

      if (ja) continue

      const dataBr = new Date(c.exclusao_em).toLocaleDateString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
      })
      await criarNotificacoes(admin, {
        userIds: [c.owner_id],
        titulo: 'Anexos serão excluídos em breve (retenção LGPD)',
        tipo: 'warning',
        corpo: `Cliente "${c.client_nome || c.client_id}": anexos e resumos serão apagados em ${c.dias_restantes} dia(s) (previsão ${dataBr}), conforme a retenção de ${c.meses} meses após o encerramento do caso. Ajuste em Ajustes → Privacidade e dados se necessário.`,
        officeId: c.office_id,
        categoria: 'sistema',
        link: `/clientes/${c.client_id}`,
        refId: c.client_id,
        meta: {
          tipo: 'retencao_aviso',
          exclusao_em: c.exclusao_em,
          dias_restantes: c.dias_restantes,
        },
      })

      const { error: avErr } = await admin.from('lgpd_retencao_avisos').upsert({
        client_id: c.client_id,
        office_id: c.office_id,
        avisado_em: agora.toISOString(),
        exclusao_prevista_em: c.exclusao_em,
      })
      if (avErr) {
        if (!/does not exist|schema cache/i.test(avErr.message)) {
          falhas.push(`aviso ${c.client_id}: ${avErr.message}`)
        }
      } else {
        avisados += 1
      }
    }
  }

  return { avisados, excluidos, falhas }
}

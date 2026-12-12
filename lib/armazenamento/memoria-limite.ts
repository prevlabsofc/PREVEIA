/**
 * Checagem de limite de itens da memória da IA (somente contagem).
 * Usado por api/ia-memoria — não altera conteúdo/aprendizado.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { memoriaItensDoPlano } from '@/lib/planos/limites'
import {
  MSG_ESPACO_CHEIO,
  HREF_GERENCIAR_ARMAZENAMENTO,
  HREF_COMPRAR_ESPACO,
} from '@/lib/armazenamento/tipos'
import { resolverEscopoArmazenamento } from '@/lib/armazenamento/uso'

export type ChecagemMemoria =
  | {
      ok: true
      usados: number
      limite: number | null
      restantes: number | null
      aviso80: boolean
      aviso95: boolean
    }
  | {
      ok: false
      codigo: 'memoria_cheia'
      message: string
      usados: number
      limite: number
      hrefGerenciar: string
      hrefComprar: string
    }

export async function contarItensMemoriaProprios(
  supabase: SupabaseClient,
  userId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from('ia_memoria')
    .select('id', { count: 'exact', head: true })
    .eq('lawyer_id', userId)

  if (error) return 0
  return count ?? 0
}

export async function checarLimiteMemoriaAntesDeCriar(
  supabase: SupabaseClient,
  userId: string,
): Promise<ChecagemMemoria> {
  const escopo = await resolverEscopoArmazenamento(supabase, userId)
  if (escopo.isSuperAdmin) {
    const usados = await contarItensMemoriaProprios(supabase, userId)
    return {
      ok: true,
      usados,
      limite: null,
      restantes: null,
      aviso80: false,
      aviso95: false,
    }
  }

  const limite = memoriaItensDoPlano(escopo.planId)
  const usados = await contarItensMemoriaProprios(supabase, userId)

  if (limite == null) {
    return {
      ok: true,
      usados,
      limite: null,
      restantes: null,
      aviso80: false,
      aviso95: false,
    }
  }

  if (usados >= limite) {
    return {
      ok: false,
      codigo: 'memoria_cheia',
      message: MSG_ESPACO_CHEIO,
      usados,
      limite,
      hrefGerenciar: HREF_GERENCIAR_ARMAZENAMENTO,
      hrefComprar: HREF_COMPRAR_ESPACO,
    }
  }

  const pct = limite > 0 ? (usados / limite) * 100 : 100
  return {
    ok: true,
    usados,
    limite,
    restantes: Math.max(0, limite - usados),
    aviso80: pct >= 80,
    aviso95: pct >= 95,
  }
}

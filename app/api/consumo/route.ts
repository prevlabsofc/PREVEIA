/**
 * GET /api/consumo — resumo de cotas do usuário logado (barra lateral + avisos).
 * Usa lib/supabase/admin + obterPlanoEfetivo (via cota).
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { obterResumoCota } from '@/lib/planos/cota'
import { PACOTES_AVULSOS, normalizarPlano } from '@/lib/planos/limites'
import {
  SupabaseAdminConfigError,
  SupabaseAdminKeyError,
  createAdminClient,
  normalizeAdminSupabaseError,
} from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function souSuperAdmin(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: { from: (...args: any[]) => any },
  userId: string,
): Promise<boolean> {
  const { data } = await supabase
    .from('lawyers')
    .select('is_super_admin')
    .eq('id', userId)
    .maybeSingle()
  return Boolean(data?.is_super_admin)
}

function motivoCurtoDeErro(err: Error & { codigo?: string; code?: string }): string {
  const codigo = String(err.codigo || err.code || '')
  if (
    err instanceof SupabaseAdminKeyError ||
    codigo === 'supabase_admin_key_invalid'
  ) {
    return 'Erro de chave do Supabase'
  }
  if (
    err instanceof SupabaseAdminConfigError ||
    codigo === 'supabase_admin_config' ||
    codigo === 'config_ausente'
  ) {
    return 'Erro de chave do Supabase'
  }
  if (/plano|plan/i.test(err.message) || codigo === 'plano_nao_encontrado') {
    return 'Plano não encontrado'
  }
  return 'Consumo indisponível'
}

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const isSuperAdmin = await souSuperAdmin(
    contexto.sessao.supabase,
    contexto.sessao.user.id,
  )

  try {
    // Valida admin client (URL/chave) — falha explícita
    createAdminClient()

    const resumo = await obterResumoCota(
      contexto.sessao.user.id,
      contexto.acesso.officeId,
      { throwOnError: true },
    )

    if (!resumo) {
      console.error('[api/consumo] resumo null', {
        userId: contexto.sessao.user.id,
        officeId: contexto.acesso.officeId,
      })
      const motivo = 'Plano não encontrado'
      return Response.json(
        {
          erro: isSuperAdmin ? motivo : 'Consumo indisponível',
          codigo: 'consumo_indisponivel',
          motivoCurto: motivo,
          isSuperAdmin,
        },
        { status: 503 },
      )
    }

    const plan = normalizarPlano(resumo.plan)
    const podeComprarPacote = plan !== 'trial' && !resumo.ilimitado

    return Response.json({
      ...resumo.consumo,
      usado: resumo.usado,
      limite: resumo.limite,
      ilimitado: resumo.ilimitado,
      isSuperAdmin: resumo.isSuperAdmin || isSuperAdmin,
      plan: resumo.consumo.plan || plan,
      planNome: resumo.planNome,
      podeComprarPacote,
      pacotes: podeComprarPacote ? PACOTES_AVULSOS : null,
    })
  } catch (e: unknown) {
    const normalized = normalizeAdminSupabaseError(e) as Error & {
      code?: string
      codigo?: string
    }
    console.error(
      '[api/consumo] erro real:',
      normalized.message,
      normalized.codigo || normalized.code,
      e,
    )
    const motivo = motivoCurtoDeErro(normalized)
    return Response.json(
      {
        erro: isSuperAdmin ? motivo : 'Consumo indisponível',
        codigo: normalized.codigo || normalized.code || 'consumo_indisponivel',
        motivoCurto: motivo,
        isSuperAdmin,
      },
      { status: 503 },
    )
  }
}

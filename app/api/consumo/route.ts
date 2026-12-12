/**
 * GET /api/consumo — resumo de cotas + barras (Meu plano / sidebar) + histórico do mês.
 * Usa obterPerfilAdvogado + obterResumoCota (obterPlanoEfetivo via cota).
 * Enterprise = "Uso ilimitado" (ilimitado: true).
 * Query: ?historico=1 para incluir eventos do mês.
 */

import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  listarHistoricoConsumo,
  obterResumoCota,
  type BarraRecurso,
} from '@/lib/planos/cota'
import {
  LIMITES_POR_PLANO,
  PACOTES_AVULSOS,
  normalizarPlano,
  obterPlanoEfetivoDoUsuario,
} from '@/lib/planos/limites'
import {
  listarPacotesComerciais,
  precoNoCartao,
} from '@/lib/planos/pacotes'
import { obterPerfilAdvogado } from '@/lib/perfil/obterPerfilAdvogado'
import {
  SupabaseAdminConfigError,
  SupabaseAdminKeyError,
  createAdminClient,
  normalizeAdminSupabaseError,
} from '@/lib/supabase/admin'
import { ALL_OFFICES_ID, isAllOfficesSelection } from '@/lib/office-scope'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function barraZero(limite: number | null, aoAtingir: string): BarraRecurso {
  return {
    usado: 0,
    limite,
    pacoteExtra: 0,
    pct: 0,
    aviso80: false,
    aviso100: false,
    aoAtingir,
  }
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
  if (
    /plano|plan/i.test(err.message) ||
    codigo === 'plano_nao_encontrado'
  ) {
    return 'Plano não encontrado'
  }
  if (
    codigo === 'perfil_indisponivel' ||
    codigo === 'consumo_indisponivel'
  ) {
    return 'Consumo indisponível'
  }
  return 'Consumo indisponível'
}

function logErroConsumo(contexto: string, err: unknown) {
  const e = err as {
    message?: string
    code?: string
    codigo?: string
    details?: string
    hint?: string
    stack?: string
    name?: string
    cause?: unknown
  }
  console.error('[api/consumo] erro exato do Supabase:', {
    contexto,
    name: e?.name,
    message: e?.message,
    code: e?.code,
    codigo: e?.codigo,
    details: e?.details,
    hint: e?.hint,
    cause: e?.cause,
    raw:
      typeof err === 'object' && err
        ? JSON.stringify(err, Object.getOwnPropertyNames(err as object)).slice(0, 2000)
        : String(err),
    stack: e?.stack?.split('\n').slice(0, 8).join('\n'),
  })
}

function resumoFallbackZerado(opts: {
  plan: string
  planNome: string
  officeId: string | null
  officeNome: string | null
  isSuperAdmin: boolean
  ilimitado: boolean
}) {
  const plan = normalizarPlano(opts.plan)
  const limites = LIMITES_POR_PLANO[plan]
  const ilimitado = opts.ilimitado || plan === 'enterprise' || opts.isSuperAdmin
  const zero = { usado: 0, limite: limites.peticoes, pacoteExtra: 0 }
  const zeroMsg = { usado: 0, limite: limites.mensagens, pacoteExtra: 0 }
  return {
    peticoes: zero,
    mensagens: zeroMsg,
    anexos: { usado: 0, limite: limites.anexos, pacoteExtra: 0 },
    contratos_ia: { usado: 0, limite: limites.contratosIa, pacoteExtra: 0 },
    pdfs: barraZero(limites.pdfPorMes ?? null, 'Sem novos PDFs até o próximo mês.'),
    imagens: barraZero(
      limites.imagemPorMes ?? null,
      'Sem novas imagens até o próximo mês.',
    ),
    leitura: barraZero(
      limites.paginasLeituraPorMes ?? null,
      'Leituras/OCR pausadas até o próximo mês.',
    ),
    armazenamento: barraZero(
      limites.espacoBytes ?? null,
      'Espaço cheio. Apague arquivos ou compre +10 GB.',
    ),
    memoriaIa: barraZero(
      limites.memoriaItens ?? null,
      'Memória da IA sem espaço para novos itens.',
    ),
    plan,
    planNome: ilimitado ? 'Enterprise' : opts.planNome,
    escopoCota: limites.escopoCota,
    officeIdCota: opts.officeId,
    trialExpiresAt: null,
    trialDiasRestantes: null,
    trialExpirado: false,
    pctPeticoes: 0,
    pctMensagens: 0,
    aviso80: [] as string[],
    aviso100: [] as string[],
    avisoRecursos80: [] as string[],
    avisoRecursos100: [] as string[],
    usado: 0,
    limite: limites.peticoes,
    ilimitado,
    isSuperAdmin: opts.isSuperAdmin,
    podeComprarPacote: plan !== 'trial' && !ilimitado,
    pacotes: plan !== 'trial' && !ilimitado ? PACOTES_AVULSOS : null,
    pacotesComerciais:
      plan !== 'trial' && !ilimitado ? listarPacotesComerciais() : null,
    officeId: opts.officeId,
    officeNome: opts.officeNome,
    rotuloUso: ilimitado ? 'Uso ilimitado' : undefined,
    historico: [] as unknown[],
  }
}

export async function GET(req: Request) {
  const contexto = await sessaoComAcesso(req)
  if (!contexto) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const userId = contexto.sessao.user.id
  const url = new URL(req.url)
  const querHistorico =
    url.searchParams.get('historico') === '1' ||
    url.searchParams.get('historico') === 'true'
  const headerOffice = (req.headers.get('x-office-id') || '').trim()
  const officePreferido =
    headerOffice &&
    !isAllOfficesSelection(headerOffice) &&
    headerOffice !== ALL_OFFICES_ID
      ? headerOffice
      : contexto.acesso.officeId

  let isSuperAdmin = false

  try {
    const admin = createAdminClient()

    const perfil = await obterPerfilAdvogado(userId, {
      supabase: admin,
      officeIdPreferido: officePreferido,
      email: contexto.sessao.user.email,
      name:
        (contexto.sessao.user.user_metadata?.full_name as string) ||
        (contexto.sessao.user.user_metadata?.name as string) ||
        contexto.acesso.nome,
    })

    isSuperAdmin = Boolean(perfil.lawyer.is_super_admin)
    const officeId = perfil.officeId

    let resumo = null as Awaited<ReturnType<typeof obterResumoCota>>
    try {
      resumo = await obterResumoCota(userId, officeId, {
        throwOnError: true,
      })
    } catch (e) {
      logErroConsumo('obterResumoCota throw', e)
      resumo = await obterResumoCota(userId, officeId, {
        throwOnError: false,
      })
    }

    if (!resumo) {
      console.error('[api/consumo] resumo null — fallback plano+zero', {
        userId,
        officeId,
        temOffice: Boolean(officeId),
        created: perfil.created,
        planFallback: perfil.lawyer.plan,
      })
      let plan = normalizarPlano(perfil.lawyer.plan)
      let planNome = LIMITES_POR_PLANO[plan].nome
      try {
        const efetivo = await obterPlanoEfetivoDoUsuario({
          userId,
          officeId,
          isSuperAdmin,
          plan: perfil.lawyer.plan,
          trialExpiresAt: perfil.lawyer.trial_expires_at,
          adminClient: admin,
        })
        plan = efetivo.planId
        planNome = efetivo.planNome
      } catch (e) {
        logErroConsumo('obterPlanoEfetivoDoUsuario fallback', e)
      }
      return Response.json(
        resumoFallbackZerado({
          plan,
          planNome,
          officeId,
          officeNome: perfil.office?.nome || null,
          isSuperAdmin,
          ilimitado: isSuperAdmin || plan === 'enterprise',
        }),
      )
    }

    const plan = normalizarPlano(resumo.plan)
    const ilimitado = Boolean(resumo.ilimitado) || plan === 'enterprise'
    const podeComprarPacote = plan !== 'trial' && !ilimitado

    let historico: Awaited<ReturnType<typeof listarHistoricoConsumo>> = []
    if (querHistorico) {
      historico = await listarHistoricoConsumo({
        userId,
        officeId: resumo.officeIdCota || officeId,
        limite: 80,
      })
    }

    const comerciais = podeComprarPacote ? listarPacotesComerciais() : null
    const comerciaisComCartao = comerciais
      ? {
          peticoes: comerciais.peticoes.map((p) => ({
            ...p,
            precoCartaoBrl: precoNoCartao(p.precoBrl),
          })),
          mensagens: comerciais.mensagens.map((p) => ({
            ...p,
            precoCartaoBrl: precoNoCartao(p.precoBrl),
          })),
          armazenamento: {
            ...comerciais.armazenamento,
            precoCartaoBrl: precoNoCartao(comerciais.armazenamento.precoBrl),
          },
        }
      : null

    return Response.json({
      ...resumo.consumo,
      usado: resumo.usado,
      limite: resumo.limite,
      ilimitado,
      isSuperAdmin: resumo.isSuperAdmin || isSuperAdmin,
      plan: resumo.consumo.plan || plan,
      planNome: ilimitado ? 'Enterprise' : resumo.planNome,
      podeComprarPacote,
      pacotes: podeComprarPacote ? PACOTES_AVULSOS : null,
      pacotesComerciais: comerciaisComCartao,
      officeId: perfil.officeId,
      officeNome: perfil.office?.nome || null,
      rotuloUso: ilimitado ? 'Uso ilimitado' : undefined,
      historico,
    })
  } catch (e: unknown) {
    logErroConsumo('GET catch', e)
    const normalized = normalizeAdminSupabaseError(e) as Error & {
      code?: string
      codigo?: string
      details?: string
      hint?: string
    }
    console.error('[api/consumo] erro normalizado:', {
      message: normalized.message,
      code: normalized.code,
      codigo: normalized.codigo,
      details: (normalized as { details?: string }).details,
      hint: (normalized as { hint?: string }).hint,
    })
    const motivo = motivoCurtoDeErro(normalized)
    return Response.json({
      indisponivel: true,
      erro: isSuperAdmin ? motivo : 'Consumo indisponível',
      codigo: normalized.codigo || normalized.code || 'consumo_indisponivel',
      motivoCurto: motivo,
      isSuperAdmin,
    })
  }
}

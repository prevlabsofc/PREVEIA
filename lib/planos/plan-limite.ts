/**
 * Limite de plano — tipos, constantes e helpers puros (client + server).
 * Respostas HTTP / PostHog server: `@/lib/planos/plan-limite.server`.
 */

import {
  LIMITES_POR_PLANO,
  PLANOS_COMERCIAIS,
  normalizarPlano,
  type EscopoCota,
  type PlanoLimiteId,
  type TipoCota,
} from '@/lib/planos/limites'

export const PLAN_LIMIT_REACHED = 'PLAN_LIMIT_REACHED' as const

/** Recursos com cota/limite de plano já existentes no código. */
export type RecursoPlano =
  | 'mensagens'
  | 'peticoes'
  | 'anexos'
  | 'contratos'
  | 'equipe'
  | 'armazenamento'
  | 'memoria'
  | 'pdfs'
  | 'imagens'
  | 'whatsapp'
  | 'importacoes'
  | 'paginas_leitura'

export type EscopoPlanoLimite = 'usuario' | 'escritorio'

export type PlanLimitReachedBody = {
  code: typeof PLAN_LIMIT_REACHED
  recurso: RecursoPlano
  plano_atual: PlanoLimiteId
  usado: number
  limite: number
  /** ISO date (yyyy-mm-dd) do 1º dia do próximo mês UTC, ou null se não renova. */
  renova_em: string | null
  escopo: EscopoPlanoLimite
  pode_alterar_plano: boolean
  /** Compat com consumidores legados (modal / eventos). */
  codigo?: 'cota_esgotada' | 'trial_expirado'
  tipo?: TipoCota
  message?: string
  label?: string
  escopo_cota?: EscopoCota
  podeComprarPacote?: boolean
}

export const RECURSO_LABEL: Record<RecursoPlano, string> = {
  mensagens: 'mensagens',
  peticoes: 'petições',
  anexos: 'anexos',
  contratos: 'contratos',
  equipe: 'usuários da equipe',
  armazenamento: 'armazenamento',
  memoria: 'itens de memória',
  pdfs: 'PDFs',
  imagens: 'imagens',
  whatsapp: 'conversas WhatsApp',
  importacoes: 'importações em massa',
  paginas_leitura: 'páginas de leitura',
}

export function tipoCotaParaRecurso(tipo: TipoCota): RecursoPlano {
  switch (tipo) {
    case 'mensagem':
      return 'mensagens'
    case 'peticao':
      return 'peticoes'
    case 'anexo':
      return 'anexos'
    case 'contrato_ia':
      return 'contratos'
    default:
      return 'mensagens'
  }
}

export function escopoCotaParaPlano(escopo: EscopoCota): EscopoPlanoLimite {
  return escopo === 'office' ? 'escritorio' : 'usuario'
}

/** Próximo plano comercial acima do atual (trial → Autônomo). */
export function proximoPlanoAcima(
  plan: string | null | undefined,
): PlanoLimiteId | null {
  const id = normalizarPlano(plan)
  if (id === 'trial') return 'starter'
  if (id === 'enterprise') return null
  const i = PLANOS_COMERCIAIS.indexOf(id)
  if (i < 0 || i >= PLANOS_COMERCIAIS.length - 1) return null
  return PLANOS_COMERCIAIS[i + 1]!
}

function valorLimiteRecurso(
  planId: PlanoLimiteId,
  recurso: RecursoPlano,
): number {
  const L = LIMITES_POR_PLANO[planId]
  switch (recurso) {
    case 'mensagens':
      return L.mensagens
    case 'peticoes':
      return L.peticoes
    case 'anexos':
      return L.anexos
    case 'contratos':
      return L.contratosIa
    case 'equipe':
      return L.maxUsuariosAtivos == null ? Number.POSITIVE_INFINITY : L.maxUsuariosAtivos
    case 'armazenamento':
      return L.espacoBytes
    case 'memoria':
      return L.memoriaItens == null ? Number.POSITIVE_INFINITY : L.memoriaItens
    case 'pdfs':
      return L.pdfPorMes == null ? Number.POSITIVE_INFINITY : L.pdfPorMes
    case 'imagens':
      return L.imagemPorMes == null ? Number.POSITIVE_INFINITY : L.imagemPorMes
    case 'whatsapp':
      return L.whatsappConversasMes
    case 'importacoes':
      return L.importacaoMassa ? 1 : 0
    case 'paginas_leitura':
      return L.paginasLeituraPorMes == null
        ? Number.POSITIVE_INFINITY
        : L.paginasLeituraPorMes
    default:
      return 0
  }
}

/**
 * Próximo plano que realmente AUMENTA o limite do recurso.
 * Enterprise / sem plano acima → null.
 */
export function cardProximoPlanoQueAumenta(
  plan: string | null | undefined,
  recurso: RecursoPlano,
): {
  id: PlanoLimiteId
  nome: string
  precoMensalBrl: number
  limite: number
} | null {
  const atual = normalizarPlano(plan)
  const atualVal = valorLimiteRecurso(atual, recurso)
  const cadeia: PlanoLimiteId[] =
    atual === 'trial'
      ? [...PLANOS_COMERCIAIS]
      : PLANOS_COMERCIAIS.slice(PLANOS_COMERCIAIS.indexOf(atual) + 1)

  for (const id of cadeia) {
    const nextVal = valorLimiteRecurso(id, recurso)
    if (nextVal > atualVal) {
      const L = LIMITES_POR_PLANO[id]
      return {
        id,
        nome: L.nome,
        precoMensalBrl: L.precoMensalBrl,
        limite: Number.isFinite(nextVal) ? nextVal : nextVal,
      }
    }
  }
  return null
}

/** @deprecated Preferir cardProximoPlanoQueAumenta(plan, 'mensagens'). */
export function cardProximoPlano(plan: string | null | undefined) {
  const card = cardProximoPlanoQueAumenta(plan, 'mensagens')
  if (!card) return null
  return {
    id: card.id,
    nome: card.nome,
    precoMensalBrl: card.precoMensalBrl,
    mensagens: card.limite,
  }
}

/** Renovação da cota mensal (calendário UTC, alinhado a `periodoAtualYm`). */
export function dataRenovacaoCotaMensal(d = new Date()): string {
  const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))
  return next.toISOString().slice(0, 10)
}

export function formatarRenovaEmBr(
  isoDate: string | null | undefined,
): string | null {
  if (!isoDate) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim())
  if (!m) return null
  return `${m[3]}/${m[2]}/${m[1]}`
}

/** Recursos cuja cota zera todo mês. */
export function recursoRenovaMensalmente(recurso: RecursoPlano): boolean {
  return (
    recurso === 'mensagens' ||
    recurso === 'peticoes' ||
    recurso === 'anexos' ||
    recurso === 'contratos' ||
    recurso === 'pdfs' ||
    recurso === 'imagens' ||
    recurso === 'whatsapp' ||
    recurso === 'paginas_leitura'
  )
}

/**
 * Pacotes avulsos com checkout funcional hoje: só mensagens e petições.
 * Armazenamento avulso existe no catálogo, mas o checkout de pacote não
 * seleciona o bump — não oferecer o botão.
 */
export function recursoTemPacoteAvulso(recurso: RecursoPlano): boolean {
  return recurso === 'mensagens' || recurso === 'peticoes'
}

export function formatarLimiteRecurso(
  recurso: RecursoPlano,
  limite: number,
): string {
  if (!Number.isFinite(limite)) return 'Ilimitado'
  if (recurso === 'armazenamento') {
    const gb = limite / (1024 * 1024 * 1024)
    if (gb >= 1) {
      return `${gb % 1 === 0 ? gb.toFixed(0) : gb.toFixed(1)} GB`
    }
    const mb = limite / (1024 * 1024)
    return `${mb % 1 === 0 ? mb.toFixed(0) : mb.toFixed(0)} MB`
  }
  return limite.toLocaleString('pt-BR')
}

export function ehPlanLimitReached(
  body: unknown,
): body is PlanLimitReachedBody {
  if (!body || typeof body !== 'object') return false
  const o = body as Record<string, unknown>
  return o.code === PLAN_LIMIT_REACHED
}

/** Aceita payload novo ou legado (CHAT_LIMIT_REACHED / cota_esgotada). */
export function normalizarPlanLimitPayload(
  body: unknown,
): PlanLimitReachedBody | null {
  if (!body || typeof body !== 'object') return null
  const o = body as Record<string, unknown>

  if (o.code === PLAN_LIMIT_REACHED) {
    const recurso = (o.recurso as RecursoPlano) || 'mensagens'
    const plano = normalizarPlano(String(o.plano_atual || 'trial'))
    const escopoRaw = o.escopo ?? o.escopo_cota
    const escopo: EscopoPlanoLimite =
      escopoRaw === 'escritorio' || escopoRaw === 'office'
        ? 'escritorio'
        : 'usuario'
    return {
      code: PLAN_LIMIT_REACHED,
      recurso,
      plano_atual: plano,
      usado: Number(o.usado) || 0,
      limite: Number(o.limite) || 0,
      renova_em:
        o.renova_em === null || o.renova_em === undefined
          ? null
          : String(o.renova_em),
      escopo,
      pode_alterar_plano: o.pode_alterar_plano !== false,
      codigo:
        o.codigo === 'trial_expirado' ? 'trial_expirado' : 'cota_esgotada',
      tipo: o.tipo as TipoCota | undefined,
      message: typeof o.message === 'string' ? o.message : undefined,
      label: typeof o.label === 'string' ? o.label : RECURSO_LABEL[recurso],
      escopo_cota: escopo === 'escritorio' ? 'office' : 'user',
      podeComprarPacote: recursoTemPacoteAvulso(recurso),
    }
  }

  // Legado chat
  if (o.code === 'CHAT_LIMIT_REACHED') {
    return normalizarPlanLimitPayload({
      ...o,
      code: PLAN_LIMIT_REACHED,
      recurso: 'mensagens',
      escopo:
        o.escopo_cota === 'office' || o.escopo === 'escritorio'
          ? 'escritorio'
          : 'usuario',
    })
  }

  const codigo = String(o.codigo || o.error || o.erro || '')
  if (
    codigo !== 'cota_esgotada' &&
    codigo !== 'trial_expirado' &&
    codigo !== 'trial_expired' &&
    codigo !== 'limite_usuarios_plano' &&
    codigo !== 'equipe_plano_indisponivel' &&
    codigo !== 'espaco_cheio' &&
    codigo !== 'cota_pdf' &&
    codigo !== 'cota_imagem' &&
    codigo !== 'memoria_cheia' &&
    codigo !== 'limite' &&
    codigo !== 'importacao_plano'
  ) {
    return null
  }

  let recurso: RecursoPlano = 'mensagens'
  if (codigo === 'limite_usuarios_plano' || codigo === 'equipe_plano_indisponivel') {
    recurso = 'equipe'
  } else if (codigo === 'espaco_cheio') {
    recurso = 'armazenamento'
  } else if (codigo === 'cota_pdf') {
    recurso = 'pdfs'
  } else if (codigo === 'cota_imagem') {
    recurso = 'imagens'
  } else if (codigo === 'memoria_cheia') {
    recurso = 'memoria'
  } else if (codigo === 'limite') {
    recurso = 'whatsapp'
  } else if (codigo === 'importacao_plano') {
    recurso = 'importacoes'
  } else if (o.tipo === 'peticao') {
    recurso = 'peticoes'
  } else if (o.tipo === 'anexo') {
    recurso = 'anexos'
  } else if (o.tipo === 'contrato_ia') {
    recurso = 'contratos'
  } else if (o.tipo === 'mensagem' || o.recurso === 'mensagens') {
    recurso = 'mensagens'
  } else if (typeof o.recurso === 'string') {
    recurso = o.recurso as RecursoPlano
  }

  const plano = normalizarPlano(
    String(o.plano_atual || o.plan || o.planId || 'trial'),
  )
  const escopoRaw = o.escopo ?? o.escopo_cota ?? o.escopoCota
  const escopo: EscopoPlanoLimite =
    escopoRaw === 'escritorio' || escopoRaw === 'office'
      ? 'escritorio'
      : LIMITES_POR_PLANO[plano].escopoCota === 'office'
        ? 'escritorio'
        : 'usuario'

  return {
    code: PLAN_LIMIT_REACHED,
    recurso,
    plano_atual: plano,
    usado: Number(o.usado) || 0,
    limite: Number(o.limite) || 0,
    renova_em:
      o.renova_em === null
        ? null
        : o.renova_em
          ? String(o.renova_em)
          : recursoRenovaMensalmente(recurso) &&
              !(plano === 'trial' && recurso === 'peticoes')
            ? dataRenovacaoCotaMensal()
            : null,
    escopo,
    pode_alterar_plano: o.pode_alterar_plano !== false,
    codigo:
      codigo === 'trial_expirado' || codigo === 'trial_expired'
        ? 'trial_expirado'
        : 'cota_esgotada',
    tipo: o.tipo as TipoCota | undefined,
    message: typeof o.message === 'string' ? o.message : undefined,
    label: typeof o.label === 'string' ? o.label : RECURSO_LABEL[recurso],
    escopo_cota: escopo === 'escritorio' ? 'office' : 'user',
    podeComprarPacote: recursoTemPacoteAvulso(recurso),
  }
}

/** Compat: nome antigo do chat. */
export const CHAT_LIMIT_REACHED = PLAN_LIMIT_REACHED
export type ChatLimitReachedBody = PlanLimitReachedBody
export const ehChatLimitReached = ehPlanLimitReached

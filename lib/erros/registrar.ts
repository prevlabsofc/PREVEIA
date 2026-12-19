/**
 * Registro automático e envio ao suporte — só metadados técnicos (LGPD).
 */

import { captureException, isSentryEnabled } from '@/lib/monitoring/sentry'
import type { RelatorioErro } from '@/lib/erros/tipos'

const autoEnviado = new Map<string, number>()
const AUTO_COOLDOWN_MS = 60_000

function chaveAuto(relatorio: RelatorioErro): string {
  return [
    relatorio.userId || 'anon',
    relatorio.tipo,
    relatorio.rotaApi || relatorio.rotaTela || '',
    relatorio.statusHttp ?? '',
  ].join('|')
}

export function payloadTecnicoSeguro(relatorio: RelatorioErro): Record<string, unknown> {
  return {
    codigo: relatorio.codigo,
    tipo: relatorio.tipo,
    origem: relatorio.origem,
    rota_tela: relatorio.rotaTela,
    rota_api: relatorio.rotaApi,
    metodo: relatorio.metodo,
    status_http: relatorio.statusHttp,
    mensagem_tecnica: relatorio.mensagemTecnica,
    horario_iso: relatorio.horarioIso,
    horario_brasilia: relatorio.horarioBrasilia,
    versao_app: relatorio.versaoApp,
    navegador: relatorio.navegador,
    user_id: relatorio.userId,
    office_id: relatorio.officeId,
    sentry_event_id: relatorio.sentryEventId,
  }
}

/** Envia ao Sentry com tag do código Marple (sem PII). */
export function reportarNoSentry(
  relatorio: RelatorioErro,
  erroOriginal?: unknown,
): string | null {
  if (!isSentryEnabled()) return null
  try {
    const err =
      erroOriginal instanceof Error
        ? erroOriginal
        : new Error(`[${relatorio.codigo}] ${relatorio.tipo}: ${relatorio.titulo}`)
    const eventId = captureException(err, {
      tags: {
        marple_error_code: relatorio.codigo,
        marple_error_tipo: relatorio.tipo,
      },
      extra: payloadTecnicoSeguro(relatorio),
      level: relatorio.tipo === 'TEL' || relatorio.tipo === 'SRV' ? 'error' : 'warning',
    })
    if (eventId) relatorio.sentryEventId = eventId
    return eventId || relatorio.sentryEventId
  } catch {
    return null
  }
}

/**
 * Registro automático no servidor (5xx / timeout / tela).
 * No máx. 1 registro igual por usuário a cada 60 s.
 */
export async function registrarErroAutomatico(
  relatorio: RelatorioErro,
): Promise<void> {
  if (!relatorio.registroAutomatico) return
  if (typeof window === 'undefined') return

  const key = chaveAuto(relatorio)
  const agora = Date.now()
  const ultimo = autoEnviado.get(key)
  if (ultimo != null && agora - ultimo < AUTO_COOLDOWN_MS) return
  autoEnviado.set(key, agora)

  reportarNoSentry(relatorio)

  try {
    await fetch('/api/erros/registrar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        ...payloadTecnicoSeguro(relatorio),
        origem_registro: 'auto',
      }),
    })
  } catch {
    /* silencioso — não encadear erros */
  }
}

export type EnviarSuporteOpts = {
  relatorio: RelatorioErro
  oQueEstavaFazendo?: string
  screenshotData?: string | null
  officeId?: string | null
}

/** Envio manual via "Enviar ao suporte" → feedback/problema + registro. */
export async function enviarErroAoSuporte(
  opts: EnviarSuporteOpts,
): Promise<{ ok: true; id?: string } | { ok: false; error: string }> {
  const { relatorio } = opts
  reportarNoSentry(relatorio)

  const descricaoParts = [
    `[${relatorio.codigo}] ${relatorio.titulo}`,
    opts.oQueEstavaFazendo?.trim()
      ? `O que eu estava fazendo: ${opts.oQueEstavaFazendo.trim().slice(0, 2000)}`
      : null,
  ].filter(Boolean)

  try {
    const res = await fetch('/api/feedback/problema', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        descricao: descricaoParts.join('\n\n'),
        pagina_atual: relatorio.rotaTela,
        navegador: relatorio.navegador,
        screenshot_data: opts.screenshotData || null,
        console_erros: [],
        office_id: opts.officeId || relatorio.officeId,
        meta: {
          codigo_erro: relatorio.codigo,
          ...payloadTecnicoSeguro(relatorio),
        },
        codigo_erro: relatorio.codigo,
      }),
    })

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean
      id?: string
      error?: string
    }

    if (!res.ok) {
      return { ok: false, error: data.error || 'Não foi possível enviar ao suporte.' }
    }

    // Também registra na tabela de erros (origem suporte), sem cooldown.
    void fetch('/api/erros/registrar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        ...payloadTecnicoSeguro(relatorio),
        origem_registro: 'suporte',
        feedback_id: data.id || null,
      }),
    }).catch(() => {})

    return { ok: true, id: data.id }
  } catch {
    return { ok: false, error: 'Falha de rede ao enviar. Tente novamente.' }
  }
}

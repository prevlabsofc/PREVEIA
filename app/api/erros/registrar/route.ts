/**
 * POST /api/erros/registrar — registro técnico de erros do cliente (auto ou suporte).
 * LGPD: só códigos, rotas sem query, status, ids técnicos, navegador.
 */

import { createServerComponentClient } from '@/lib/supabase/server'
import { isCodigoErroMarple } from '@/lib/erros/codigo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Body = {
  codigo?: string
  tipo?: string
  origem?: string
  rota_tela?: string | null
  rota_api?: string | null
  metodo?: string | null
  status_http?: number | null
  mensagem_tecnica?: string | null
  horario_iso?: string | null
  horario_brasilia?: string | null
  versao_app?: string | null
  navegador?: string | null
  user_id?: string | null
  office_id?: string | null
  sentry_event_id?: string | null
  origem_registro?: 'auto' | 'suporte'
  feedback_id?: string | null
}

const TIPOS = new Set(['NET', 'TMO', 'SRV', 'AUT', 'PER', 'NFD', 'TEL'])

function limparTexto(v: unknown, max: number): string | null {
  if (v == null) return null
  const s = String(v).trim()
  if (!s) return null
  return s.slice(0, max)
}

function rotaLimpa(v: unknown): string | null {
  const s = limparTexto(v, 500)
  if (!s) return null
  return s.split('?')[0]?.split('#')[0] || null
}

export async function POST(req: Request) {
  const supabase = await createServerComponentClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => ({}))) as Body
  const codigo = limparTexto(body.codigo, 32)
  if (!codigo || !isCodigoErroMarple(codigo)) {
    return Response.json({ error: 'codigo inválido' }, { status: 400 })
  }

  const tipo = limparTexto(body.tipo, 8)?.toUpperCase() || codigo.split('-')[1] || 'TEL'
  if (!TIPOS.has(tipo)) {
    return Response.json({ error: 'tipo inválido' }, { status: 400 })
  }

  const origemRegistro =
    body.origem_registro === 'suporte' ? 'suporte' : 'auto'

  // Rate limit: 1 igual (mesmo codigo+tipo+rota) por usuário / 60s (só auto)
  if (origemRegistro === 'auto') {
    const desde = new Date(Date.now() - 60_000).toISOString()
    const { data: recentes } = await supabase
      .from('erros_cliente')
      .select('id')
      .eq('lawyer_id', user.id)
      .eq('codigo', codigo)
      .eq('origem_registro', 'auto')
      .gte('created_at', desde)
      .limit(1)

    if (recentes && recentes.length > 0) {
      return Response.json({ ok: true, deduped: true })
    }

    // Também dedupe por tipo+rota_api (mesmo erro regenerando código)
    const rotaApi = rotaLimpa(body.rota_api)
    if (rotaApi) {
      const { data: same } = await supabase
        .from('erros_cliente')
        .select('id')
        .eq('lawyer_id', user.id)
        .eq('tipo', tipo)
        .eq('rota_api', rotaApi)
        .eq('origem_registro', 'auto')
        .gte('created_at', desde)
        .limit(1)
      if (same && same.length > 0) {
        return Response.json({ ok: true, deduped: true })
      }
    }
  }

  let officeId = limparTexto(body.office_id, 64)
  if (!officeId) {
    const { data: lawyer } = await supabase
      .from('lawyers')
      .select('office_id')
      .eq('id', user.id)
      .maybeSingle()
    officeId = lawyer?.office_id || null
  }

  const statusHttp =
    typeof body.status_http === 'number' &&
    Number.isFinite(body.status_http) &&
    body.status_http >= 0 &&
    body.status_http < 600
      ? Math.floor(body.status_http)
      : null

  const insert = {
    codigo,
    tipo,
    origem: limparTexto(body.origem, 32) || 'desconhecido',
    origem_registro: origemRegistro,
    lawyer_id: user.id,
    office_id: officeId,
    rota_tela: rotaLimpa(body.rota_tela),
    rota_api: rotaLimpa(body.rota_api),
    metodo: limparTexto(body.metodo, 12),
    status_http: statusHttp,
    mensagem_tecnica: limparTexto(body.mensagem_tecnica, 200),
    horario_cliente: limparTexto(body.horario_brasilia, 32),
    versao_app: limparTexto(body.versao_app, 32),
    navegador: limparTexto(body.navegador, 200),
    sentry_event_id: limparTexto(body.sentry_event_id, 64),
    feedback_id: limparTexto(body.feedback_id, 64),
  }

  const { data, error } = await supabase
    .from('erros_cliente')
    .insert(insert)
    .select('id, codigo, created_at')
    .maybeSingle()

  if (error) {
    // Tabela ainda não migrada: não quebrar o app
    if (/erros_cliente|schema cache|does not exist/i.test(error.message || '')) {
      return Response.json({ ok: true, skipped: true, reason: 'table_missing' })
    }
    return Response.json({ error: 'falha ao registrar' }, { status: 500 })
  }

  return Response.json({ ok: true, id: data?.id, codigo: data?.codigo })
}

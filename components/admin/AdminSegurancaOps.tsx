'use client'

import { useCallback, useEffect, useState } from 'react'
import { Shield, RefreshCw, Unlock } from 'lucide-react'

type Evento = {
  id: string
  tipo: string
  severidade: string
  ip: string | null
  rota: string | null
  created_at: string
  detalhe: Record<string, unknown>
}

type Pausa = {
  id: string
  escopo: string
  office_id: string | null
  motivo: string
  created_at: string
}

export function AdminSegurancaOps({ isLight }: { isLight: boolean }) {
  const [eventos, setEventos] = useState<Evento[]>([])
  const [pausas, setPausas] = useState<Pausa[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState('')
  const [totpCodigo, setTotpCodigo] = useState('')
  const [totpStatus, setTotpStatus] = useState<{
    configurado: boolean
    habilitado: boolean
  } | null>(null)
  const [secretSetup, setSecretSetup] = useState<string | null>(null)
  const [otpauth, setOtpauth] = useState<string | null>(null)

  const text = isLight ? '#18213A' : '#F5F0E6'
  const muted = isLight ? '#6B6457' : '#9CA3AF'
  const card = isLight ? '#fff' : '#16181D'
  const border = isLight ? '#EADFC4' : 'rgba(255,255,255,0.08)'

  const carregar = useCallback(async () => {
    setLoading(true)
    setErro('')
    try {
      const [seg, totp] = await Promise.all([
        fetch('/api/admin/seguranca').then((r) => r.json()),
        fetch('/api/admin/totp').then((r) => r.json()),
      ])
      if (seg.error && !seg.eventos) setErro(String(seg.error))
      setEventos(Array.isArray(seg.eventos) ? seg.eventos : [])
      setPausas(Array.isArray(seg.pausas) ? seg.pausas : [])
      setTotpStatus({
        configurado: Boolean(totp.configurado),
        habilitado: Boolean(totp.habilitado),
      })
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao carregar')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  async function iniciarTotp() {
    const r = await fetch('/api/admin/totp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acao: 'iniciar' }),
    })
    const j = await r.json()
    if (j.secret) {
      setSecretSetup(j.secret)
      setOtpauth(j.otpauth_url || null)
    }
  }

  async function confirmarTotp() {
    const r = await fetch('/api/admin/totp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acao: 'confirmar', codigo: totpCodigo }),
    })
    const j = await r.json()
    if (j.ok) {
      setSecretSetup(null)
      setOtpauth(null)
      setTotpCodigo('')
      void carregar()
    } else {
      setErro(j.message || j.error || 'Código inválido')
    }
  }

  async function despausar(p: Pausa) {
    const r = await fetch('/api/admin/seguranca', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(totpCodigo ? { 'x-totp-code': totpCodigo } : {}),
      },
      body: JSON.stringify({
        acao: 'despausar_ia',
        escopo: p.escopo,
        office_id: p.office_id,
        totp_codigo: totpCodigo || null,
      }),
    })
    if (r.ok) void carregar()
    else {
      const j = await r.json().catch(() => ({}))
      setErro(j.message || j.error || 'Falha ao despausar')
    }
  }

  return (
    <div className="space-y-6" style={{ color: text }}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Shield size={18} style={{ color: '#D4AF37' }} />
          <h2 className="text-lg font-semibold m-0">Segurança operacional (SEC-2)</h2>
        </div>
        <button
          type="button"
          onClick={() => void carregar()}
          className="inline-flex items-center gap-2 text-sm px-3 py-1.5 rounded-lg"
          style={{ border: `1px solid ${border}`, color: muted }}
        >
          <RefreshCw size={14} /> Atualizar
        </button>
      </div>

      {erro && (
        <p className="text-sm m-0" style={{ color: '#EF4444' }}>
          {erro}
        </p>
      )}

      <section
        className="rounded-xl p-4 space-y-3"
        style={{ background: card, border: `1px solid ${border}` }}
      >
        <h3 className="text-sm font-semibold m-0">2FA (TOTP) — obrigatório para admin</h3>
        <p className="text-xs m-0" style={{ color: muted }}>
          Status:{' '}
          {totpStatus?.habilitado
            ? 'ativado'
            : totpStatus?.configurado
              ? 'pendente de confirmação'
              : 'não configurado'}
        </p>
        {!totpStatus?.habilitado && (
          <div className="flex flex-wrap gap-2 items-end">
            <button
              type="button"
              onClick={() => void iniciarTotp()}
              className="text-sm px-3 py-1.5 rounded-lg"
              style={{ background: '#D4AF37', color: '#111' }}
            >
              Gerar secret
            </button>
            {secretSetup && (
              <div className="text-xs space-y-1" style={{ color: muted }}>
                <div>
                  Secret: <code>{secretSetup}</code>
                </div>
                {otpauth && (
                  <div className="break-all">
                    URL: <code>{otpauth}</code>
                  </div>
                )}
              </div>
            )}
            <input
              value={totpCodigo}
              onChange={(e) => setTotpCodigo(e.target.value)}
              placeholder="Código 6 dígitos"
              className="text-sm px-2 py-1.5 rounded-lg bg-transparent"
              style={{ border: `1px solid ${border}`, color: text }}
              maxLength={12}
            />
            <button
              type="button"
              onClick={() => void confirmarTotp()}
              className="text-sm px-3 py-1.5 rounded-lg"
              style={{ border: `1px solid ${border}` }}
            >
              Confirmar 2FA
            </button>
          </div>
        )}
        {totpStatus?.habilitado && (
          <input
            value={totpCodigo}
            onChange={(e) => setTotpCodigo(e.target.value)}
            placeholder="Código 2FA (ações sensíveis)"
            className="text-sm px-2 py-1.5 rounded-lg bg-transparent"
            style={{ border: `1px solid ${border}`, color: text }}
            maxLength={12}
          />
        )}
      </section>

      <section
        className="rounded-xl p-4 space-y-3"
        style={{ background: card, border: `1px solid ${border}` }}
      >
        <h3 className="text-sm font-semibold m-0">Pausas de IA ativas</h3>
        {pausas.length === 0 && (
          <p className="text-xs m-0" style={{ color: muted }}>
            Nenhuma pausa ativa.
          </p>
        )}
        {pausas.map((p) => (
          <div
            key={p.id}
            className="flex items-start justify-between gap-3 text-sm"
          >
            <div>
              <div className="font-medium">
                {p.escopo}
                {p.office_id ? ` · ${p.office_id.slice(0, 8)}…` : ''}
              </div>
              <div className="text-xs" style={{ color: muted }}>
                {p.motivo}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void despausar(p)}
              className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg"
              style={{ border: `1px solid ${border}` }}
            >
              <Unlock size={12} /> Despausar
            </button>
          </div>
        ))}
      </section>

      <section
        className="rounded-xl p-4 space-y-2"
        style={{ background: card, border: `1px solid ${border}` }}
      >
        <h3 className="text-sm font-semibold m-0">Eventos recentes</h3>
        {loading && (
          <p className="text-xs" style={{ color: muted }}>
            Carregando…
          </p>
        )}
        {!loading && eventos.length === 0 && (
          <p className="text-xs" style={{ color: muted }}>
            Sem eventos (ou migration ainda não aplicada).
          </p>
        )}
        <div className="max-h-[420px] overflow-auto space-y-2">
          {eventos.map((e) => (
            <div
              key={e.id}
              className="text-xs rounded-lg px-3 py-2"
              style={{ border: `1px solid ${border}` }}
            >
              <div className="flex justify-between gap-2">
                <span className="font-medium">
                  {e.tipo} · {e.severidade}
                </span>
                <span style={{ color: muted }}>
                  {new Date(e.created_at).toLocaleString('pt-BR')}
                </span>
              </div>
              <div style={{ color: muted }}>
                {e.ip || '—'} {e.rota ? `· ${e.rota}` : ''}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

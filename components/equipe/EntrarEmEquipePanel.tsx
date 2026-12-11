'use client'

import { useCallback, useEffect, useState } from 'react'
import { Building2, Link2, Loader2, LogIn, Mail, X } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { parseInviteInput } from '@/components/equipe/parse-invite-input'
import { OFFICE_STORAGE_KEY } from '@/lib/office-scope'

type Preview = {
  code: string
  escritorio: string
  cargo: string
  office_id?: string | null
}

type Pendente = {
  id: string
  code: string
  escritorio: string
  cargo: string
  office_id: string
}

type Props = {
  isLight: boolean
  /** Se true, renderiza só o conteúdo (sem card “você ainda não faz parte”). */
  compact?: boolean
  /** Título do bloco. */
  title?: string
  onAccepted?: (officeId: string) => void
}

export function EntrarEmEquipePanel({
  isLight,
  compact = false,
  title = 'Entrar em uma equipe',
  onAccepted,
}: Props) {
  const [aberto, setAberto] = useState(false)
  const [raw, setRaw] = useState('')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [erro, setErro] = useState('')
  const [loading, setLoading] = useState(false)
  const [aceitando, setAceitando] = useState<string | null>(null)
  const [pendentes, setPendentes] = useState<Pendente[]>([])
  const [confirmMulti, setConfirmMulti] = useState<{
    code: string
    atual: string | null
    novo: string | null
  } | null>(null)

  const titleColor = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const inputBg = isLight ? '#F8F8F8' : 'rgba(255,255,255,0.04)'
  const inputBorder = isLight ? '#E0E0E0' : 'rgba(212,175,55,0.2)'

  const carregarPendentes = useCallback(async () => {
    try {
      const res = await fetch('/api/convites/pendentes')
      const data = await res.json()
      if (data?.ok && Array.isArray(data.convites)) {
        setPendentes(data.convites)
      }
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    void carregarPendentes()
  }, [carregarPendentes])

  async function validarCampo() {
    setErro('')
    setPreview(null)
    const parsed = parseInviteInput(raw)
    if (!parsed.ok) {
      setErro(parsed.erro)
      return
    }
    setLoading(true)
    try {
      const res = await fetch(
        `/api/validar-convite?codigo=${encodeURIComponent(parsed.token)}`,
      )
      const data = await res.json()
      if (!data?.valido) {
        setErro(
          data?.motivo === 'expirado'
            ? 'Este convite expirou. Peça um novo ao escritório.'
            : 'Este convite é inválido, expirou ou já foi utilizado.',
        )
        return
      }
      setPreview({
        code: parsed.token,
        escritorio: data.escritorio || 'Escritório',
        cargo: data.cargo || 'Advogado',
        office_id: data.office_id,
      })
    } catch {
      setErro('Falha ao validar o convite.')
    } finally {
      setLoading(false)
    }
  }

  async function aceitar(code: string, confirmarMulti = false) {
    setAceitando(code)
    setErro('')
    try {
      const res = await fetch('/api/convites/aceitar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, confirmarMulti }),
      })
      const data = await res.json()
      if (data?.codigo === 'precisa_confirmar_multi') {
        setConfirmMulti({
          code,
          atual: data.escritorio_atual || null,
          novo: data.escritorio_novo || null,
        })
        return
      }
      if (!data?.ok) {
        setErro(data?.erro || 'Não foi possível aceitar.')
        return
      }
      try {
        localStorage.setItem(OFFICE_STORAGE_KEY, data.office_id)
      } catch {
        /* ignore */
      }
      onAccepted?.(data.office_id)
      window.location.href = '/ia'
    } catch {
      setErro('Falha de rede ao aceitar.')
    } finally {
      setAceitando(null)
    }
  }

  async function recusar(code: string) {
    setAceitando(code)
    setErro('')
    try {
      const res = await fetch('/api/convites/recusar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      })
      const data = await res.json()
      if (!data?.ok) {
        setErro(data?.erro || 'Não foi possível recusar.')
        return
      }
      setPendentes((list) => list.filter((p) => p.code !== code))
    } catch {
      setErro('Falha ao recusar.')
    } finally {
      setAceitando(null)
    }
  }

  const formBlock = (
    <div className="space-y-3">
      {(aberto || compact) && (
        <>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={raw}
              onChange={(e) => {
                setRaw(e.target.value)
                setPreview(null)
                if (erro) setErro('')
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  if (!loading) void validarCampo()
                }
              }}
              placeholder="Cole o link ou o código do convite"
              disabled={loading}
              className="flex-1 min-w-0 px-4 py-3 rounded-xl text-sm outline-none"
              style={{
                background: inputBg,
                border: `1px solid ${erro && !preview ? '#EF4444' : inputBorder}`,
                color: titleColor,
              }}
            />
            <button
              type="button"
              onClick={() => void validarCampo()}
              disabled={loading}
              className="px-4 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              style={{
                border: '1px solid rgba(212,175,55,0.4)',
                color: '#D4AF37',
              }}
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Link2 size={16} />}
              Verificar
            </button>
          </div>

          {preview && (
            <div
              className="p-3 rounded-xl flex flex-col sm:flex-row sm:items-center gap-3"
              style={{
                background: isLight ? 'rgba(212,175,55,0.08)' : 'rgba(212,175,55,0.1)',
                border: '1px solid rgba(212,175,55,0.25)',
              }}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 text-sm font-bold" style={{ color: titleColor }}>
                  <Building2 size={16} color="#D4AF37" />
                  {preview.escritorio}
                </div>
                <p className="text-xs mt-1" style={{ color: muted }}>
                  Cargo oferecido: {preview.cargo}
                </p>
              </div>
              <button
                type="button"
                disabled={aceitando === preview.code}
                onClick={() => void aceitar(preview.code)}
                className="btn-gold px-4 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2"
              >
                {aceitando === preview.code ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <LogIn size={16} />
                )}
                Aceitar
              </button>
            </div>
          )}
        </>
      )}

      {confirmMulti && (
        <div
          className="p-3 rounded-xl text-xs"
          style={{
            background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.04)',
            border: `1px solid ${inputBorder}`,
            color: titleColor,
          }}
        >
          Você já está em <strong>{confirmMulti.atual || 'outro escritório'}</strong>. Entrar
          também em <strong>{confirmMulti.novo || 'outro escritório'}</strong>?
          <div className="flex gap-2 mt-3">
            <button
              type="button"
              className="btn-gold flex-1 py-2 rounded-lg text-sm font-bold"
              disabled={!!aceitando}
              onClick={() => void aceitar(confirmMulti.code, true)}
            >
              Sim, entrar também
            </button>
            <button
              type="button"
              className="flex-1 py-2 rounded-lg text-sm"
              style={{ border: `1px solid ${inputBorder}`, color: muted }}
              onClick={() => setConfirmMulti(null)}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {pendentes.length > 0 && (
        <div className="space-y-2 pt-1">
          <p className="text-xs font-bold uppercase tracking-wider" style={{ color: muted }}>
            Convites recebidos por e-mail
          </p>
          {pendentes.map((p) => (
            <div
              key={p.id}
              className="p-3 rounded-xl flex flex-col sm:flex-row sm:items-center gap-2"
              style={{
                background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.03)',
                border: `1px solid ${inputBorder}`,
              }}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: titleColor }}>
                  <Mail size={14} color="#D4AF37" />
                  {p.escritorio}
                </div>
                <p className="text-xs mt-0.5" style={{ color: muted }}>
                  Cargo: {p.cargo}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={aceitando === p.code}
                  onClick={() => void aceitar(p.code)}
                  className="btn-gold px-3 py-1.5 rounded-lg text-xs font-bold"
                >
                  {aceitando === p.code ? <Loader2 size={14} className="animate-spin" /> : 'Aceitar'}
                </button>
                <button
                  type="button"
                  disabled={aceitando === p.code}
                  onClick={() => void recusar(p.code)}
                  className="px-3 py-1.5 rounded-lg text-xs"
                  style={{ border: `1px solid ${inputBorder}`, color: muted }}
                >
                  Recusar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {erro ? (
        <p className="text-xs" style={{ color: '#EF4444' }} role="alert">
          {erro}
        </p>
      ) : null}
    </div>
  )

  if (compact) {
    return (
      <div className="mb-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h3 className="font-bold text-sm" style={{ color: titleColor }}>
            {title}
          </h3>
        </div>
        {formBlock}
      </div>
    )
  }

  return (
    <div className="mb-2">
      <GlassCard gold intensity={0.4} style={{ padding: '14px 18px' }}>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-2">
            <Link2 size={16} color="#D4AF37" className="flex-shrink-0" />
            <div className="min-w-0">
              <h3 className="font-bold text-sm" style={{ color: titleColor }}>
                {title}
              </h3>
              {!aberto && pendentes.length === 0 && (
                <p className="text-xs truncate" style={{ color: muted }}>
                  Cole o link ou código do convite
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAberto((v) => !v)}
            className="btn-gold px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0"
          >
            {aberto ? (
              <>
                <X size={13} /> Fechar
              </>
            ) : (
              <>
                <LogIn size={13} /> Entrar
              </>
            )}
          </button>
        </div>
        {(aberto || pendentes.length > 0) && <div className="mt-3">{formBlock}</div>}
      </GlassCard>
    </div>
  )
}

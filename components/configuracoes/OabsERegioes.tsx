'use client'

/**
 * Gestão de OABs (lista / adicionar / remover / principal) e TRFs de atuação.
 * Usado em Configurações → Profissional.
 */

import { useCallback, useEffect, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { Loader2, Plus, Star, Trash2 } from 'lucide-react'
import { UFS_BRASIL } from '@/lib/estados-brasil'
import { TRFS, labelTrf, type TrfCodigo } from '@/lib/jurisdicao/trf'
import {
  formatarOabLabel,
  type LawyerOab,
} from '@/lib/lawyer-oabs'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type Props = {
  lawyerId: string
  trfsAtuacaoInicial?: string[] | null
  onTrfsChange?: (trfs: string[]) => void
  isLight?: boolean
  labelCls?: string
  inputCls?: string
}

export function OabsERegioes({
  lawyerId,
  trfsAtuacaoInicial,
  onTrfsChange,
  isLight,
  labelCls = 'block text-xs font-medium mb-1.5',
  inputCls = 'input-glass w-full px-4 text-sm',
}: Props) {
  const [oabs, setOabs] = useState<LawyerOab[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [novoNumero, setNovoNumero] = useState('')
  const [novaUf, setNovaUf] = useState('SP')
  const [showAdd, setShowAdd] = useState(false)
  const [trfs, setTrfs] = useState<string[]>(
    Array.isArray(trfsAtuacaoInicial) ? trfsAtuacaoInicial : [],
  )

  const carregar = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('lawyer_oabs')
      .select('*')
      .eq('lawyer_id', lawyerId)
      .order('is_principal', { ascending: false })
      .order('created_at', { ascending: true })
    if (error) {
      setMsg(error.message || 'Não foi possível carregar as OABs.')
      setOabs([])
    } else {
      setOabs((data || []) as LawyerOab[])
    }
    setLoading(false)
  }, [lawyerId])

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEffect(() => {
    setTrfs(Array.isArray(trfsAtuacaoInicial) ? trfsAtuacaoInicial : [])
  }, [trfsAtuacaoInicial])

  async function sincronizarPrincipalNoLawyer(oab: LawyerOab) {
    await supabase
      .from('lawyers')
      .update({
        oab_number: oab.numero,
        oab_uf: String(oab.uf || '').toUpperCase(),
      })
      .eq('id', lawyerId)
  }

  async function adicionarOab() {
    const numero = novoNumero.trim()
    const uf = novaUf.trim().toUpperCase()
    if (!numero || !uf) {
      setMsg('Informe número e UF da OAB.')
      return
    }
    setBusy(true)
    setMsg('')
    const primeira = oabs.length === 0
    const { error } = await supabase.from('lawyer_oabs').insert({
      lawyer_id: lawyerId,
      numero,
      uf,
      tipo: primeira ? 'principal' : 'suplementar',
      is_principal: primeira,
    })
    if (error) {
      setMsg(error.message || 'Não foi possível adicionar a OAB.')
      setBusy(false)
      return
    }
    if (primeira) {
      await sincronizarPrincipalNoLawyer({
        id: '',
        lawyer_id: lawyerId,
        numero,
        uf,
        tipo: 'principal',
        is_principal: true,
      })
    }
    setNovoNumero('')
    setShowAdd(false)
    setBusy(false)
    await carregar()
  }

  async function definirPrincipal(oab: LawyerOab) {
    if (oab.is_principal) return
    setBusy(true)
    setMsg('')
    // Remove principal das demais, depois marca esta
    await supabase
      .from('lawyer_oabs')
      .update({ is_principal: false, tipo: 'suplementar' })
      .eq('lawyer_id', lawyerId)
      .eq('is_principal', true)
    const { error } = await supabase
      .from('lawyer_oabs')
      .update({ is_principal: true, tipo: 'principal' })
      .eq('id', oab.id)
    if (error) {
      setMsg(error.message || 'Não foi possível definir a OAB principal.')
      setBusy(false)
      await carregar()
      return
    }
    await sincronizarPrincipalNoLawyer(oab)
    setBusy(false)
    await carregar()
  }

  async function removerOab(oab: LawyerOab) {
    if (oab.is_principal && oabs.length > 1) {
      setMsg('Defina outra OAB como principal antes de remover esta.')
      return
    }
    if (!confirm(`Remover ${formatarOabLabel(oab)}?`)) return
    setBusy(true)
    setMsg('')
    const { error } = await supabase.from('lawyer_oabs').delete().eq('id', oab.id)
    if (error) {
      setMsg(error.message || 'Não foi possível remover a OAB.')
      setBusy(false)
      return
    }
    setBusy(false)
    await carregar()
  }

  function toggleTrf(codigo: TrfCodigo) {
    setTrfs((prev) => {
      const next = prev.includes(codigo)
        ? prev.filter((c) => c !== codigo)
        : [...prev, codigo]
      onTrfsChange?.(next)
      return next
    })
  }

  const muted = isLight ? '#5E5E5E' : '#666'
  const text = isLight ? '#1E1E1E' : '#fff'

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center justify-between gap-3 mb-2">
          <label className={labelCls} style={{ color: '#bbb', marginBottom: 0 }}>
            Minhas OABs
          </label>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg"
            style={{
              border: '1px solid rgba(212,175,55,0.35)',
              color: '#D4AF37',
              background: 'rgba(212,175,55,0.08)',
            }}
          >
            <Plus size={14} /> Adicionar OAB
          </button>
        </div>
        <p className="text-xs mb-3" style={{ color: muted }}>
          A OAB principal é usada por padrão. Em petições, se houver OAB na UF do cliente, ela é escolhida automaticamente.
        </p>

        {loading ? (
          <div className="flex items-center gap-2 text-sm" style={{ color: muted }}>
            <Loader2 size={14} className="animate-spin" /> Carregando…
          </div>
        ) : oabs.length === 0 ? (
          <p className="text-sm" style={{ color: muted }}>
            Nenhuma OAB cadastrada. Adicione pelo menos a inscrição principal.
          </p>
        ) : (
          <ul className="space-y-2">
            {oabs.map((o) => (
              <li
                key={o.id}
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl"
                style={{
                  background: 'rgba(255,255,255,0.02)',
                  border: o.is_principal
                    ? '1px solid rgba(212,175,55,0.35)'
                    : '1px solid rgba(255,255,255,0.06)',
                }}
              >
                <div>
                  <div className="text-sm font-medium" style={{ color: text }}>
                    {formatarOabLabel(o)}
                  </div>
                  <div className="text-[11px]" style={{ color: muted }}>
                    {o.is_principal ? 'Principal' : 'Suplementar'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!o.is_principal && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void definirPrincipal(o)}
                      className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg"
                      style={{ color: '#D4AF37', border: '1px solid rgba(212,175,55,0.25)' }}
                      title="Definir como principal"
                    >
                      <Star size={12} /> Definir como principal
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void removerOab(o)}
                    className="p-1.5 rounded-lg"
                    style={{ color: '#888' }}
                    title="Remover"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {showAdd && (
          <div
            className="mt-3 p-3 rounded-xl space-y-3"
            style={{ border: '1px solid rgba(212,175,55,0.2)', background: 'rgba(212,175,55,0.04)' }}
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls} style={{ color: '#bbb' }}>Número</label>
                <input
                  value={novoNumero}
                  onChange={(e) => setNovoNumero(e.target.value)}
                  className={inputCls}
                  style={{ height: 44 }}
                  placeholder="12345"
                />
              </div>
              <div>
                <label className={labelCls} style={{ color: '#bbb' }}>UF</label>
                <select
                  value={novaUf}
                  onChange={(e) => setNovaUf(e.target.value)}
                  className={inputCls}
                  style={{ height: 44 }}
                >
                  {UFS_BRASIL.map((uf) => (
                    <option key={uf} value={uf} style={{ background: '#111' }}>
                      {uf}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void adicionarOab()}
              className="btn-gold text-sm px-4 py-2 rounded-xl"
            >
              {busy ? 'Salvando…' : 'Salvar OAB'}
            </button>
          </div>
        )}
        {msg && (
          <p className="text-xs mt-2" style={{ color: '#D4AF37' }}>{msg}</p>
        )}
      </div>

      <div>
        <label className={labelCls} style={{ color: '#bbb' }}>
          Regiões de atuação (TRFs)
        </label>
        <p className="text-xs mb-2" style={{ color: muted }}>
          Opcional. Não bloqueia petições — só indica onde você costuma atuar.
        </p>
        <div className="flex flex-wrap gap-2">
          {TRFS.map((t) => {
            const ativo = trfs.includes(t.codigo)
            return (
              <button
                key={t.codigo}
                type="button"
                onClick={() => toggleTrf(t.codigo)}
                className="text-xs px-3 py-1.5 rounded-lg transition-all"
                style={{
                  background: ativo ? 'rgba(212,175,55,0.15)' : 'rgba(255,255,255,0.02)',
                  border: ativo
                    ? '1px solid rgba(212,175,55,0.4)'
                    : '1px solid rgba(255,255,255,0.08)',
                  color: ativo ? '#D4AF37' : muted,
                }}
              >
                {labelTrf(t.codigo)}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

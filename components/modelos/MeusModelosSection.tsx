'use client'

import { useCallback, useEffect, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import {
  FileUp,
  Loader2,
  Lock,
  Trash2,
  Users,
  Wand2,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { ModeloPessoalWizard } from '@/components/modelos/ModeloPessoalWizard'
import { GerarDocumentoModeloPessoal } from '@/components/modelos/GerarDocumentoModeloPessoal'
import {
  rotuloAutorModelo,
  type ModeloPessoal,
} from '@/lib/modelos-pessoais/client'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type Props = {
  isLight?: boolean
  lawyerId?: string
  autorNome?: string | null
}

export function MeusModelosSection({ isLight = false, lawyerId = '', autorNome = null }: Props) {
  const [modelos, setModelos] = useState<ModeloPessoal[]>([])
  const [loading, setLoading] = useState(true)
  const [wizardOpen, setWizardOpen] = useState(false)
  const [gerarModelo, setGerarModelo] = useState<ModeloPessoal | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [toast, setToast] = useState('')

  const corTexto = isLight ? '#1E1E1E' : '#fff'
  const corSec = isLight ? '#5E5E5E' : '#9ca3af'

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) {
        setModelos([])
        return
      }
      const res = await fetch('/api/modelos-pessoais', {
        headers: { Authorization: `Bearer ${token}` },
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Falha ao listar')
      setModelos(json.modelos || [])
    } catch {
      setModelos([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2800)
    return () => clearTimeout(t)
  }, [toast])

  async function excluir(m: ModeloPessoal) {
    if (m.autor_id && lawyerId && m.autor_id !== lawyerId && m.lawyer_id !== lawyerId) {
      setToast('Só o autor pode excluir.')
      return
    }
    if (!confirm(`Excluir “${m.nome}”?`)) return
    setBusyId(m.id)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      const res = await fetch(`/api/modelos-pessoais/${m.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Erro')
      setModelos((prev) => prev.filter((x) => x.id !== m.id))
      setToast('Modelo excluído.')
    } catch (e: unknown) {
      setToast(e instanceof Error ? e.message : 'Erro ao excluir')
    } finally {
      setBusyId(null)
    }
  }

  async function alternarVisibilidade(m: ModeloPessoal) {
    const next = m.visibilidade === 'escritorio' ? 'privado' : 'escritorio'
    setBusyId(m.id)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      const res = await fetch(`/api/modelos-pessoais/${m.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ visibilidade: next }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Erro')
      setModelos((prev) => prev.map((x) => (x.id === m.id ? { ...x, ...json.modelo } : x)))
      setToast(next === 'escritorio' ? 'Liberado para o escritório.' : 'Modelo privado novamente.')
    } catch (e: unknown) {
      setToast(e instanceof Error ? e.message : 'Erro')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section id="meus-modelos" className="mb-10 scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2" style={{ color: corTexto }}>
            <Wand2 size={20} color="#D4AF37" /> Meus modelos
          </h2>
          <p className="text-xs mt-1" style={{ color: corSec }}>
            Envie seu próprio modelo de petição — o Marple clona a formatação e troca só as variáveis.
          </p>
        </div>
        <button
          type="button"
          className="btn-gold inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold"
          onClick={() => setWizardOpen(true)}
        >
          <FileUp size={14} /> Enviar meu modelo
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="animate-spin" size={22} color="#D4AF37" />
        </div>
      ) : modelos.length === 0 ? (
        <GlassCard intensity={0.25} style={{ padding: 28 }}>
          <p className="text-sm" style={{ color: corSec }}>
            Nenhum modelo pessoal ainda. Envie um .docx (preferencial) ou PDF para clonar exatamente o seu padrão.
          </p>
        </GlassCard>
      ) : (
        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
          {modelos.map((m) => {
            const ehAutor = !lawyerId || m.autor_id === lawyerId || m.lawyer_id === lawyerId
            const busy = busyId === m.id
            return (
              <GlassCard key={m.id} intensity={0.35} style={{ padding: 18 }}>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="min-w-0">
                    <h3 className="font-bold truncate" style={{ color: corTexto }}>{m.nome}</h3>
                    <p className="text-[11px] mt-0.5" style={{ color: '#D4AF37' }}>
                      {rotuloAutorModelo(m.autor_nome)}
                    </p>
                  </div>
                  <span
                    className="text-[10px] px-2 py-0.5 rounded-full flex-shrink-0 inline-flex items-center gap-1"
                    style={{
                      background: m.visibilidade === 'escritorio' ? 'rgba(34,197,94,0.12)' : 'rgba(255,255,255,0.06)',
                      color: m.visibilidade === 'escritorio' ? '#22C55E' : corSec,
                    }}
                  >
                    {m.visibilidade === 'escritorio' ? <Users size={10} /> : <Lock size={10} />}
                    {m.visibilidade === 'escritorio' ? 'Escritório' : 'Privado'}
                  </span>
                </div>
                <p className="text-[10px] mb-3" style={{ color: '#777' }}>
                  v{m.versao} · {m.status}
                  {m.aviso_pdf ? ' · PDF (fidelidade limitada)' : ''}
                  {' · '}
                  {(m.variaveis || []).length} variáveis
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {m.status === 'aprovado' && (
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-lg text-xs font-bold"
                      style={{ background: 'rgba(212,175,55,0.16)', color: '#D4AF37' }}
                      onClick={() => setGerarModelo(m)}
                    >
                      Usar modelo
                    </button>
                  )}
                  {ehAutor && (
                    <button
                      type="button"
                      disabled={busy}
                      className="px-3 py-1.5 rounded-lg text-xs"
                      style={{ border: '1px solid rgba(255,255,255,0.1)', color: corSec }}
                      onClick={() => void alternarVisibilidade(m)}
                    >
                      {m.visibilidade === 'escritorio' ? 'Tornar privado' : 'Liberar escritório'}
                    </button>
                  )}
                  {ehAutor && (
                    <button
                      type="button"
                      disabled={busy}
                      className="p-1.5 rounded-lg"
                      style={{ color: '#EF4444' }}
                      onClick={() => void excluir(m)}
                      title="Excluir"
                    >
                      {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                    </button>
                  )}
                </div>
              </GlassCard>
            )
          })}
        </div>
      )}

      <ModeloPessoalWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        isLight={isLight}
        autorNome={autorNome}
        onSalvo={() => {
          setToast('Modelo aprovado e salvo.')
          void carregar()
        }}
      />

      {gerarModelo && (
        <GerarDocumentoModeloPessoal
          open={Boolean(gerarModelo)}
          onClose={() => setGerarModelo(null)}
          modelo={gerarModelo}
          isLight={isLight}
        />
      )}

      {toast && (
        <div
          className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl text-xs font-medium"
          style={{
            background: 'rgba(40,30,10,0.96)',
            border: '1px solid rgba(212,175,55,0.45)',
            color: '#F0D060',
          }}
        >
          {toast}
        </div>
      )}
    </section>
  )
}

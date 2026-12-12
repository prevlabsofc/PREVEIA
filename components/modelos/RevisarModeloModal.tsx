'use client'

/**
 * Modal "Revisar modelo" a partir de Meus modelos + histórico de versões/auditoria.
 */

import { useEffect, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { AnimatePresence, motion } from 'framer-motion'
import { History, Loader2, RotateCcw, X } from 'lucide-react'
import { useEscapeKey } from '@/lib/use-escape-key'
import { RevisaoModeloCard } from '@/components/modelos/RevisaoModeloCard'
import type {
  ItemRevisaoModelo,
  ModeloPessoal,
  ModeloPessoalVersao,
  RevisaoModeloResumo,
} from '@/lib/modelos-pessoais/client'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type Props = {
  open: boolean
  modelo: ModeloPessoal
  onClose: () => void
  onAtualizado?: (modelo: ModeloPessoal) => void
  isLight?: boolean
}

export function RevisarModeloModal({
  open,
  modelo,
  onClose,
  onAtualizado,
  isLight = false,
}: Props) {
  useEscapeKey(open, onClose)

  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')
  const [toast, setToast] = useState('')
  const [revisaoId, setRevisaoId] = useState<string | null>(null)
  const [itens, setItens] = useState<ItemRevisaoModelo[]>([])
  const [semProblemas, setSemProblemas] = useState(false)
  const [msgVazia, setMsgVazia] = useState<string | null>(null)
  const [versoes, setVersoes] = useState<ModeloPessoalVersao[]>([])
  const [historicoRevisoes, setHistoricoRevisoes] = useState<RevisaoModeloResumo[]>([])
  const [aba, setAba] = useState<'revisar' | 'versoes' | 'auditoria'>('revisar')

  const corTexto = isLight ? '#1E1E1E' : '#fff'
  const corSec = isLight ? '#5E5E5E' : '#9ca3af'
  const borda = isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.08)'

  async function tokenAuth() {
    const { data: { session } } = await supabase.auth.getSession()
    const token = session?.access_token
    if (!token) throw new Error('Sessão expirada')
    return token
  }

  async function carregarExtras() {
    try {
      const token = await tokenAuth()
      const [vRes, rRes] = await Promise.all([
        fetch(`/api/modelos-pessoais/${modelo.id}?versoes=1`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`/api/modelos-pessoais/${modelo.id}?revisoes=1`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ])
      const vJson = await vRes.json()
      const rJson = await rRes.json()
      if (vRes.ok) setVersoes(vJson.versoes || [])
      if (rRes.ok) setHistoricoRevisoes(rJson.revisoes || [])
    } catch {
      /* best-effort */
    }
  }

  async function rodarRevisao() {
    setLoading(true)
    setErro('')
    setSemProblemas(false)
    setMsgVazia(null)
    setItens([])
    try {
      const token = await tokenAuth()
      const res = await fetch('/api/modelos-pessoais/revisar', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          modeloId: modelo.id,
          nome: modelo.nome,
          origem: 'meus_modelos',
          persistir: true,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || json.message || 'Falha na revisão')
      setRevisaoId(json.revisaoId || null)
      setItens(json.itens || [])
      setSemProblemas(Boolean(json.semProblemas))
      setMsgVazia(json.mensagemVazia || null)
      await carregarExtras()
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : 'Erro ao revisar')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!open) return
    setAba('revisar')
    setErro('')
    setToast('')
    void carregarExtras()
    void rodarRevisao()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, modelo.id])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2800)
    return () => clearTimeout(t)
  }, [toast])

  async function aplicar(ids: string[]) {
    const alvo = itens.filter((i) => ids.includes(i.id) && i.status === 'pendente')
    if (!alvo.length) return
    setBusy(true)
    setErro('')
    try {
      const token = await tokenAuth()
      const res = await fetch('/api/modelos-pessoais/aplicar-correcoes', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          modeloId: modelo.id,
          revisaoId,
          persistirVersao: true,
          texto: modelo.preview_clone || modelo.conteudo,
          correcoes: alvo.map((i) => ({
            id: i.id,
            trecho: i.trecho,
            sugestao: i.sugestao,
            status: 'corrigido',
          })),
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Falha ao aplicar')
      setItens((prev) =>
        prev.map((i) =>
          ids.includes(i.id)
            ? {
                ...i,
                status: 'corrigido',
                aprovado_em: json.aprovadoEm || new Date().toISOString(),
                versao_aplicada: json.versao,
              }
            : i,
        ),
      )
      if (json.modelo) onAtualizado?.(json.modelo)
      setToast(`Correções aplicadas · agora v${json.versao}`)
      await carregarExtras()
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : 'Erro')
    } finally {
      setBusy(false)
    }
  }

  async function ignorar(ids: string[]) {
    setItens((prev) =>
      prev.map((i) =>
        ids.includes(i.id)
          ? { ...i, status: 'ignorado', aprovado_em: new Date().toISOString() }
          : i,
      ),
    )
    if (!revisaoId) return
    try {
      const token = await tokenAuth()
      await fetch('/api/modelos-pessoais/aplicar-correcoes', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          modeloId: modelo.id,
          revisaoId,
          persistirVersao: false,
          correcoes: [],
          ignorados: ids,
        }),
      })
      await carregarExtras()
    } catch {
      /* ok */
    }
  }

  async function restaurar(v: ModeloPessoalVersao) {
    if (!confirm(`Voltar para o conteúdo da versão ${v.versao}? Será criada uma nova versão.`)) return
    setBusy(true)
    setErro('')
    try {
      const token = await tokenAuth()
      const res = await fetch(`/api/modelos-pessoais/${modelo.id}/restaurar-versao`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ versaoId: v.id, versao: v.versao }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Falha no rollback')
      if (json.modelo) onAtualizado?.(json.modelo)
      setToast(json.mensagem || 'Versão restaurada.')
      await carregarExtras()
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : 'Erro')
    } finally {
      setBusy(false)
    }
  }

  if (!open) return null

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-[85] flex items-center justify-center p-4"
        style={{ background: 'rgba(0,0,0,0.55)' }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-3xl max-h-[92vh] overflow-hidden rounded-2xl flex flex-col"
          style={{
            background: isLight ? '#fff' : '#141820',
            border: borda,
            boxShadow: '0 24px 80px rgba(0,0,0,0.45)',
          }}
        >
          <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)' }}>
            <div>
              <h2 className="font-bold text-lg" style={{ color: corTexto }}>
                Revisar modelo
              </h2>
              <p className="text-xs mt-0.5" style={{ color: corSec }}>
                {modelo.nome} · v{modelo.versao}
              </p>
            </div>
            <button type="button" onClick={onClose} className="p-2 rounded-lg" style={{ color: corSec }}>
              <X size={18} />
            </button>
          </div>

          <div className="px-5 pt-3 flex gap-2 border-b" style={{ borderColor: isLight ? '#EDEDED' : 'rgba(255,255,255,0.06)' }}>
            {([
              ['revisar', 'Revisão'],
              ['versoes', 'Versões'],
              ['auditoria', 'Aprovações'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className="px-3 py-2 text-xs font-bold border-b-2 -mb-px"
                style={{
                  color: aba === id ? '#D4AF37' : corSec,
                  borderColor: aba === id ? '#D4AF37' : 'transparent',
                }}
                onClick={() => setAba(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {erro && (
              <div className="text-sm px-3 py-2 rounded-xl" style={{ background: 'rgba(239,68,68,0.12)', color: '#f87171' }}>
                {erro}
              </div>
            )}

            {aba === 'revisar' && (
              <>
                <RevisaoModeloCard
                  itens={itens}
                  semProblemas={semProblemas}
                  mensagemVazia={msgVazia}
                  loading={loading}
                  busy={busy}
                  isLight={isLight}
                  onCorrigirItem={(item) => void aplicar([item.id])}
                  onIgnorarItem={(item) => void ignorar([item.id])}
                  onCorrigirTodos={() =>
                    void aplicar(itens.filter((i) => i.status === 'pendente').map((i) => i.id))
                  }
                  onCorrigirSoErros={() =>
                    void aplicar(
                      itens
                        .filter((i) => i.status === 'pendente' && i.gravidade === 'erro')
                        .map((i) => i.id),
                    )
                  }
                  onManterComoEsta={() =>
                    void ignorar(itens.filter((i) => i.status === 'pendente').map((i) => i.id))
                  }
                />
                <button
                  type="button"
                  className="text-xs font-medium"
                  style={{ color: '#D4AF37' }}
                  disabled={loading || busy}
                  onClick={() => void rodarRevisao()}
                >
                  {loading ? 'Revisando…' : 'Rodar revisão de novo'}
                </button>
              </>
            )}

            {aba === 'versoes' && (
              <div className="space-y-2">
                <p className="text-xs flex items-center gap-1.5" style={{ color: corSec }}>
                  <History size={12} /> Histórico — “voltar” cria uma nova versão com o conteúdo antigo.
                </p>
                {!versoes.length && (
                  <p className="text-sm" style={{ color: corSec }}>Nenhuma versão registrada ainda.</p>
                )}
                {versoes.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl"
                    style={{ border: borda }}
                  >
                    <div>
                      <p className="text-sm font-bold" style={{ color: corTexto }}>
                        Versão {v.versao}
                        {v.versao === modelo.versao ? ' (atual)' : ''}
                      </p>
                      <p className="text-[11px]" style={{ color: corSec }}>
                        {v.nota || '—'} · {new Date(v.created_at).toLocaleString('pt-BR')}
                      </p>
                    </div>
                    {v.versao !== modelo.versao && (
                      <button
                        type="button"
                        disabled={busy}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold"
                        style={{ background: 'rgba(212,175,55,0.16)', color: '#D4AF37' }}
                        onClick={() => void restaurar(v)}
                      >
                        {busy ? <Loader2 size={12} className="animate-spin" /> : <RotateCcw size={12} />}
                        Voltar para esta
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {aba === 'auditoria' && (
              <div className="space-y-3">
                <p className="text-xs" style={{ color: corSec }}>
                  Quem aprovou cada correção e quando.
                </p>
                {!historicoRevisoes.length && (
                  <p className="text-sm" style={{ color: corSec }}>Nenhuma revisão registrada.</p>
                )}
                {historicoRevisoes.map((r) => (
                  <div key={r.id} className="rounded-xl p-3 space-y-2" style={{ border: borda }}>
                    <p className="text-xs font-bold" style={{ color: corTexto }}>
                      {new Date(r.created_at).toLocaleString('pt-BR')} · {r.itens_encontrados} item(ns) · {r.status}
                    </p>
                    {(r.itens || [])
                      .filter((i) => i.status === 'corrigido' || i.status === 'ignorado')
                      .map((i) => (
                        <div key={i.id} className="text-[11px] pl-2" style={{ color: corSec, borderLeft: '2px solid rgba(212,175,55,0.4)' }}>
                          <span style={{ color: corTexto }}>{i.status === 'corrigido' ? 'Corrigido' : 'Ignorado'}</span>
                          {': '}
                          {i.problema}
                          {i.aprovado_em
                            ? ` · ${new Date(i.aprovado_em).toLocaleString('pt-BR')}`
                            : ''}
                          {i.versao_aplicada ? ` · v${i.versao_aplicada}` : ''}
                        </div>
                      ))}
                  </div>
                ))}
              </div>
            )}
          </div>

          {toast && (
            <div
              className="absolute bottom-4 right-4 px-3 py-2 rounded-xl text-xs"
              style={{
                background: 'rgba(40,30,10,0.96)',
                border: '1px solid rgba(212,175,55,0.45)',
                color: '#F0D060',
              }}
            >
              {toast}
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}

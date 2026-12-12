'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Search,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import {
  rotuloCategoriaModelo,
  type ModeloPronto,
} from '@/lib/conteudo'
import { showToast } from '@/lib/ui/toast'

type Props = { isLight?: boolean }

export function ModelosProntosLista({ isLight = false }: Props) {
  const router = useRouter()
  const [modelos, setModelos] = useState<ModeloPronto[]>([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [categoria, setCategoria] = useState('')
  const [beneficio, setBeneficio] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (q.trim()) params.set('q', q.trim())
      if (categoria) params.set('categoria', categoria)
      if (beneficio) params.set('beneficio', beneficio)
      const res = await fetch(`/api/modelos-prontos?${params}`)
      const data = (await res.json()) as { modelos?: ModeloPronto[]; error?: string }
      setModelos(data.modelos || [])
      if (data.error && !data.modelos?.length) {
        showToast(data.error, 'erro')
      }
    } catch {
      setModelos([])
      showToast('Falha ao carregar modelos', 'erro')
    } finally {
      setLoading(false)
    }
  }, [q, categoria, beneficio])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const categorias = useMemo(
    () => [...new Set(modelos.map((m) => m.categoria).filter(Boolean))].sort(),
    [modelos],
  )
  const beneficios = useMemo(
    () => [...new Set(modelos.map((m) => m.beneficio).filter(Boolean))].sort(),
    [modelos],
  )

  async function baixar(id: string) {
    setBusyId(id)
    try {
      const res = await fetch(`/api/modelos-prontos/download?id=${encodeURIComponent(id)}`)
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        showToast(err.error || 'Falha no download', 'erro')
        return
      }
      const blob = await res.blob()
      const cd = res.headers.get('Content-Disposition') || ''
      const m = cd.match(/filename="?([^";]+)"?/i)
      const nome = m?.[1] ? decodeURIComponent(m[1]) : 'modelo.docx'
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = nome
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      showToast('Falha no download', 'erro')
    } finally {
      setBusyId(null)
    }
  }

  async function abrirEditor(id: string) {
    setBusyId(id)
    try {
      const res = await fetch('/api/modelos-prontos/abrir-editor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const data = (await res.json()) as {
        editorUrl?: string
        error?: string
      }
      if (!res.ok || !data.editorUrl) {
        showToast(data.error || 'Não foi possível abrir no editor', 'erro')
        return
      }
      router.push(data.editorUrl)
    } catch {
      showToast('Falha ao abrir no editor', 'erro')
    } finally {
      setBusyId(null)
    }
  }

  const muted = isLight ? '#5E5E5E' : '#888'
  const text = isLight ? '#1E1E1E' : '#fff'

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4"
            style={{ color: muted }}
          />
          <input
            className="input-glass w-full pl-9 pr-3 text-sm h-10"
            placeholder="Buscar modelos…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <select
          className="input-glass text-sm h-10 px-3"
          value={categoria}
          onChange={(e) => setCategoria(e.target.value)}
          aria-label="Filtrar por categoria"
        >
          <option value="">Todas categorias</option>
          {categorias.map((c) => (
            <option key={c} value={c}>
              {rotuloCategoriaModelo(c)}
            </option>
          ))}
        </select>
        <select
          className="input-glass text-sm h-10 px-3"
          value={beneficio}
          onChange={(e) => setBeneficio(e.target.value)}
          aria-label="Filtrar por benefício"
        >
          <option value="">Todos benefícios</option>
          {beneficios.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin" style={{ color: '#D4AF37' }} />
        </div>
      ) : modelos.length === 0 ? (
        <GlassCard intensity={0.4} style={{ padding: 28 }}>
          <p className="text-sm" style={{ color: muted }}>
            Nenhum modelo pronto disponível para o seu plano/conta. Novos documentos
            em branco (contratos, petições e outros) aparecem aqui quando liberados.
          </p>
        </GlassCard>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {modelos.map((m) => (
            <GlassCard key={m.id} intensity={0.45} style={{ padding: 18 }}>
              <div className="flex items-start gap-3">
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ background: 'rgba(212,175,55,0.12)' }}
                >
                  <FileText className="w-5 h-5" style={{ color: '#D4AF37' }} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-sm truncate" style={{ color: text }}>
                    {m.titulo}
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: muted }}>
                    {rotuloCategoriaModelo(m.categoria)}
                    {m.beneficio ? ` · ${m.beneficio}` : ''}
                  </p>
                </div>
              </div>
              {m.descricao ? (
                <p
                  className="text-xs mt-3 line-clamp-3"
                  style={{ color: muted }}
                >
                  {m.descricao}
                </p>
              ) : null}
              {m.revisado_em ? (
                <p className="text-[11px] mt-2" style={{ color: muted }}>
                  Revisado em{' '}
                  {new Date(m.revisado_em).toLocaleDateString('pt-BR')}
                </p>
              ) : null}
              <div className="flex gap-2 mt-4">
                <button
                  type="button"
                  className="btn-glass flex-1 h-9 text-xs inline-flex items-center justify-center gap-1.5"
                  disabled={busyId === m.id || !m.arquivo_path}
                  onClick={() => void baixar(m.id)}
                >
                  {busyId === m.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  Baixar .docx
                </button>
                <button
                  type="button"
                  className="btn-glass flex-1 h-9 text-xs inline-flex items-center justify-center gap-1.5"
                  disabled={busyId === m.id || !m.arquivo_path}
                  onClick={() => void abrirEditor(m.id)}
                  style={{ borderColor: 'rgba(212,175,55,0.35)' }}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Abrir no editor
                </button>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  )
}

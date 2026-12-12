'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Circle,
  Loader2,
  PlayCircle,
  FileText,
  Image as ImageIcon,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import type { CursoAula, CursoMaterial, ModuloComAulas } from '@/lib/conteudo'
import { progressoPct } from '@/lib/conteudo'
import { showToast } from '@/lib/ui/toast'

type Props = { isLight?: boolean }

type AulaDetalhe = {
  aula: CursoAula
  materiais: (CursoMaterial & { signedUrl?: string | null })[]
  videoSignedUrl?: string | null
}

export function CursoPainel({ isLight = false }: Props) {
  const [modulos, setModulos] = useState<ModuloComAulas[]>([])
  const [concluidas, setConcluidas] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [aulaId, setAulaId] = useState<string | null>(null)
  const [detalhe, setDetalhe] = useState<AulaDetalhe | null>(null)
  const [loadingAula, setLoadingAula] = useState(false)
  const [busy, setBusy] = useState(false)

  const muted = isLight ? '#5E5E5E' : '#888'
  const text = isLight ? '#1E1E1E' : '#fff'

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/modelos-prontos/curso')
      const data = (await res.json()) as {
        modulos?: ModuloComAulas[]
        concluidas?: string[]
        error?: string
      }
      setModulos(data.modulos || [])
      setConcluidas(new Set(data.concluidas || []))
      if (data.error && !data.modulos?.length) {
        showToast(data.error, 'erro')
      }
    } catch {
      setModulos([])
      showToast('Falha ao carregar curso', 'erro')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const todasAulas = useMemo(
    () => modulos.flatMap((m) => m.aulas),
    [modulos],
  )
  const pctGeral = progressoPct(todasAulas, concluidas)

  async function abrirAula(id: string) {
    setAulaId(id)
    setLoadingAula(true)
    setDetalhe(null)
    try {
      const res = await fetch(
        `/api/modelos-prontos/curso?aula_id=${encodeURIComponent(id)}`,
      )
      const data = (await res.json()) as AulaDetalhe & { error?: string }
      if (!res.ok || !data.aula) {
        showToast(data.error || 'Aula indisponível', 'erro')
        return
      }
      setDetalhe(data)
    } catch {
      showToast('Falha ao abrir aula', 'erro')
    } finally {
      setLoadingAula(false)
    }
  }

  async function toggleConcluida(id: string, next: boolean) {
    setBusy(true)
    try {
      const res = await fetch('/api/modelos-prontos/curso', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'marcar_concluida',
          aula_id: id,
          concluida: next,
        }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        showToast(data.error || 'Não foi possível atualizar', 'erro')
        return
      }
      setConcluidas((prev) => {
        const n = new Set(prev)
        if (next) n.add(id)
        else n.delete(id)
        return n
      })
    } catch {
      showToast('Falha ao marcar progresso', 'erro')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin" style={{ color: '#D4AF37' }} />
      </div>
    )
  }

  if (modulos.length === 0) {
    return (
      <GlassCard intensity={0.4} style={{ padding: 28 }}>
        <p className="text-sm" style={{ color: muted }}>
          Nenhum módulo do curso disponível para a sua conta no momento.
        </p>
      </GlassCard>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(260px,340px)_1fr]">
      <div className="space-y-3">
        <GlassCard intensity={0.4} style={{ padding: 16 }}>
          <p className="text-xs font-medium" style={{ color: muted }}>
            Progresso geral
          </p>
          <p className="text-2xl font-semibold mt-1" style={{ color: text }}>
            {pctGeral}%
          </p>
          <div
            className="h-1.5 rounded-full mt-3 overflow-hidden"
            style={{ background: isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)' }}
          >
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${pctGeral}%`,
                background: 'linear-gradient(90deg,#D4AF37,#B8962E)',
              }}
            />
          </div>
        </GlassCard>

        {modulos.map((mod) => {
          const pct = progressoPct(mod.aulas, concluidas)
          return (
            <GlassCard key={mod.id} intensity={0.4} style={{ padding: 14 }}>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold" style={{ color: text }}>
                  {mod.titulo}
                </h3>
                <span className="text-[11px]" style={{ color: muted }}>
                  {pct}%
                </span>
              </div>
              {mod.descricao ? (
                <p className="text-xs mt-1 line-clamp-2" style={{ color: muted }}>
                  {mod.descricao}
                </p>
              ) : null}
              <ul className="mt-3 space-y-1">
                {mod.aulas.map((a) => {
                  const done = concluidas.has(a.id)
                  const active = aulaId === a.id
                  return (
                    <li key={a.id}>
                      <button
                        type="button"
                        onClick={() => void abrirAula(a.id)}
                        className="w-full text-left flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-colors"
                        style={{
                          color: active ? '#D4AF37' : text,
                          background: active
                            ? 'rgba(212,175,55,0.1)'
                            : 'transparent',
                        }}
                      >
                        {done ? (
                          <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0 text-emerald-500" />
                        ) : (
                          <Circle
                            className="w-3.5 h-3.5 flex-shrink-0"
                            style={{ color: muted }}
                          />
                        )}
                        <span className="truncate">{a.titulo}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </GlassCard>
          )
        })}
      </div>

      <div>
        {!aulaId ? (
          <GlassCard intensity={0.4} style={{ padding: 28 }}>
            <p className="text-sm" style={{ color: muted }}>
              Selecione uma aula à esquerda para assistir e baixar materiais.
            </p>
          </GlassCard>
        ) : loadingAula ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-6 h-6 animate-spin" style={{ color: '#D4AF37' }} />
          </div>
        ) : detalhe ? (
          <GlassCard intensity={0.45} style={{ padding: 22 }}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold" style={{ color: text }}>
                  {detalhe.aula.titulo}
                </h2>
                {detalhe.aula.descricao ? (
                  <p className="text-sm mt-2 whitespace-pre-wrap" style={{ color: muted }}>
                    {detalhe.aula.descricao}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                disabled={busy}
                className="btn-glass h-9 px-3 text-xs inline-flex items-center gap-1.5"
                onClick={() =>
                  void toggleConcluida(
                    detalhe.aula.id,
                    !concluidas.has(detalhe.aula.id),
                  )
                }
              >
                {concluidas.has(detalhe.aula.id) ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    Concluída
                  </>
                ) : (
                  <>
                    <Circle className="w-3.5 h-3.5" />
                    Marcar concluída
                  </>
                )}
              </button>
            </div>

            {(detalhe.videoSignedUrl || detalhe.aula.video_url) && (
              <div className="mt-5">
                <div className="flex items-center gap-2 mb-2">
                  <PlayCircle className="w-4 h-4" style={{ color: '#D4AF37' }} />
                  <span className="text-xs font-medium" style={{ color: muted }}>
                    Vídeo
                  </span>
                </div>
                {isYoutubeOrVimeo(detalhe.aula.video_url) ? (
                  <div className="aspect-video rounded-lg overflow-hidden bg-black/40">
                    <iframe
                      title={detalhe.aula.titulo}
                      src={embedUrl(detalhe.aula.video_url!)}
                      className="w-full h-full"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <video
                    controls
                    className="w-full rounded-lg max-h-[480px] bg-black/40"
                    src={detalhe.videoSignedUrl || detalhe.aula.video_url || undefined}
                  />
                )}
              </div>
            )}

            {detalhe.materiais.length > 0 && (
              <div className="mt-6">
                <p className="text-xs font-medium mb-2" style={{ color: muted }}>
                  Materiais
                </p>
                <ul className="space-y-2">
                  {detalhe.materiais.map((mat) => (
                    <li key={mat.id}>
                      <a
                        href={mat.signedUrl || '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2 text-sm hover:underline"
                        style={{ color: text }}
                      >
                        {mat.tipo === 'imagem' ? (
                          <ImageIcon className="w-4 h-4" style={{ color: '#D4AF37' }} />
                        ) : (
                          <FileText className="w-4 h-4" style={{ color: '#D4AF37' }} />
                        )}
                        {mat.titulo || mat.arquivo_nome || 'Material'}
                      </a>
                      {mat.tipo === 'imagem' && mat.signedUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={mat.signedUrl}
                          alt={mat.titulo || ''}
                          className="mt-2 max-h-48 rounded-md object-contain"
                        />
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </GlassCard>
        ) : null}
      </div>
    </div>
  )
}

function isYoutubeOrVimeo(url: string | null | undefined): boolean {
  if (!url) return false
  return /youtube\.com|youtu\.be|vimeo\.com/i.test(url)
}

function embedUrl(url: string): string {
  try {
    const u = new URL(url)
    if (u.hostname.includes('youtu.be')) {
      return `https://www.youtube.com/embed/${u.pathname.replace('/', '')}`
    }
    if (u.hostname.includes('youtube.com')) {
      const id = u.searchParams.get('v')
      if (id) return `https://www.youtube.com/embed/${id}`
    }
    if (u.hostname.includes('vimeo.com')) {
      const id = u.pathname.split('/').filter(Boolean).pop()
      if (id) return `https://player.vimeo.com/video/${id}`
    }
  } catch {
    /* ignore */
  }
  return url
}

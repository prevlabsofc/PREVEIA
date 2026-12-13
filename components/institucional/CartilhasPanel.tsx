'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Copy,
  Download,
  Eye,
  Loader2,
  MessageCircle,
  Plus,
  ScrollText,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/lib/supabase/database.types'
import {
  criarConteudoEscritorio,
  listarConteudoInstitucional,
  uploadArquivoInstitucional,
  urlAssinadaInstitucional,
} from '@/lib/institucional/conteudo'
import {
  criarLinkPublicoCartilha,
  urlPublicaCartilha,
} from '@/lib/institucional/cartilha-links'
import type { ConteudoInstitucional } from '@/lib/institucional/tipos'
import { registrarUsoEvento } from '@/lib/institucional/uso-eventos'
import { showToast } from '@/lib/ui/toast'
import { emitOfficeUpdated } from '@/lib/perfil/profile-events'
import {
  chaveDocumento,
  getFuncoesAtivas,
  isFuncaoAtiva,
} from '@/lib/personalizacao'

type Props = {
  isLight?: boolean
  officeId?: string | null
  userId?: string | null
  canEdit?: boolean
}

export function CartilhasPanel({
  isLight = false,
  officeId,
  userId,
  canEdit = false,
}: Props) {
  const supabase = useMemo(
    () =>
      createBrowserClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      ),
    [],
  )
  const [itens, setItens] = useState<ConteudoInstitucional[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [criando, setCriando] = useState(false)
  const [titulo, setTitulo] = useState('')
  const [corpo, setCorpo] = useState('')
  const [anexo, setAnexo] = useState<File | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [verId, setVerId] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const muted = isLight ? '#5E5E5E' : '#888'
  const text = isLight ? '#1E1E1E' : '#fff'

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const rows = await listarConteudoInstitucional(supabase, {
        tipo: 'cartilha',
        officeId,
      })
      let filtrados = rows
      if (userId) {
        try {
          const { efetivo } = await getFuncoesAtivas(supabase, {
            userId,
            officeId,
          })
          if (!isFuncaoAtiva(efetivo, 'cartilhas')) {
            filtrados = []
          } else {
            filtrados = rows.filter((r) =>
              isFuncaoAtiva(efetivo, chaveDocumento('cartilha', r.id)),
            )
          }
        } catch {
          /* soft-fail */
        }
      }
      setItens(filtrados)
    } catch {
      setItens([])
    } finally {
      setLoading(false)
    }
  }, [supabase, officeId, userId])

  useEffect(() => {
    void carregar()
  }, [carregar])

  async function baixarPdf(item: ConteudoInstitucional) {
    setBusyId(item.id)
    try {
      if (!item.arquivo_path) {
        showToast(
          'PDF ainda não disponível — conteúdo em preparação. Geração com logo do escritório: stub.',
          'aviso',
        )
        return
      }
      const url = await urlAssinadaInstitucional(supabase, item.arquivo_path)
      if (!url) {
        showToast('Não foi possível gerar o link de download', 'erro')
        return
      }
      window.open(url, '_blank', 'noopener,noreferrer')
      void registrarUsoEvento(supabase, {
        office_id: officeId,
        user_id: userId,
        recurso: 'cartilha',
        acao: 'baixar',
        item_id: item.id,
      })
    } finally {
      setBusyId(null)
    }
  }

  async function copiarLink(item: ConteudoInstitucional) {
    if (!userId) return
    setBusyId(item.id)
    try {
      const link = await criarLinkPublicoCartilha(supabase, {
        conteudoId: item.id,
        createdBy: userId,
      })
      const url = urlPublicaCartilha(link.token)
      await navigator.clipboard.writeText(url)
      showToast('Link copiado (válido por 30 dias)', 'ok')
      void registrarUsoEvento(supabase, {
        office_id: officeId,
        user_id: userId,
        recurso: 'cartilha',
        acao: 'compartilhar',
        item_id: item.id,
      })
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Falha ao criar link', 'erro')
    } finally {
      setBusyId(null)
    }
  }

  async function enviarWhatsApp(item: ConteudoInstitucional) {
    if (!userId) return
    setBusyId(item.id)
    try {
      const link = await criarLinkPublicoCartilha(supabase, {
        conteudoId: item.id,
        createdBy: userId,
      })
      const url = urlPublicaCartilha(link.token)
      const texto = encodeURIComponent(
        `Segue a cartilha "${item.titulo}": ${url}`,
      )
      window.open(`https://wa.me/?text=${texto}`, '_blank', 'noopener,noreferrer')
      void registrarUsoEvento(supabase, {
        office_id: officeId,
        user_id: userId,
        recurso: 'cartilha',
        acao: 'compartilhar',
        item_id: item.id,
      })
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Falha ao criar link', 'erro')
    } finally {
      setBusyId(null)
    }
  }

  async function salvarNova() {
    if (!officeId || !userId || !titulo.trim()) {
      showToast('Informe o título', 'erro')
      return
    }
    setSalvando(true)
    try {
      let arquivo_path: string | null = null
      if (anexo) {
        const path = `escritorio/${officeId}/cartilhas/${Date.now()}-${anexo.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
        arquivo_path = await uploadArquivoInstitucional(supabase, {
          file: anexo,
          path,
          contentType: anexo.type || 'application/pdf',
        })
      }
      const criado = await criarConteudoEscritorio(supabase, {
        tipo: 'cartilha',
        titulo: titulo.trim(),
        corpo: corpo.trim() || 'Conteúdo em preparação',
        arquivo_path,
        office_id: officeId,
        owner_id: userId,
      })
      void registrarUsoEvento(supabase, {
        office_id: officeId,
        user_id: userId,
        recurso: 'cartilha',
        acao: 'criar',
        item_id: criado.id,
      })
      emitOfficeUpdated()
      setCriando(false)
      setTitulo('')
      setCorpo('')
      setAnexo(null)
      showToast(
        arquivo_path
          ? 'Cartilha criada'
          : 'Cartilha criada (PDF com logo: stub — envie PDF ou aguarde geração)',
        'ok',
      )
      void carregar()
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Falha ao salvar', 'erro')
    } finally {
      setSalvando(false)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-7 h-7 animate-spin" style={{ color: '#D4AF37' }} />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <p className="text-sm max-w-xl" style={{ color: muted }}>
          Material para entregar ao cliente. Links públicos expiram em 30 dias e
          não incluem dados pessoais.
        </p>
        {canEdit && officeId ? (
          <button
            type="button"
            onClick={() => setCriando((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold"
            style={{
              border: '1px solid rgba(212,175,55,0.45)',
              color: '#D4AF37',
            }}
          >
            <Plus size={15} /> Nova cartilha
          </button>
        ) : null}
      </div>

      {criando ? (
        <GlassCard className="p-5 space-y-3">
          <input
            className="input-glass w-full h-10 text-sm"
            placeholder="Título"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
          />
          <textarea
            className="input-glass w-full text-sm min-h-[100px] py-2"
            placeholder="Texto (opcional se enviar PDF)"
            value={corpo}
            onChange={(e) => setCorpo(e.target.value)}
          />
          <p className="text-xs" style={{ color: muted }}>
            Stub: geração automática de PDF com logo do escritório ainda não
            implementada — envie um PDF pronto.
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => setAnexo(e.target.files?.[0] || null)}
            />
            <button
              type="button"
              className="text-xs font-medium px-3 py-2 rounded-lg"
              style={{
                border: `1px solid ${isLight ? '#ddd' : 'rgba(255,255,255,0.15)'}`,
                color: muted,
              }}
              onClick={() => fileRef.current?.click()}
            >
              {anexo ? anexo.name : 'Upload PDF'}
            </button>
            <button
              type="button"
              disabled={salvando}
              onClick={() => void salvarNova()}
              className="btn-gold text-sm px-4 py-2 rounded-xl font-semibold"
            >
              {salvando ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </GlassCard>
      ) : null}

      {itens.length === 0 ? (
        <GlassCard className="p-10 text-center space-y-2">
          <ScrollText className="w-10 h-10 mx-auto opacity-40" style={{ color: muted }} />
          <p className="font-semibold" style={{ color: text }}>
            Nenhuma cartilha ainda
          </p>
          <p className="text-sm" style={{ color: muted }}>
            Conteúdo em preparação.
          </p>
        </GlassCard>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {itens.map((item) => {
            const corpoTxt = String(item.corpo || '').trim()
            const emPreparacao =
              (!corpoTxt || /^conteúdo em preparação$/i.test(corpoTxt)) &&
              !item.arquivo_path
            const pub = !emPreparacao
            return (
            <GlassCard key={item.id} className="p-4 space-y-3">
              <div>
                <p className="text-sm font-semibold" style={{ color: text }}>
                  {item.titulo}
                </p>
                <p className="text-xs mt-1 line-clamp-2" style={{ color: muted }}>
                  {corpoTxt || 'Conteúdo em preparação'}
                </p>
              </div>
              {verId === item.id ? (
                <div
                  className="text-sm whitespace-pre-wrap rounded-lg p-3"
                  style={{
                    background: isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)',
                    color: muted,
                  }}
                >
                  {corpoTxt || 'Conteúdo em preparação'}
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg"
                  style={{ border: '1px solid rgba(212,175,55,0.35)', color: '#D4AF37' }}
                  onClick={() => {
                    setVerId((c) => (c === item.id ? null : item.id))
                    void registrarUsoEvento(supabase, {
                      office_id: officeId,
                      user_id: userId,
                      recurso: 'cartilha',
                      acao: 'ver',
                      item_id: item.id,
                    })
                  }}
                >
                  <Eye size={12} /> Ver
                </button>
                <button
                  type="button"
                  disabled={!pub || busyId === item.id}
                  title={pub ? undefined : 'Disponível quando houver conteúdo publicado'}
                  className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ border: '1px solid rgba(212,175,55,0.35)', color: '#D4AF37' }}
                  onClick={() => void baixarPdf(item)}
                >
                  <Download size={12} /> PDF
                </button>
                <button
                  type="button"
                  disabled={!pub || busyId === item.id}
                  title={pub ? undefined : 'Disponível quando houver conteúdo publicado'}
                  className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ border: '1px solid rgba(212,175,55,0.35)', color: '#D4AF37' }}
                  onClick={() => void copiarLink(item)}
                >
                  <Copy size={12} /> Link
                </button>
                <button
                  type="button"
                  disabled={!pub || busyId === item.id}
                  title={pub ? undefined : 'Disponível quando houver conteúdo publicado'}
                  className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ border: '1px solid rgba(212,175,55,0.35)', color: '#D4AF37' }}
                  onClick={() => void enviarWhatsApp(item)}
                >
                  <MessageCircle size={12} /> WhatsApp
                </button>
              </div>
            </GlassCard>
            )
          })}
        </div>
      )}
    </div>
  )
}

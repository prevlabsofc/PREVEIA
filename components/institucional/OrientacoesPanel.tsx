'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Loader2, Lock, Plus } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/lib/supabase/database.types'
import {
  criarConteudoEscritorio,
  listarConteudoInstitucional,
  uploadArquivoInstitucional,
} from '@/lib/institucional/conteudo'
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

export function OrientacoesPanel({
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
  const [aberto, setAberto] = useState<string | null>(null)
  const [criando, setCriando] = useState(false)
  const [titulo, setTitulo] = useState('')
  const [corpo, setCorpo] = useState('')
  const [salvando, setSalvando] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [anexo, setAnexo] = useState<File | null>(null)

  const muted = isLight ? '#5E5E5E' : '#888'
  const text = isLight ? '#1E1E1E' : '#fff'

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const rows = await listarConteudoInstitucional(supabase, {
        tipo: 'orientacao',
        officeId,
      })
      // Personalização: esconder orientações desligadas (função ou doc:*)
      let filtrados = rows
      if (userId) {
        try {
          const { efetivo } = await getFuncoesAtivas(supabase, {
            userId,
            officeId,
          })
          if (!isFuncaoAtiva(efetivo, 'orientacoes')) {
            filtrados = []
          } else {
            filtrados = rows.filter((r) =>
              isFuncaoAtiva(efetivo, chaveDocumento('orientacao', r.id)),
            )
          }
        } catch {
          /* soft-fail: mostra tudo */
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

  async function salvarNova() {
    if (!officeId || !userId || !titulo.trim()) {
      showToast('Informe o título', 'erro')
      return
    }
    setSalvando(true)
    try {
      let arquivo_path: string | null = null
      if (anexo) {
        const path = `escritorio/${officeId}/orientacoes/${Date.now()}-${anexo.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
        arquivo_path = await uploadArquivoInstitucional(supabase, {
          file: anexo,
          path,
          contentType: anexo.type || 'application/pdf',
        })
      }
      const criado = await criarConteudoEscritorio(supabase, {
        tipo: 'orientacao',
        titulo: titulo.trim(),
        corpo: corpo.trim() || 'Conteúdo em preparação',
        arquivo_path,
        office_id: officeId,
        owner_id: userId,
      })
      void registrarUsoEvento(supabase, {
        office_id: officeId,
        user_id: userId,
        recurso: 'orientacao',
        acao: 'criar',
        item_id: criado.id,
      })
      emitOfficeUpdated()
      setCriando(false)
      setTitulo('')
      setCorpo('')
      setAnexo(null)
      showToast('Orientação criada', 'ok')
      void carregar()
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Falha ao salvar', 'erro')
    } finally {
      setSalvando(false)
    }
  }

  function abrirItem(item: ConteudoInstitucional) {
    setAberto((cur) => (cur === item.id ? null : item.id))
    void registrarUsoEvento(supabase, {
      office_id: officeId,
      user_id: userId,
      recurso: 'orientacao',
      acao: 'ver',
      item_id: item.id,
    })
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
          Guias internos para o advogado. Conteúdo Marple é somente leitura;
          o escritório pode criar as próprias orientações.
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
            <Plus size={15} /> Nova orientação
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
            className="input-glass w-full text-sm min-h-[120px] py-2"
            placeholder="Texto (rico simples — markdown/HTML depois)"
            value={corpo}
            onChange={(e) => setCorpo(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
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
              style={{ border: `1px solid ${isLight ? '#ddd' : 'rgba(255,255,255,0.15)'}`, color: muted }}
              onClick={() => fileRef.current?.click()}
            >
              {anexo ? anexo.name : 'Anexo PDF (opcional)'}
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
          <BookOpen className="w-10 h-10 mx-auto opacity-40" style={{ color: muted }} />
          <p className="font-semibold" style={{ color: text }}>
            Nenhuma orientação ainda
          </p>
          <p className="text-sm" style={{ color: muted }}>
            Conteúdo em preparação.
          </p>
        </GlassCard>
      ) : (
        <div className="space-y-3">
          {itens.map((item) => {
            const abertoAgora = aberto === item.id
            const soLeitura = item.origem === 'marple'
            return (
              <GlassCard key={item.id} className="overflow-hidden">
                <button
                  type="button"
                  className="w-full text-left px-4 py-3.5 flex items-center justify-between gap-3"
                  onClick={() => abrirItem(item)}
                >
                  <span className="font-semibold text-sm" style={{ color: text }}>
                    {item.titulo}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: muted }}>
                    {soLeitura ? (
                      <>
                        <Lock size={12} /> Marple
                      </>
                    ) : (
                      'Escritório'
                    )}
                  </span>
                </button>
                {abertoAgora ? (
                  <div
                    className="px-4 pb-4 text-sm whitespace-pre-wrap border-t"
                    style={{
                      color: muted,
                      borderColor: isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)',
                    }}
                  >
                    <p className="pt-3">{item.corpo || 'Conteúdo em preparação'}</p>
                    {item.arquivo_path ? (
                      <p className="mt-2 text-xs opacity-70">Anexo disponível (PDF).</p>
                    ) : null}
                  </div>
                ) : null}
              </GlassCard>
            )
          })}
        </div>
      )}
    </div>
  )
}

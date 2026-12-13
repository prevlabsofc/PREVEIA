'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FolderPlus, Loader2, Plus, Trash2 } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/lib/supabase/database.types'
import {
  criarConteudoEscritorio,
  criarSecaoInstitucional,
  listarConteudoInstitucional,
  listarSecoesInstitucionais,
  removerSecaoInstitucional,
  uploadArquivoInstitucional,
} from '@/lib/institucional/conteudo'
import {
  ICONES_SECAO,
  MAX_SECOES_ESCRITORIO,
  type ConteudoInstitucional,
  type SecaoInstitucional,
} from '@/lib/institucional/tipos'
import { registrarUsoEvento } from '@/lib/institucional/uso-eventos'
import { showToast } from '@/lib/ui/toast'
import { emitOfficeUpdated } from '@/lib/perfil/profile-events'

type Props = {
  isLight?: boolean
  officeId?: string | null
  userId?: string | null
  canEdit?: boolean
  /** Quando aberto via aba secao:xxx */
  secaoIdFocada?: string | null
  onSecoesChange?: (secoes: SecaoInstitucional[]) => void
}

export function SecoesCustomPanel({
  isLight = false,
  officeId,
  userId,
  canEdit = false,
  secaoIdFocada = null,
  onSecoesChange,
}: Props) {
  const supabase = useMemo(
    () =>
      createBrowserClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      ),
    [],
  )
  const [secoes, setSecoes] = useState<SecaoInstitucional[]>([])
  const [itens, setItens] = useState<ConteudoInstitucional[]>([])
  const [loading, setLoading] = useState(true)
  const [novaNome, setNovaNome] = useState('')
  const [novaIcone, setNovaIcone] = useState<string>('folder')
  const [secaoAtiva, setSecaoAtiva] = useState<string | null>(secaoIdFocada)
  const [itemTitulo, setItemTitulo] = useState('')
  const [itemCorpo, setItemCorpo] = useState('')
  const [itemLink, setItemLink] = useState('')
  const [itemPdf, setItemPdf] = useState<File | null>(null)
  const [salvando, setSalvando] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const muted = isLight ? '#5E5E5E' : '#888'
  const text = isLight ? '#1E1E1E' : '#fff'

  const carregarSecoes = useCallback(async () => {
    if (!officeId) {
      setSecoes([])
      onSecoesChange?.([])
      return
    }
    try {
      const rows = await listarSecoesInstitucionais(supabase, officeId)
      setSecoes(rows)
      onSecoesChange?.(rows)
      setSecaoAtiva((cur) => cur || rows[0]?.id || null)
    } catch {
      setSecoes([])
      onSecoesChange?.([])
    }
  }, [supabase, officeId, onSecoesChange])

  const carregarItens = useCallback(async () => {
    if (!secaoAtiva) {
      setItens([])
      return
    }
    try {
      const rows = await listarConteudoInstitucional(supabase, {
        tipo: 'secao_item',
        secaoId: secaoAtiva,
        officeId,
      })
      setItens(rows)
    } catch {
      setItens([])
    }
  }, [supabase, secaoAtiva, officeId])

  useEffect(() => {
    setLoading(true)
    void carregarSecoes().finally(() => setLoading(false))
  }, [carregarSecoes])

  useEffect(() => {
    if (secaoIdFocada) setSecaoAtiva(secaoIdFocada)
  }, [secaoIdFocada])

  useEffect(() => {
    void carregarItens()
  }, [carregarItens])

  async function criarSecao() {
    if (!officeId || !novaNome.trim()) {
      showToast('Informe o nome da seção', 'erro')
      return
    }
    setSalvando(true)
    try {
      const s = await criarSecaoInstitucional(supabase, {
        office_id: officeId,
        nome: novaNome.trim(),
        icone: novaIcone,
      })
      void registrarUsoEvento(supabase, {
        office_id: officeId,
        user_id: userId,
        recurso: 'secao',
        acao: 'criar',
        item_id: s.id,
      })
      emitOfficeUpdated()
      setNovaNome('')
      showToast('Seção criada', 'ok')
      setSecaoAtiva(s.id)
      await carregarSecoes()
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Falha ao criar seção', 'erro')
    } finally {
      setSalvando(false)
    }
  }

  async function excluirSecao(id: string) {
    if (!window.confirm('Excluir esta seção e seus itens?')) return
    try {
      await removerSecaoInstitucional(supabase, id)
      emitOfficeUpdated()
      if (secaoAtiva === id) setSecaoAtiva(null)
      await carregarSecoes()
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Falha ao excluir', 'erro')
    }
  }

  async function adicionarItem() {
    if (!officeId || !userId || !secaoAtiva || !itemTitulo.trim()) {
      showToast('Informe o título do item', 'erro')
      return
    }
    setSalvando(true)
    try {
      let arquivo_path: string | null = null
      if (itemPdf) {
        const path = `escritorio/${officeId}/secoes/${secaoAtiva}/${Date.now()}-${itemPdf.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
        arquivo_path = await uploadArquivoInstitucional(supabase, {
          file: itemPdf,
          path,
          contentType: itemPdf.type || 'application/pdf',
        })
      }
      const corpoParts = [itemCorpo.trim(), itemLink.trim() ? `Link: ${itemLink.trim()}` : '']
        .filter(Boolean)
        .join('\n\n')
      const criado = await criarConteudoEscritorio(supabase, {
        tipo: 'secao_item',
        titulo: itemTitulo.trim(),
        corpo: corpoParts || 'Conteúdo em preparação',
        arquivo_path,
        office_id: officeId,
        owner_id: userId,
        secao_id: secaoAtiva,
      })
      void registrarUsoEvento(supabase, {
        office_id: officeId,
        user_id: userId,
        recurso: 'secao',
        acao: 'criar',
        item_id: criado.id,
      })
      emitOfficeUpdated()
      setItemTitulo('')
      setItemCorpo('')
      setItemLink('')
      setItemPdf(null)
      showToast('Item adicionado', 'ok')
      await carregarItens()
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Falha ao salvar item', 'erro')
    } finally {
      setSalvando(false)
    }
  }

  if (!officeId) {
    return (
      <GlassCard className="p-8 text-center">
        <p className="text-sm" style={{ color: muted }}>
          Vincule um escritório para criar seções próprias.
        </p>
      </GlassCard>
    )
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-7 h-7 animate-spin" style={{ color: '#D4AF37' }} />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <p className="text-sm" style={{ color: muted }}>
        Crie até {MAX_SECOES_ESCRITORIO} seções próprias (nome + ícone), cada uma
        com itens de texto, PDF ou link.
      </p>

      {canEdit ? (
        <GlassCard className="p-4 space-y-3">
          <p className="text-sm font-semibold" style={{ color: text }}>
            Nova seção ({secoes.length}/{MAX_SECOES_ESCRITORIO})
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              className="input-glass flex-1 h-10 text-sm"
              placeholder="Nome da seção"
              value={novaNome}
              onChange={(e) => setNovaNome(e.target.value)}
              disabled={secoes.length >= MAX_SECOES_ESCRITORIO}
            />
            <select
              className="input-glass h-10 text-sm"
              value={novaIcone}
              onChange={(e) => setNovaIcone(e.target.value)}
            >
              {ICONES_SECAO.map((ic) => (
                <option key={ic} value={ic}>
                  {ic}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={salvando || secoes.length >= MAX_SECOES_ESCRITORIO}
              onClick={() => void criarSecao()}
              className="btn-gold inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold"
            >
              <FolderPlus size={15} /> Criar
            </button>
          </div>
        </GlassCard>
      ) : null}

      {secoes.length === 0 ? (
        <GlassCard className="p-10 text-center space-y-2">
          <FolderPlus className="w-10 h-10 mx-auto opacity-40" style={{ color: muted }} />
          <p className="font-semibold" style={{ color: text }}>
            Nenhuma seção customizada
          </p>
          <p className="text-sm" style={{ color: muted }}>
            Use “+” para organizar materiais próprios do escritório.
          </p>
        </GlassCard>
      ) : (
        <>
          <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:thin]">
            {secoes.map((s) => {
              const active = secaoAtiva === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSecaoAtiva(s.id)}
                  className="shrink-0 rounded-xl px-3.5 py-2 text-sm font-medium"
                  style={{
                    background: active ? 'rgba(212,175,55,0.2)' : 'transparent',
                    color: active ? '#D4AF37' : muted,
                    border: active
                      ? '1px solid rgba(212,175,55,0.45)'
                      : '1px solid transparent',
                  }}
                >
                  {s.nome}
                </button>
              )
            })}
          </div>

          {secaoAtiva && canEdit ? (
            <div className="flex justify-end">
              <button
                type="button"
                className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg"
                style={{ color: '#ef4444', border: '1px solid rgba(239,68,68,0.35)' }}
                onClick={() => void excluirSecao(secaoAtiva)}
              >
                <Trash2 size={12} /> Excluir seção
              </button>
            </div>
          ) : null}

          {canEdit && secaoAtiva ? (
            <GlassCard className="p-4 space-y-3">
              <p className="text-sm font-semibold" style={{ color: text }}>
                Novo item
              </p>
              <input
                className="input-glass w-full h-10 text-sm"
                placeholder="Título"
                value={itemTitulo}
                onChange={(e) => setItemTitulo(e.target.value)}
              />
              <textarea
                className="input-glass w-full text-sm min-h-[80px] py-2"
                placeholder="Texto"
                value={itemCorpo}
                onChange={(e) => setItemCorpo(e.target.value)}
              />
              <input
                className="input-glass w-full h-10 text-sm"
                placeholder="Link (opcional)"
                value={itemLink}
                onChange={(e) => setItemLink(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={(e) => setItemPdf(e.target.files?.[0] || null)}
                />
                <button
                  type="button"
                  className="text-xs px-3 py-2 rounded-lg"
                  style={{
                    border: `1px solid ${isLight ? '#ddd' : 'rgba(255,255,255,0.15)'}`,
                    color: muted,
                  }}
                  onClick={() => fileRef.current?.click()}
                >
                  {itemPdf ? itemPdf.name : 'PDF (opcional)'}
                </button>
                <button
                  type="button"
                  disabled={salvando}
                  onClick={() => void adicionarItem()}
                  className="btn-gold inline-flex items-center gap-1 text-sm px-4 py-2 rounded-xl font-semibold"
                >
                  <Plus size={14} /> Adicionar
                </button>
              </div>
            </GlassCard>
          ) : null}

          <div className="space-y-2">
            {itens.length === 0 ? (
              <p className="text-sm py-6 text-center" style={{ color: muted }}>
                Nenhum item nesta seção.
              </p>
            ) : (
              itens.map((it) => (
                <GlassCard key={it.id} className="p-4">
                  <p className="text-sm font-semibold" style={{ color: text }}>
                    {it.titulo}
                  </p>
                  <p className="text-xs mt-1 whitespace-pre-wrap" style={{ color: muted }}>
                    {it.corpo}
                  </p>
                  {it.arquivo_path ? (
                    <p className="text-[11px] mt-2 opacity-70" style={{ color: muted }}>
                      PDF anexado
                    </p>
                  ) : null}
                </GlassCard>
              ))
            )}
          </div>
        </>
      )}
    </div>
  )
}

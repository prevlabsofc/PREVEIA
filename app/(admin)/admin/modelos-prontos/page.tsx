'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { createBrowserClient } from '@supabase/ssr'
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Download,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import {
  CATEGORIAS_MODELO_PRONTO,
  normalizarVisibilidade,
  rotuloCategoriaModelo,
  type ModeloPronto,
  type VisibilidadeConteudo,
} from '@/lib/conteudo'
import {
  VisibilidadeForm,
  acessosParaText,
  acessosTextParaBody,
} from './_components/VisibilidadeForm'
import { showToast } from '@/lib/ui/toast'
import { RevisaoConteudoPainel } from '@/components/admin/RevisaoConteudoPainel'
import { isSuperAdmin } from '@/lib/auth/super-admin'
import { fetchOwnLawyerProfile } from '@/lib/auth/lawyer-profile'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

const VIS_VAZIA: VisibilidadeConteudo = {
  vis_publico: true,
  vis_liberado: false,
  vis_pessoas: false,
  planos_liberados: [],
}

type FormState = VisibilidadeConteudo & {
  id: string
  titulo: string
  categoria: string
  beneficio: string
  descricao: string
  revisado_em: string
  publicado: boolean
}

const FORM_VAZIO: FormState = {
  id: '',
  titulo: '',
  categoria: 'contrato',
  beneficio: '',
  descricao: '',
  revisado_em: '',
  publicado: false,
  ...VIS_VAZIA,
}

export default function AdminModelosProntosPage() {
  const [isLight, setIsLight] = useState(false)
  const [isSuper, setIsSuper] = useState(false)
  const [modelos, setModelos] = useState<ModeloPronto[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState<FormState>({ ...FORM_VAZIO })
  const [acessosText, setAcessosText] = useState('')
  const [uploading, setUploading] = useState(false)
  const [baixando, setBaixando] = useState(false)
  const [versaoRascunhoId, setVersaoRascunhoId] = useState<string | null>(null)
  const [textoRevisao, setTextoRevisao] = useState('')

  useEffect(() => {
    const check = () =>
      setIsLight(document.documentElement.classList.contains('light'))
    check()
    const obs = new MutationObserver(check)
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
    return () => obs.disconnect()
  }, [])

  useEffect(() => {
    void (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return
      const { data } = await fetchOwnLawyerProfile(supabase, user)
      setIsSuper(isSuperAdmin(data))
    })()
  }, [])

  const muted = isLight ? '#5E5E5E' : '#888'
  const text = isLight ? '#1E1E1E' : '#fff'
  const modeloSelecionado = modelos.find((m) => m.id === form.id)
  const temArquivo = Boolean(
    modeloSelecionado?.arquivo_path ||
      modeloSelecionado?.arquivo_imprimir_path ||
      modeloSelecionado?.arquivo_template_path,
  )

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/modelos-prontos?admin=1')
      const data = (await res.json()) as { modelos?: ModeloPronto[]; error?: string }
      setModelos(data.modelos || [])
      if (!res.ok) showToast(data.error || 'Erro ao listar', 'erro')
    } catch {
      showToast('Falha ao carregar', 'erro')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  function editar(m: ModeloPronto) {
    setForm({
      id: m.id,
      titulo: m.titulo,
      categoria: m.categoria,
      beneficio: m.beneficio,
      descricao: m.descricao,
      revisado_em: m.revisado_em
        ? m.revisado_em.slice(0, 10)
        : '',
      publicado: m.publicado,
      ...normalizarVisibilidade(m),
    })
    void (async () => {
      const res = await fetch(`/api/modelos-prontos?admin=1&id=${m.id}`)
      const data = (await res.json()) as {
        acessos?: { lawyer_id?: string | null; office_id?: string | null }[]
      }
      setAcessosText(acessosParaText(data.acessos || []))
    })()
  }

  function novo() {
    setForm({ ...FORM_VAZIO })
    setAcessosText('')
  }

  async function salvar() {
    setSaving(true)
    try {
      const { id: formId, ...rest } = form
      const payload = {
        ...rest,
        revisado_em: form.revisado_em
          ? new Date(form.revisado_em).toISOString()
          : null,
        acessos: acessosTextParaBody(acessosText),
      }
      const res = await fetch('/api/modelos-prontos', {
        method: formId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          formId ? { id: formId, ...payload } : payload,
        ),
      })
      const data = (await res.json()) as {
        modelo?: ModeloPronto
        error?: string
      }
      if (!res.ok || !data.modelo) {
        showToast(data.error || 'Falha ao salvar', 'erro')
        return
      }
      showToast('Modelo salvo', 'ok')
      setForm((f) => ({ ...f, id: data.modelo!.id }))
      await carregar()
    } catch {
      showToast('Falha ao salvar', 'erro')
    } finally {
      setSaving(false)
    }
  }

  async function aprovarGenericos() {
    if (!confirm('Aprovar e publicar todos os modelos genéricos?')) return
    try {
      const res = await fetch('/api/modelos-prontos/aprovar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ familia: 'generico' }),
      })
      const data = (await res.json()) as { error?: string; ids?: string[] }
      if (!res.ok) {
        showToast(data.error || 'Falha ao aprovar', 'erro')
        return
      }
      showToast(
        `Genéricos publicados (${(data.ids || []).length || 'ok'})`,
        'ok',
      )
      await carregar()
    } catch {
      showToast('Falha ao aprovar', 'erro')
    }
  }

  async function remover(id: string) {
    if (!isSuper) {
      showToast('Somente super admin pode excluir', 'erro')
      return
    }
    if (!confirm('Excluir este modelo pronto?')) return
    const res = await fetch(`/api/modelos-prontos?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      showToast(data.error || 'Falha ao excluir', 'erro')
      return
    }
    if (form.id === id) novo()
    showToast('Excluído', 'ok')
    await carregar()
  }

  async function baixarArquivoAtual() {
    if (!form.id || !temArquivo) return
    setBaixando(true)
    try {
      const res = await fetch(
        `/api/modelos-prontos?admin=1&id=${encodeURIComponent(form.id)}`,
      )
      const data = (await res.json()) as {
        signedUrl?: string | null
        error?: string
      }
      if (!res.ok || !data.signedUrl) {
        // Fallback: rota de download com logo
        window.open(
          `/api/modelos-prontos/download?id=${encodeURIComponent(form.id)}`,
          '_blank',
        )
        return
      }
      window.open(data.signedUrl, '_blank')
    } catch {
      showToast('Falha ao baixar arquivo', 'erro')
    } finally {
      setBaixando(false)
    }
  }

  async function uploadDocx(file: File | null) {
    if (!file || !form.id) {
      showToast('Salve o modelo antes de enviar o .docx', 'aviso')
      return
    }
    setUploading(true)
    try {
      const fd = new FormData()
      fd.set('modelo_id', form.id)
      fd.set('file', file)
      const res = await fetch('/api/modelos-prontos/upload', {
        method: 'POST',
        body: fd,
      })
      const data = (await res.json()) as {
        error?: string
        versao?: { id?: string }
        message?: string
      }
      if (!res.ok) {
        showToast(data.error || 'Upload falhou', 'erro')
        return
      }
      setVersaoRascunhoId(data.versao?.id || null)
      setTextoRevisao(`Modelo: ${form.titulo}\nArquivo: ${file.name}`)
      showToast(data.message || 'Salvo como rascunho — revise antes de publicar', 'ok')
      await carregar()
    } catch {
      showToast('Upload falhou', 'erro')
    } finally {
      setUploading(false)
    }
  }

  async function mover(id: string, dir: -1 | 1) {
    const idx = modelos.findIndex((m) => m.id === id)
    if (idx < 0) return
    const j = idx + dir
    if (j < 0 || j >= modelos.length) return
    const ids = modelos.map((m) => m.id)
    const tmp = ids[idx]!
    ids[idx] = ids[j]!
    ids[j] = tmp
    setModelos((prev) => {
      const copy = [...prev]
      const a = copy[idx]!
      copy[idx] = copy[j]!
      copy[j] = a
      return copy
    })
    await fetch('/api/modelos-prontos/curso', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        acao: 'reordenar',
        tabela: 'conteudo_modelos_prontos',
        ids,
      }),
    })
  }

  return (
    <div className="min-h-screen p-4 md:p-8 max-w-6xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1 text-sm"
          style={{ color: muted }}
        >
          <ArrowLeft className="w-4 h-4" /> Admin
        </Link>
        <h1 className="text-xl font-bold" style={{ color: text }}>
          Modelos Prontos
        </h1>
        <button
          type="button"
          className="btn-glass h-9 px-3 text-xs ml-auto"
          onClick={() => void aprovarGenericos()}
        >
          Aprovar e publicar (genéricos)
        </button>
        <Link
          href="/admin/curso"
          className="text-xs underline"
          style={{ color: '#D4AF37' }}
        >
          Gerir curso →
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
        <GlassCard intensity={0.45} style={{ padding: 16 }}>
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium" style={{ color: text }}>
              Lista
            </p>
            <button
              type="button"
              className="btn-glass h-8 px-2 text-xs inline-flex items-center gap-1"
              onClick={novo}
            >
              <Plus className="w-3.5 h-3.5" /> Novo
            </button>
          </div>
          {loading ? (
            <Loader2 className="w-5 h-5 animate-spin mx-auto my-8" style={{ color: '#D4AF37' }} />
          ) : modelos.length === 0 ? (
            <div className="text-center py-10 px-3">
              <p className="text-sm" style={{ color: muted }}>
                Nenhum modelo pronto cadastrado.
              </p>
              <p className="text-xs mt-1 mb-4" style={{ color: muted }}>
                Genéricos em rascunho aguardam validação — não publique sem
                revisão.
              </p>
              <button
                type="button"
                className="btn-glass h-8 px-3 text-xs inline-flex items-center gap-1"
                onClick={novo}
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar item
              </button>
            </div>
          ) : (
            <ul className="space-y-1 max-h-[70vh] overflow-y-auto">
              {modelos.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center gap-1 rounded-md px-2 py-1.5"
                  style={{
                    background:
                      form.id === m.id
                        ? 'rgba(212,175,55,0.12)'
                        : 'transparent',
                  }}
                >
                  <button
                    type="button"
                    className="flex-1 text-left text-sm truncate"
                    style={{ color: text }}
                    onClick={() => editar(m)}
                  >
                    {m.titulo}
                    <span className="block text-[10px]" style={{ color: muted }}>
                      {rotuloCategoriaModelo(m.categoria)}
                      {m.publicado
                        ? ' · publicado'
                        : ' · rascunho — aguardando validação'}
                      {m.arquivo_path ? '' : ' · sem arquivo'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="p-1"
                    aria-label="Subir"
                    onClick={() => void mover(m.id, -1)}
                  >
                    <ArrowUp className="w-3.5 h-3.5" style={{ color: muted }} />
                  </button>
                  <button
                    type="button"
                    className="p-1"
                    aria-label="Descer"
                    onClick={() => void mover(m.id, 1)}
                  >
                    <ArrowDown className="w-3.5 h-3.5" style={{ color: muted }} />
                  </button>
                  {isSuper && (
                    <button
                      type="button"
                      className="p-1"
                      aria-label="Excluir"
                      onClick={() => void remover(m.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-400" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </GlassCard>

        <GlassCard intensity={0.45} style={{ padding: 18 }}>
          <h2 className="text-sm font-semibold mb-3" style={{ color: text }}>
            {form.id ? 'Editar modelo' : 'Novo modelo'}
          </h2>
          <div className="space-y-3">
            <input
              className="input-glass w-full text-sm h-10 px-3"
              placeholder="Título"
              value={form.titulo}
              onChange={(e) => setForm({ ...form, titulo: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                className="input-glass text-sm h-10 px-3"
                value={form.categoria}
                onChange={(e) =>
                  setForm({ ...form, categoria: e.target.value })
                }
              >
                {CATEGORIAS_MODELO_PRONTO.map((c) => (
                  <option key={c} value={c}>
                    {rotuloCategoriaModelo(c)}
                  </option>
                ))}
              </select>
              <input
                className="input-glass w-full text-sm h-10 px-3"
                placeholder="Benefício"
                value={form.beneficio}
                onChange={(e) =>
                  setForm({ ...form, beneficio: e.target.value })
                }
              />
            </div>
            <textarea
              className="input-glass w-full text-sm p-3 min-h-[80px]"
              placeholder="Descrição"
              value={form.descricao}
              onChange={(e) => setForm({ ...form, descricao: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs" style={{ color: muted }}>
                Revisado em
                <input
                  type="date"
                  className="input-glass w-full text-sm h-10 px-3 mt-1"
                  value={form.revisado_em}
                  onChange={(e) =>
                    setForm({ ...form, revisado_em: e.target.value })
                  }
                />
              </label>
              <label
                className="flex items-center gap-2 text-sm mt-6"
                style={{ color: text }}
              >
                <input
                  type="checkbox"
                  checked={form.publicado}
                  onChange={(e) => {
                    if (e.target.checked) {
                      const ok = window.confirm(
                        'Publicar só após validação jurídica. Confirmar publicação?',
                      )
                      if (!ok) return
                    }
                    setForm({ ...form, publicado: e.target.checked })
                  }}
                />
                {form.publicado
                  ? 'Publicado'
                  : 'Rascunho — aguardando validação'}
              </label>
            </div>

            <VisibilidadeForm
              isLight={isLight}
              value={normalizarVisibilidade(form)}
              onChange={(v) => setForm({ ...form, ...v })}
              acessosText={acessosText}
              onAcessosText={setAcessosText}
            />

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                className="btn-glass h-9 px-3 text-xs inline-flex items-center gap-1.5"
                disabled={saving}
                onClick={() => void salvar()}
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Salvar
              </button>
              <label className="btn-glass h-9 px-3 text-xs inline-flex items-center gap-1.5 cursor-pointer">
                {uploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                Upload .docx
                <input
                  type="file"
                  accept=".docx,.dotx,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf"
                  className="hidden"
                  disabled={!form.id || uploading}
                  onChange={(e) =>
                    void uploadDocx(e.target.files?.[0] || null)
                  }
                />
              </label>
              {temArquivo && (
                <button
                  type="button"
                  className="btn-glass h-9 px-3 text-xs inline-flex items-center gap-1.5"
                  disabled={baixando}
                  onClick={() => void baixarArquivoAtual()}
                >
                  {baixando ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  Baixar arquivo atual
                </button>
              )}
            </div>

            {versaoRascunhoId && (
              <div className="pt-4 mt-2" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <p className="text-xs font-semibold mb-2" style={{ color: muted }}>
                  Revisão antes de publicar
                </p>
                <textarea
                  className="input-glass w-full text-xs mb-3"
                  rows={4}
                  value={textoRevisao}
                  onChange={(e) => setTextoRevisao(e.target.value)}
                  placeholder="Cole o texto do documento (ou preview) para revisão"
                />
                <RevisaoConteudoPainel
                  texto={textoRevisao}
                  versaoId={versaoRascunhoId}
                  isLight={isLight}
                  onPublicado={() => {
                    setVersaoRascunhoId(null)
                    void carregar()
                  }}
                />
              </div>
            )}
          </div>
        </GlassCard>
      </div>
    </div>
  )
}

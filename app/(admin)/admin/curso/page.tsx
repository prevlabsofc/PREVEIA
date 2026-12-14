'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowDown,
  ArrowUp,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { AdminNavShell } from '@/components/admin/AdminNavShell'
import {
  normalizarVisibilidade,
  type CursoAula,
  type ModuloComAulas,
  type VisibilidadeConteudo,
} from '@/lib/conteudo'
import {
  VisibilidadeForm,
  acessosParaText,
  acessosTextParaBody,
} from '../modelos-prontos/_components/VisibilidadeForm'
import { showToast } from '@/lib/ui/toast'

const VIS_PADRAO: VisibilidadeConteudo = {
  vis_publico: true,
  vis_liberado: false,
  vis_pessoas: false,
  planos_liberados: [],
}

type FormModulo = VisibilidadeConteudo & {
  id: string
  titulo: string
  descricao: string
  publicado: boolean
}

type FormAula = VisibilidadeConteudo & {
  id: string
  modulo_id: string
  titulo: string
  descricao: string
  publicado: boolean
  video_url: string
  herdar_visibilidade: boolean
}

export default function AdminCursoPage() {
  const [isLight, setIsLight] = useState(false)
  const [modulos, setModulos] = useState<ModuloComAulas[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [formMod, setFormMod] = useState<FormModulo>({
    id: '',
    titulo: '',
    descricao: '',
    publicado: false,
    ...VIS_PADRAO,
  })
  const [formAula, setFormAula] = useState<FormAula>({
    id: '',
    modulo_id: '',
    titulo: '',
    descricao: '',
    publicado: false,
    video_url: '',
    herdar_visibilidade: true,
    ...VIS_PADRAO,
  })
  const [acessosMod, setAcessosMod] = useState('')
  const [acessosAula, setAcessosAula] = useState('')
  const [painel, setPainel] = useState<'modulo' | 'aula'>('modulo')
  const tituloModuloRef = useRef<HTMLInputElement>(null)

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

  const muted = isLight ? '#5E5E5E' : '#888'
  const text = isLight ? '#1E1E1E' : '#fff'

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/modelos-prontos/curso?admin=1')
      const data = (await res.json()) as {
        modulos?: ModuloComAulas[]
        error?: string
      }
      setModulos(data.modulos || [])
      if (!res.ok) showToast(data.error || 'Erro', 'erro')
    } catch {
      showToast('Falha ao carregar curso', 'erro')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  function novoModulo() {
    setPainel('modulo')
    setFormMod({
      id: '',
      titulo: '',
      descricao: '',
      publicado: false,
      ...VIS_PADRAO,
    })
    setAcessosMod('')
    requestAnimationFrame(() => tituloModuloRef.current?.focus())
  }

  function editarModulo(m: ModuloComAulas) {
    setPainel('modulo')
    setFormMod({
      id: m.id,
      titulo: m.titulo,
      descricao: m.descricao,
      publicado: m.publicado,
      ...normalizarVisibilidade(m),
    })
    void (async () => {
      const res = await fetch(
        `/api/modelos-prontos/curso?admin=1&modulo_id=${m.id}`,
      )
      const data = (await res.json()) as {
        acessos?: { lawyer_id?: string | null; office_id?: string | null }[]
      }
      setAcessosMod(acessosParaText(data.acessos || []))
    })()
  }

  function novaAula(moduloId: string) {
    setPainel('aula')
    setFormAula({
      id: '',
      modulo_id: moduloId,
      titulo: '',
      descricao: '',
      publicado: false,
      video_url: '',
      herdar_visibilidade: true,
      ...VIS_PADRAO,
    })
    setAcessosAula('')
  }

  function editarAula(a: CursoAula) {
    setPainel('aula')
    setFormAula({
      id: a.id,
      modulo_id: a.modulo_id,
      titulo: a.titulo,
      descricao: a.descricao,
      publicado: a.publicado,
      video_url: a.video_url || '',
      herdar_visibilidade: a.herdar_visibilidade,
      ...normalizarVisibilidade(a),
    })
    void (async () => {
      const res = await fetch(
        `/api/modelos-prontos/curso?admin=1&aula_id=${a.id}`,
      )
      const data = (await res.json()) as {
        acessos?: { lawyer_id?: string | null; office_id?: string | null }[]
      }
      setAcessosAula(acessosParaText(data.acessos || []))
    })()
  }

  async function salvarModulo() {
    setSaving(true)
    try {
      const { id: formId, ...rest } = formMod
      const payload = {
        ...rest,
        acessos: acessosTextParaBody(acessosMod),
      }
      const res = await fetch('/api/modelos-prontos/curso', {
        method: formId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          formId
            ? { tipo: 'modulo', id: formId, ...payload }
            : { acao: 'criar_modulo', ...payload },
        ),
      })
      const data = (await res.json()) as {
        modulo?: { id: string }
        error?: string
      }
      if (!res.ok) {
        showToast(data.error || 'Falha', 'erro')
        return
      }
      showToast('Módulo salvo', 'ok')
      if (data.modulo?.id) setFormMod((f) => ({ ...f, id: data.modulo!.id }))
      await carregar()
    } catch {
      showToast('Falha ao salvar módulo', 'erro')
    } finally {
      setSaving(false)
    }
  }

  async function salvarAula() {
    setSaving(true)
    try {
      const { id: formId, ...rest } = formAula
      const payload = {
        ...rest,
        video_url: formAula.video_url || null,
        acessos: acessosTextParaBody(acessosAula),
      }
      const res = await fetch('/api/modelos-prontos/curso', {
        method: formId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          formId
            ? { tipo: 'aula', id: formId, ...payload }
            : { acao: 'criar_aula', ...payload },
        ),
      })
      const data = (await res.json()) as {
        aula?: { id: string }
        error?: string
      }
      if (!res.ok) {
        showToast(data.error || 'Falha', 'erro')
        return
      }
      showToast('Aula salva', 'ok')
      if (data.aula?.id) setFormAula((f) => ({ ...f, id: data.aula!.id }))
      await carregar()
    } catch {
      showToast('Falha ao salvar aula', 'erro')
    } finally {
      setSaving(false)
    }
  }

  async function excluir(tipo: 'modulo' | 'aula', id: string) {
    if (!confirm('Excluir?')) return
    const res = await fetch(
      `/api/modelos-prontos/curso?tipo=${tipo}&id=${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    )
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      showToast(data.error || 'Falha', 'erro')
      return
    }
    showToast('Excluído', 'ok')
    await carregar()
  }

  async function reordenar(
    tabela: 'conteudo_curso_modulos' | 'conteudo_curso_aulas',
    ids: string[],
  ) {
    await fetch('/api/modelos-prontos/curso', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acao: 'reordenar', tabela, ids }),
    })
  }

  async function uploadAula(
    kind: 'video' | 'material',
    file: File | null,
    tipoMaterial?: 'imagem' | 'pdf',
  ) {
    if (!file || !formAula.id) {
      showToast('Salve a aula antes do upload', 'aviso')
      return
    }
    const fd = new FormData()
    fd.set('kind', kind)
    fd.set('aula_id', formAula.id)
    fd.set('file', file)
    if (tipoMaterial) fd.set('tipo', tipoMaterial)
    const res = await fetch('/api/modelos-prontos/curso/upload', {
      method: 'POST',
      body: fd,
    })
    const data = (await res.json()) as { error?: string }
    if (!res.ok) {
      showToast(data.error || 'Upload falhou', 'erro')
      return
    }
    showToast('Upload ok', 'ok')
    await carregar()
  }

  return (
    <AdminNavShell title="Curso">
    <div className="max-w-6xl mx-auto">
      <div className="flex items-center gap-3 mb-6 flex-wrap">
        <Link
          href="/admin/modelos-prontos"
          className="ml-auto text-xs underline"
          style={{ color: '#D4AF37' }}
        >
          ← Modelos prontos
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.15fr]">
        <GlassCard intensity={0.45} style={{ padding: 16 }}>
          <div className="flex justify-between mb-3">
            <p className="text-sm font-medium" style={{ color: text }}>
              Módulos e aulas
            </p>
            <button
              type="button"
              className="btn-glass h-8 px-2 text-xs inline-flex items-center gap-1"
              onClick={novoModulo}
            >
              <Plus className="w-3.5 h-3.5" /> Módulo
            </button>
          </div>
          {loading ? (
            <Loader2
              className="w-5 h-5 animate-spin mx-auto my-8"
              style={{ color: '#D4AF37' }}
            />
          ) : modulos.length === 0 ? (
            <div className="text-center py-10 px-4">
              <p className="text-sm" style={{ color: muted }}>
                Nenhum módulo cadastrado ainda.
              </p>
              <p className="text-xs mt-1 mb-4" style={{ color: '#666' }}>
                O curso fica vazio até você adicionar conteúdo — não inventamos
                aulas automaticamente.
              </p>
              <button
                type="button"
                className="btn-glass h-9 px-3 text-xs inline-flex items-center gap-1.5 font-semibold"
                onClick={novoModulo}
                style={{ background: 'rgba(212,175,55,0.15)', color: '#D4AF37' }}
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar item
              </button>
            </div>
          ) : (
            <div className="space-y-3 max-h-[70vh] overflow-y-auto">
              {modulos.map((m, mi) => (
                <div key={m.id} className="rounded-md border border-white/5 p-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className="flex-1 text-left text-sm font-medium truncate"
                      style={{ color: text }}
                      onClick={() => editarModulo(m)}
                    >
                      {m.titulo}
                      <span className="block text-[10px] font-normal" style={{ color: muted }}>
                        {m.publicado ? 'publicado' : 'rascunho'} · {m.aulas.length} aulas
                      </span>
                    </button>
                    <button
                      type="button"
                      className="p-1"
                      onClick={() => {
                        if (mi <= 0) return
                        const ids = modulos.map((x) => x.id)
                        ;[ids[mi - 1], ids[mi]] = [ids[mi]!, ids[mi - 1]!]
                        void reordenar('conteudo_curso_modulos', ids).then(carregar)
                      }}
                    >
                      <ArrowUp className="w-3.5 h-3.5" style={{ color: muted }} />
                    </button>
                    <button
                      type="button"
                      className="p-1"
                      onClick={() => {
                        if (mi >= modulos.length - 1) return
                        const ids = modulos.map((x) => x.id)
                        ;[ids[mi + 1], ids[mi]] = [ids[mi]!, ids[mi + 1]!]
                        void reordenar('conteudo_curso_modulos', ids).then(carregar)
                      }}
                    >
                      <ArrowDown className="w-3.5 h-3.5" style={{ color: muted }} />
                    </button>
                    <button
                      type="button"
                      className="p-1"
                      onClick={() => void excluir('modulo', m.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-400" />
                    </button>
                  </div>
                  <ul className="mt-1 pl-2 space-y-0.5">
                    {m.aulas.map((a, ai) => (
                      <li key={a.id} className="flex items-center gap-1">
                        <button
                          type="button"
                          className="flex-1 text-left text-xs truncate"
                          style={{ color: muted }}
                          onClick={() => editarAula(a)}
                        >
                          {a.titulo}
                        </button>
                        <button
                          type="button"
                          className="p-0.5"
                          onClick={() => {
                            if (ai <= 0) return
                            const ids = m.aulas.map((x) => x.id)
                            ;[ids[ai - 1], ids[ai]] = [ids[ai]!, ids[ai - 1]!]
                            void reordenar('conteudo_curso_aulas', ids).then(
                              carregar,
                            )
                          }}
                        >
                          <ArrowUp className="w-3 h-3" style={{ color: muted }} />
                        </button>
                        <button
                          type="button"
                          className="p-0.5"
                          onClick={() => {
                            if (ai >= m.aulas.length - 1) return
                            const ids = m.aulas.map((x) => x.id)
                            ;[ids[ai + 1], ids[ai]] = [ids[ai]!, ids[ai + 1]!]
                            void reordenar('conteudo_curso_aulas', ids).then(
                              carregar,
                            )
                          }}
                        >
                          <ArrowDown className="w-3 h-3" style={{ color: muted }} />
                        </button>
                        <button
                          type="button"
                          className="p-0.5"
                          onClick={() => void excluir('aula', a.id)}
                        >
                          <Trash2 className="w-3 h-3 text-red-400" />
                        </button>
                      </li>
                    ))}
                    <li>
                      <button
                        type="button"
                        className="text-[11px] mt-1"
                        style={{ color: '#D4AF37' }}
                        onClick={() => novaAula(m.id)}
                      >
                        + Nova aula
                      </button>
                    </li>
                  </ul>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard intensity={0.45} style={{ padding: 18 }}>
          {painel === 'modulo' ? (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold" style={{ color: text }}>
                {formMod.id ? 'Editar módulo' : 'Novo módulo'}
              </h2>
              <input
                ref={tituloModuloRef}
                className="input-glass w-full text-sm h-10 px-3"
                placeholder="Título"
                value={formMod.titulo}
                onChange={(e) =>
                  setFormMod({ ...formMod, titulo: e.target.value })
                }
              />
              <textarea
                className="input-glass w-full text-sm p-3 min-h-[72px]"
                placeholder="Descrição"
                value={formMod.descricao}
                onChange={(e) =>
                  setFormMod({ ...formMod, descricao: e.target.value })
                }
              />
              <label className="flex items-center gap-2 text-sm" style={{ color: text }}>
                <input
                  type="checkbox"
                  checked={formMod.publicado}
                  onChange={(e) =>
                    setFormMod({ ...formMod, publicado: e.target.checked })
                  }
                />
                Publicado
              </label>
              <VisibilidadeForm
                isLight={isLight}
                value={normalizarVisibilidade(formMod)}
                onChange={(v) => setFormMod({ ...formMod, ...v })}
                acessosText={acessosMod}
                onAcessosText={setAcessosMod}
              />
              <button
                type="button"
                className="btn-glass h-9 px-3 text-xs inline-flex items-center gap-1.5"
                disabled={saving}
                onClick={() => void salvarModulo()}
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Salvar módulo
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold" style={{ color: text }}>
                {formAula.id ? 'Editar aula' : 'Nova aula'}
              </h2>
              <input
                className="input-glass w-full text-sm h-10 px-3"
                placeholder="Título"
                value={formAula.titulo}
                onChange={(e) =>
                  setFormAula({ ...formAula, titulo: e.target.value })
                }
              />
              <textarea
                className="input-glass w-full text-sm p-3 min-h-[72px]"
                placeholder="Descrição"
                value={formAula.descricao}
                onChange={(e) =>
                  setFormAula({ ...formAula, descricao: e.target.value })
                }
              />
              <input
                className="input-glass w-full text-sm h-10 px-3"
                placeholder="Link do vídeo (YouTube/Vimeo/URL)"
                value={formAula.video_url}
                onChange={(e) =>
                  setFormAula({ ...formAula, video_url: e.target.value })
                }
              />
              <label className="flex items-center gap-2 text-sm" style={{ color: text }}>
                <input
                  type="checkbox"
                  checked={formAula.publicado}
                  onChange={(e) =>
                    setFormAula({ ...formAula, publicado: e.target.checked })
                  }
                />
                Publicada
              </label>
              <label className="flex items-center gap-2 text-sm" style={{ color: text }}>
                <input
                  type="checkbox"
                  checked={formAula.herdar_visibilidade}
                  onChange={(e) =>
                    setFormAula({
                      ...formAula,
                      herdar_visibilidade: e.target.checked,
                    })
                  }
                />
                Herdar visibilidade do módulo
              </label>
              {!formAula.herdar_visibilidade && (
                <VisibilidadeForm
                  isLight={isLight}
                  value={normalizarVisibilidade(formAula)}
                  onChange={(v) => setFormAula({ ...formAula, ...v })}
                  acessosText={acessosAula}
                  onAcessosText={setAcessosAula}
                />
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-glass h-9 px-3 text-xs inline-flex items-center gap-1.5"
                  disabled={saving}
                  onClick={() => void salvarAula()}
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Salvar aula
                </button>
                <label className="btn-glass h-9 px-3 text-xs inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Vídeo
                  <input
                    type="file"
                    accept="video/*"
                    className="hidden"
                    disabled={!formAula.id}
                    onChange={(e) =>
                      void uploadAula('video', e.target.files?.[0] || null)
                    }
                  />
                </label>
                <label className="btn-glass h-9 px-3 text-xs inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> PDF
                  <input
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    disabled={!formAula.id}
                    onChange={(e) =>
                      void uploadAula(
                        'material',
                        e.target.files?.[0] || null,
                        'pdf',
                      )
                    }
                  />
                </label>
                <label className="btn-glass h-9 px-3 text-xs inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Imagem
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={!formAula.id}
                    onChange={(e) =>
                      void uploadAula(
                        'material',
                        e.target.files?.[0] || null,
                        'imagem',
                      )
                    }
                  />
                </label>
              </div>
            </div>
          )}
        </GlassCard>
      </div>
    </div>
    </AdminNavShell>
  )
}

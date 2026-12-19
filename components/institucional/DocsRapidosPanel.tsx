'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Plus,
  Upload,
  UserRound,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { showToast } from '@/lib/ui/toast'
import { apiFetch } from '@/lib/erros'
import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/lib/supabase/database.types'
import type { ModeloPronto } from '@/lib/conteudo'
import {
  DOCS_RAPIDOS_CATEGORIAS,
  rotuloDocRapidoCategoria,
  type DocRapidoCategoria,
} from '@/lib/institucional/tipos'
import { registrarUsoEvento } from '@/lib/institucional/uso-eventos'
import { mensagemErroModeloDocx } from '@/lib/editor/docx-io'

type Props = {
  isLight?: boolean
  officeId?: string | null
  userId?: string | null
}

type ClienteOpt = { id: string; name: string }

const MSG_MODELO_AUSENTE =
  'O arquivo deste modelo não foi encontrado. Envie o modelo novamente.'

function erroModeloDaResposta(data: { error?: string; code?: string } | null): string {
  const raw = String(data?.error || '')
  if (
    data?.code === 'arquivo_nao_encontrado' ||
    data?.code === 'modelo_docx' ||
    /could not find file|arquivo template|not_found|arquivo_indisponivel/i.test(raw)
  ) {
    return MSG_MODELO_AUSENTE
  }
  return mensagemErroModeloDocx(raw || 'Não foi possível abrir o modelo.')
}

export function DocsRapidosPanel({
  isLight = false,
  officeId,
  userId,
}: Props) {
  const router = useRouter()
  const supabase = useMemo(
    () =>
      createBrowserClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      ),
    [],
  )
  const [sub, setSub] = useState<DocRapidoCategoria | 'adicionar'>('contrato')
  const [modelos, setModelos] = useState<ModeloPronto[]>([])
  const [loading, setLoading] = useState(true)
  const [modeloArquivoAusenteId, setModeloArquivoAusenteId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [preencherId, setPreencherId] = useState<string | null>(null)
  const [clientes, setClientes] = useState<ClienteOpt[]>([])
  const [clienteId, setClienteId] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadCat, setUploadCat] = useState<string>('outro')
  const [uploadVis, setUploadVis] = useState<'privado' | 'escritorio'>('escritorio')
  const fileRef = useRef<HTMLInputElement>(null)

  const muted = isLight ? '#5E5E5E' : '#888'
  const text = isLight ? '#1E1E1E' : '#fff'

  const carregar = useCallback(async () => {
    if (sub === 'adicionar') {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const params = new URLSearchParams({ categoria: sub })
      const res = await apiFetch(`/api/modelos-prontos?${params}`)
      const data = (await res.json()) as { modelos?: ModeloPronto[]; error?: string }
      setModelos(data.modelos || [])
    } catch {
      setModelos([])
    } finally {
      setLoading(false)
    }
  }, [sub])

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEffect(() => {
    void (async () => {
      try {
        const { data } = await supabase
          .from('clients')
          .select('id, name')
          .order('name')
          .limit(200)
        setClientes(
          (data || []).map((c) => ({
            id: String(c.id),
            name: String(c.name || ''),
          })),
        )
      } catch {
        setClientes([])
      }
    })()
  }, [supabase])

  async function baixarBranco(id: string) {
    setBusyId(id)
    setModeloArquivoAusenteId(null)
    try {
      const res = await apiFetch(
        `/api/modelos-prontos/download-branco?id=${encodeURIComponent(id)}&formato=docx`,
      )
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {
          error?: string
          code?: string
        }
        const msg = erroModeloDaResposta(err)
        if (msg === MSG_MODELO_AUSENTE) setModeloArquivoAusenteId(id)
        showToast(msg, 'erro')
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'modelo.docx'
      a.click()
      URL.revokeObjectURL(url)
      void registrarUsoEvento(supabase, {
        office_id: officeId,
        user_id: userId,
        recurso: 'doc_rapido',
        acao: 'baixar',
        item_id: id,
      })
    } catch {
      showToast('Falha no download', 'erro')
    } finally {
      setBusyId(null)
    }
  }

  async function abrirEditor(id: string) {
    setBusyId(id)
    setModeloArquivoAusenteId(null)
    try {
      const res = await apiFetch('/api/modelos-prontos/abrir-editor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const data = (await res.json()) as {
        editorUrl?: string
        error?: string
        code?: string
      }
      if (!res.ok || !data.editorUrl) {
        const msg = erroModeloDaResposta(data)
        if (msg === MSG_MODELO_AUSENTE) setModeloArquivoAusenteId(id)
        showToast(msg, 'erro')
        return
      }
      void registrarUsoEvento(supabase, {
        office_id: officeId,
        user_id: userId,
        recurso: 'doc_rapido',
        acao: 'ver',
        item_id: id,
      })
      router.push(data.editorUrl)
    } catch {
      showToast('Falha ao abrir editor', 'erro')
    } finally {
      setBusyId(null)
    }
  }

  async function preencherComCliente(id: string) {
    if (!clienteId) {
      showToast('Selecione um cliente', 'erro')
      return
    }
    setBusyId(id)
    setModeloArquivoAusenteId(null)
    try {
      const res = await apiFetch('/api/modelos-prontos/preencher', {
        longRunning: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, clientId: clienteId, permitirVazios: true }),
      })
      const data = (await res.json()) as {
        editorUrl?: string
        error?: string
        code?: string
      }
      if (!res.ok || !data.editorUrl) {
        const msg = erroModeloDaResposta(data)
        if (msg === MSG_MODELO_AUSENTE) setModeloArquivoAusenteId(id)
        showToast(msg, 'erro')
        return
      }
      void registrarUsoEvento(supabase, {
        office_id: officeId,
        user_id: userId,
        recurso: 'doc_rapido',
        acao: 'preencher',
        item_id: id,
      })
      setPreencherId(null)
      router.push(data.editorUrl)
    } catch {
      showToast('Falha ao preencher', 'erro')
    } finally {
      setBusyId(null)
    }
  }

  async function enviarModelo(file: File) {
    setUploading(true)
    try {
      const fd = new FormData()
      fd.set('file', file)
      fd.set('titulo', file.name.replace(/\.(docx|dotx|pdf)$/i, ''))
      fd.set('categoria', uploadCat)
      fd.set('visibilidade', uploadVis)
      const res = await apiFetch('/api/modelos-prontos/upload-proprio', {
        method: 'POST',
        body: fd,
      })
      const data = (await res.json()) as { error?: string; id?: string; aviso?: string }
      if (!res.ok) {
        showToast(data.error || 'Falha no upload', 'erro')
        return
      }
      void registrarUsoEvento(supabase, {
        office_id: officeId,
        user_id: userId,
        recurso: 'doc_rapido',
        acao: 'criar',
        item_id: data.id || null,
      })
      showToast(data.aviso || 'Modelo enviado', 'ok')
      if (DOCS_RAPIDOS_CATEGORIAS.includes(uploadCat as DocRapidoCategoria)) {
        setSub(uploadCat as DocRapidoCategoria)
      }
    } catch {
      showToast('Falha no upload', 'erro')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="space-y-4">
      <div
        className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]"
        role="tablist"
        aria-label="Categorias de docs rápidos"
      >
        {DOCS_RAPIDOS_CATEGORIAS.map((c) => {
          const active = sub === c
          return (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSub(c)}
              className="shrink-0 rounded-xl px-3.5 py-2 text-sm font-medium"
              style={{
                background: active ? 'rgba(212,175,55,0.2)' : 'transparent',
                color: active ? '#D4AF37' : muted,
                border: active
                  ? '1px solid rgba(212,175,55,0.45)'
                  : '1px solid transparent',
              }}
            >
              {rotuloDocRapidoCategoria(c)}
            </button>
          )
        })}
        <button
          type="button"
          role="tab"
          aria-selected={sub === 'adicionar'}
          onClick={() => setSub('adicionar')}
          className="shrink-0 inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-sm font-medium"
          style={{
            background: sub === 'adicionar' ? 'rgba(212,175,55,0.2)' : 'transparent',
            color: sub === 'adicionar' ? '#D4AF37' : muted,
            border:
              sub === 'adicionar'
                ? '1px solid rgba(212,175,55,0.45)'
                : '1px solid transparent',
          }}
        >
          <Plus size={14} /> Adicionar meus modelos
        </button>
      </div>

      {sub === 'adicionar' ? (
        <GlassCard className="p-5 space-y-4">
          <p className="text-sm" style={{ color: muted }}>
            Envie .docx, .dotx ou .pdf. Escolha a categoria e se o modelo fica só
            com você ou visível para todo o escritório.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium space-y-1.5 block" style={{ color: muted }}>
              Categoria
              <select
                className="input-glass w-full h-10 text-sm"
                value={uploadCat}
                onChange={(e) => setUploadCat(e.target.value)}
              >
                {['contrato', 'procuracao', 'declaracao', 'outro'].map((c) => (
                  <option key={c} value={c}>
                    {rotuloDocRapidoCategoria(c) || c}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium space-y-1.5 block" style={{ color: muted }}>
              Visibilidade
              <select
                className="input-glass w-full h-10 text-sm"
                value={uploadVis}
                onChange={(e) =>
                  setUploadVis(e.target.value as 'privado' | 'escritorio')
                }
              >
                <option value="privado">Só eu</option>
                <option value="escritorio">Todo o escritório</option>
              </select>
            </label>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".docx,.dotx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void enviarModelo(f)
            }}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="btn-gold inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold"
          >
            {uploading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            Escolher arquivo
          </button>
        </GlassCard>
      ) : loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-7 h-7 animate-spin" style={{ color: '#D4AF37' }} />
        </div>
      ) : modelos.length === 0 ? (
        <GlassCard className="p-10 text-center space-y-2">
          <FileText className="w-10 h-10 mx-auto opacity-40" style={{ color: muted }} />
          <p className="text-base font-semibold" style={{ color: text }}>
            Nenhum modelo nesta categoria
          </p>
          <p className="text-sm" style={{ color: muted }}>
            Use “Adicionar meus modelos” ou aguarde os modelos Marple.
          </p>
        </GlassCard>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {modelos.map((m) => (
            <GlassCard key={m.id} className="p-4 flex flex-col gap-3 min-h-[140px]">
              <div>
                <p className="text-sm font-semibold leading-snug" style={{ color: text }}>
                  {m.titulo}
                </p>
                {m.descricao ? (
                  <p
                    className="text-xs mt-1 line-clamp-2"
                    style={{ color: muted }}
                  >
                    {m.descricao}
                  </p>
                ) : null}
              </div>
              <div className="mt-auto flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyId === m.id}
                  onClick={() => void baixarBranco(m.id)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium"
                  style={{
                    border: '1px solid rgba(212,175,55,0.35)',
                    color: '#D4AF37',
                  }}
                >
                  <Download size={12} /> Em branco
                </button>
                <button
                  type="button"
                  disabled={busyId === m.id}
                  onClick={() =>
                    setPreencherId((cur) => (cur === m.id ? null : m.id))
                  }
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium"
                  style={{
                    border: '1px solid rgba(212,175,55,0.35)',
                    color: '#D4AF37',
                  }}
                >
                  <UserRound size={12} /> Preencher
                </button>
                <button
                  type="button"
                  disabled={busyId === m.id}
                  onClick={() => void abrirEditor(m.id)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium"
                  style={{
                    border: '1px solid rgba(212,175,55,0.35)',
                    color: '#D4AF37',
                  }}
                >
                  <ExternalLink size={12} /> Editor
                </button>
              </div>
              {modeloArquivoAusenteId === m.id ? (
                <div className="flex flex-col gap-2 pt-1">
                  <p className="text-xs leading-snug" style={{ color: '#c45c5c' }}>
                    {MSG_MODELO_AUSENTE}
                  </p>
                  <button
                    type="button"
                    className="btn-gold text-xs py-2 rounded-lg font-semibold inline-flex items-center justify-center gap-1.5"
                    onClick={() => {
                      setSub('adicionar')
                      setModeloArquivoAusenteId(null)
                    }}
                  >
                    <Upload size={12} /> Reenviar modelo
                  </button>
                </div>
              ) : null}
              {preencherId === m.id ? (
                <div className="flex flex-col gap-2 pt-1">
                  <select
                    className="input-glass text-sm h-9"
                    value={clienteId}
                    onChange={(e) => setClienteId(e.target.value)}
                  >
                    <option value="">Selecione o cliente…</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn-gold text-xs py-2 rounded-lg font-semibold"
                    disabled={busyId === m.id}
                    onClick={() => void preencherComCliente(m.id)}
                  >
                    Gerar e abrir
                  </button>
                </div>
              ) : null}
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  )
}

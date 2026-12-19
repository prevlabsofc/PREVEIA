'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Search,
  Upload,
  UserRound,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import {
  rotuloCategoriaModelo,
  type ModeloPronto,
} from '@/lib/conteudo'
import { showToast } from '@/lib/ui/toast'
import { apiFetch } from '@/lib/erros'
import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/lib/supabase/database.types'
import { DetalhesTecnicos } from '@/components/ui/DetalhesTecnicos'
import { useProfile } from '@/components/providers/ProfileProvider'
import { isAdminConteudoLawyer } from '@/lib/auth/admin-conteudo'

type Props = { isLight?: boolean }

type ClienteOpt = { id: string; name: string; cpf: string | null }

export function ModelosProntosLista({ isLight = false }: Props) {
  const router = useRouter()
  const { profile } = useProfile()
  const verTecnicos = isAdminConteudoLawyer(profile)
  const [modelos, setModelos] = useState<ModeloPronto[]>([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [categoria, setCategoria] = useState('')
  const [beneficio, setBeneficio] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [preencherId, setPreencherId] = useState<string | null>(null)
  const [clientes, setClientes] = useState<ClienteOpt[]>([])
  const [clienteId, setClienteId] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (q.trim()) params.set('q', q.trim())
      if (categoria) params.set('categoria', categoria)
      if (beneficio) params.set('beneficio', beneficio)
      const res = await apiFetch(`/api/modelos-prontos?${params}`)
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

  useEffect(() => {
    void (async () => {
      try {
        const sb = createBrowserClient<Database>(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        )
        const { data } = await sb
          .from('clients')
          .select('id, name, cpf')
          .order('name')
          .limit(200)
        setClientes(
          (data || []).map((c) => ({
            id: String(c.id),
            name: String(c.name || ''),
            cpf: c.cpf,
          })),
        )
      } catch {
        setClientes([])
      }
    })()
  }, [])

  const categorias = useMemo(
    () => [...new Set(modelos.map((m) => m.categoria).filter(Boolean))].sort(),
    [modelos],
  )
  const beneficios = useMemo(
    () => [...new Set(modelos.map((m) => m.beneficio).filter(Boolean))].sort(),
    [modelos],
  )

  async function baixarBranco(id: string, formato: 'docx' | 'pdf') {
    setBusyId(id)
    try {
      const res = await apiFetch(
        `/api/modelos-prontos/download-branco?id=${encodeURIComponent(id)}&formato=${formato}`,
      )
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        showToast(err.error || 'Falha no download', 'erro')
        return
      }
      const blob = await res.blob()
      const cd = res.headers.get('Content-Disposition') || ''
      const m = cd.match(/filename="?([^";]+)"?/i)
      const nome = m?.[1]
        ? decodeURIComponent(m[1])
        : formato === 'pdf'
          ? 'modelo.pdf'
          : 'modelo.docx'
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

  async function preencherComCliente(id: string) {
    if (!clienteId) {
      showToast('Selecione um cliente', 'erro')
      return
    }
    setBusyId(id)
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
        faltando?: string[]
      }
      if (!res.ok || !data.editorUrl) {
        const raw = String(data.error || '')
        showToast(
          /could not find file|arquivo template|não foi encontrado/i.test(raw)
            ? 'O arquivo deste modelo não foi encontrado. Envie o modelo novamente.'
            : raw || 'Não foi possível preencher',
          'erro',
        )
        return
      }
      if (data.faltando?.length) {
        showToast(
          `Documento aberto com ${data.faltando.length} campo(s) em branco`,
          'aviso',
        )
      }
      setPreencherId(null)
      router.push(data.editorUrl)
    } catch {
      showToast('Falha ao preencher', 'erro')
    } finally {
      setBusyId(null)
    }
  }

  async function enviarModeloProprio(file: File) {
    setUploading(true)
    try {
      const fd = new FormData()
      fd.set('file', file)
      fd.set('titulo', file.name.replace(/\.(docx|dotx)$/i, ''))
      const res = await apiFetch('/api/modelos-prontos/upload-proprio', {
        method: 'POST',
        body: fd,
      })
      const data = (await res.json()) as { error?: string; aviso?: string }
      if (!res.ok) {
        showToast(data.error || 'Falha no upload', 'erro')
        return
      }
      showToast(
        data.aviso ||
          'Modelo enviado. Para preenchimento automático, use os campos marcados no documento.',
        'ok',
      )
      void carregar()
    } catch {
      showToast('Falha no upload', 'erro')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const muted = isLight ? '#5E5E5E' : '#888'
  const text = isLight ? '#1E1E1E' : '#fff'

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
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
        {categorias.length > 0 ? (
          <select
            className="input-glass text-sm h-10 px-3 min-w-[10rem]"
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
        ) : null}
        {beneficios.length > 0 ? (
          <select
            className="input-glass text-sm h-10 px-3 min-w-[10rem]"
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
        ) : null}
        <button
          type="button"
          className="btn-glass h-10 px-3 text-xs inline-flex items-center justify-center gap-1.5"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
        >
          {uploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Upload className="w-3.5 h-3.5" />
          )}
          Enviar meu modelo
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".docx,.dotx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.wordprocessingml.template"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void enviarModeloProprio(f)
          }}
        />
      </div>

      {verTecnicos ? (
        <DetalhesTecnicos forcarAberto isLight={isLight}>
          <p id="guia-campos" className="text-xs" style={{ color: muted }}>
            Guia de campos:{' '}
            <code className="text-[11px]">{'{{cliente.nome}}'}</code>,{' '}
            <code className="text-[11px]">{'{{escritorio.razao_social}}'}</code>,{' '}
            <code className="text-[11px]">{'{{honorarios.min_adm_aposentadorias}}'}</code>
            … Preencher modelo não chama IA e não consome cota. Aceita .docx/.dotx.
          </p>
        </DetalhesTecnicos>
      ) : null}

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
          {modelos.map((m) => {
            const temArquivo = Boolean(
              m.arquivo_imprimir_path || m.arquivo_path || m.arquivo_template_path,
            )
            const podePreencher = m.modo_preenchimento !== 'so_imprimir'
            return (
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
                      {m.familia ? ` · ${m.familia}` : ''}
                      {m.beneficio ? ` · ${m.beneficio}` : ''}
                    </p>
                  </div>
                </div>
                {m.descricao ? (
                  <p className="text-xs mt-3 line-clamp-3" style={{ color: muted }}>
                    {m.descricao}
                  </p>
                ) : null}
                {m.modo_preenchimento === 'so_imprimir' ? (
                  <p className="text-[11px] mt-2" style={{ color: '#D4AF37' }}>
                    Modelo para impressão. Preenchimento automático disponível nos
                    detalhes técnicos.
                  </p>
                ) : null}

                <div className="flex flex-col gap-2 mt-4">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="btn-glass flex-1 h-9 text-xs inline-flex items-center justify-center gap-1.5"
                      disabled={busyId === m.id || !temArquivo}
                      onClick={() => void baixarBranco(m.id, 'docx')}
                    >
                      {busyId === m.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      Baixar em branco (.docx)
                    </button>
                    <button
                      type="button"
                      className="btn-glass flex-1 h-9 text-xs inline-flex items-center justify-center gap-1.5"
                      disabled={busyId === m.id || !temArquivo}
                      onClick={() => void baixarBranco(m.id, 'pdf')}
                    >
                      <Download className="w-3.5 h-3.5" />
                      PDF
                    </button>
                  </div>

                  {podePreencher ? (
                    preencherId === m.id ? (
                      <div className="space-y-2">
                        <select
                          className="input-glass w-full text-sm h-9 px-2"
                          value={clienteId}
                          onChange={(e) => setClienteId(e.target.value)}
                          aria-label="Cliente"
                        >
                          <option value="">Escolha o cliente…</option>
                          {clientes.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                              {c.cpf ? ` · ${c.cpf}` : ''}
                            </option>
                          ))}
                        </select>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            className="btn-glass flex-1 h-9 text-xs"
                            onClick={() => setPreencherId(null)}
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            className="btn-glass flex-1 h-9 text-xs inline-flex items-center justify-center gap-1.5"
                            style={{ borderColor: 'rgba(212,175,55,0.35)' }}
                            disabled={busyId === m.id || !clienteId}
                            onClick={() => void preencherComCliente(m.id)}
                          >
                            {busyId === m.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ExternalLink className="w-3.5 h-3.5" />
                            )}
                            Gerar e abrir
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn-glass w-full h-9 text-xs inline-flex items-center justify-center gap-1.5"
                        style={{ borderColor: 'rgba(212,175,55,0.35)' }}
                        disabled={!temArquivo}
                        onClick={() => {
                          setPreencherId(m.id)
                          setClienteId('')
                        }}
                      >
                        <UserRound className="w-3.5 h-3.5" />
                        Preencher com cliente
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      className="btn-glass w-full h-9 text-xs inline-flex items-center justify-center gap-1.5"
                      disabled={busyId === m.id || !temArquivo}
                      onClick={() => void baixarBranco(m.id, 'docx')}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Só imprimir / editar
                    </button>
                  )}
                </div>
              </GlassCard>
            )
          })}
        </div>
      )}
    </div>
  )
}

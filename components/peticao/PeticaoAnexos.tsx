'use client'

/**
 * Aba Anexos em /documentos/[id]: upload, leitura, conflitos e provas.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import {
  Eye,
  FileUp,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import {
  ANEXO_MAX_ARQUIVOS,
  ANEXO_MAX_BYTES,
  ACCEPT_ATTR,
  ehTipoAceito,
  formatarTamanho,
} from '@/lib/anexos/types'
import { uploadAnexo } from '@/lib/anexos/upload'
import { apiFetch } from '@/lib/erros'
import {
  compararCamposComForm,
  DESCRICAO_PROVA,
  detectarTipoAnexo,
  extrairCamposDoTexto,
  LABEL_TIPO_ANEXO,
  type CampoExtraido,
  type ConflitoCampo,
  type TipoAnexoPeticao,
} from '@/lib/documentos/anexos-campos'
import type { Database } from '@/lib/supabase/database.types'
import { showToast } from '@/lib/ui/toast'
import { MediaDropCard } from '@/components/media/MediaDropCard'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type AnexoRow = {
  id: string
  nome: string
  mime: string | null
  size_bytes: number | null
  storage_path: string
  tipo_detectado: string | null
  status: 'pendente' | 'lendo' | 'lido' | 'erro'
  erro_msg: string | null
  campos_json: CampoExtraido[] | null
  citar_nas_provas: boolean
  created_at: string
}

type Props = {
  documentId?: string | null
  clientId?: string | null
  officeId?: string | null
  formData: Record<string, string>
  agentType?: string | null
  isLight?: boolean
  onFormDataChange?: (data: Record<string, string>) => void
  onAplicarCamposNoTexto?: (updates: Record<string, string>) => void
  onAtualizarProvas?: (provas: string[]) => void
}

function isAnexoRow(v: unknown): v is AnexoRow {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  return typeof o.id === 'string' && typeof o.nome === 'string'
}

export function PeticaoAnexos({
  documentId = null,
  clientId = null,
  officeId = null,
  formData,
  isLight = false,
  onFormDataChange,
  onAplicarCamposNoTexto,
  onAtualizarProvas,
}: Props) {
  const [lista, setLista] = useState<AnexoRow[]>([])
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [painel, setPainel] = useState<{
    anexoId: string
    conflitos: ConflitoCampo[]
  } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const muted = isLight ? '#6B7280' : '#9CA3AF'
  const border = isLight ? '#E5E7EB' : 'rgba(255,255,255,0.1)'
  const cardBg = isLight ? '#fff' : '#14120E'
  const ink = isLight ? '#111827' : '#F5F5F5'

  const carregar = useCallback(async () => {
    if (!documentId) return
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('document_anexos')
        .select(
          'id, nome, mime, size_bytes, storage_path, tipo_detectado, status, erro_msg, campos_json, citar_nas_provas, created_at',
        )
        .eq('document_id', documentId)
        .order('created_at', { ascending: false })
      if (error) {
        // Tabela ainda não aplicada: silencioso
        setLista([])
        return
      }
      const rows = (data || []).filter(isAnexoRow).map((r) => ({
        ...r,
        campos_json: Array.isArray(r.campos_json)
          ? (r.campos_json as CampoExtraido[])
          : null,
        status: (['pendente', 'lendo', 'lido', 'erro'].includes(r.status)
          ? r.status
          : 'pendente') as AnexoRow['status'],
        citar_nas_provas: Boolean(r.citar_nas_provas),
      }))
      setLista(rows)
    } finally {
      setLoading(false)
    }
  }, [documentId])

  useEffect(() => {
    void carregar()
  }, [carregar])

  async function analisarArquivo(file: File, storagePath: string, rowId: string) {
    await supabase
      .from('document_anexos')
      .update({ status: 'lendo', erro_msg: null })
      .eq('id', rowId)
    setLista((prev) =>
      prev.map((a) =>
        a.id === rowId ? { ...a, status: 'lendo', erro_msg: null } : a,
      ),
    )

    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await apiFetch('/api/anexos/analisar', {
        longRunning: true,
        method: 'POST',
        body: fd,
      })
      const data = (await res.json().catch(() => ({}))) as {
        texto?: string
        resumoEstruturado?: { tipo_documento?: string | null }
        error?: string
        message?: string
      }
      if (!res.ok) {
        throw new Error(data.message || data.error || 'Falha ao ler o anexo')
      }
      const texto = String(data.texto || '')
      const tipo = detectarTipoAnexo({
        nome: file.name,
        texto,
        tipoIa: data.resumoEstruturado?.tipo_documento,
      })
      const campos = extrairCamposDoTexto(tipo, texto)
      await supabase
        .from('document_anexos')
        .update({
          status: 'lido',
          tipo_detectado: tipo,
          campos_json: campos,
          storage_path: storagePath,
        })
        .eq('id', rowId)

      const conflitos = compararCamposComForm(formData, campos)
      // Preenche vazios automaticamente
      const auto: Record<string, string> = {}
      for (const c of conflitos) {
        if (c.status === 'vazio') auto[c.campo] = c.documento
      }
      if (Object.keys(auto).length > 0) {
        const next = { ...formData, ...auto }
        // marca origem
        for (const k of Object.keys(auto)) {
          next[`_origem_${k}`] = `anexo:${file.name}`
        }
        onFormDataChange?.(next)
        onAplicarCamposNoTexto?.(auto)
      }
      setPainel({ anexoId: rowId, conflitos })
      await carregar()
      // Atualiza provas após leitura
      const { data: rows } = await supabase
        .from('document_anexos')
        .select(
          'id, nome, mime, size_bytes, storage_path, tipo_detectado, status, erro_msg, campos_json, citar_nas_provas, created_at',
        )
        .eq('document_id', documentId!)
      if (rows) {
        emitirProvas(
          rows.filter(isAnexoRow).map((r) => ({
            ...r,
            campos_json: Array.isArray(r.campos_json)
              ? (r.campos_json as CampoExtraido[])
              : null,
            status: (['pendente', 'lendo', 'lido', 'erro'].includes(r.status)
              ? r.status
              : 'pendente') as AnexoRow['status'],
            citar_nas_provas: Boolean(r.citar_nas_provas),
          })),
        )
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Erro ao ler'
      await supabase
        .from('document_anexos')
        .update({ status: 'erro', erro_msg: msg })
        .eq('id', rowId)
      setLista((prev) =>
        prev.map((a) =>
          a.id === rowId ? { ...a, status: 'erro', erro_msg: msg } : a,
        ),
      )
      showToast(msg, 'erro')
    }
  }

  async function processarFiles(files: File[]) {
    if (!documentId || !officeId) {
      showToast('Salve o documento antes de anexar.', 'erro')
      return
    }
    const aceitos = files.filter(ehTipoAceito).slice(0, ANEXO_MAX_ARQUIVOS)
    if (aceitos.length === 0) {
      showToast('Use PDF, JPG, PNG ou DOCX (até 20 MB).', 'erro')
      return
    }
    setUploading(true)
    try {
      for (const file of aceitos) {
        if (file.size > ANEXO_MAX_BYTES) {
          showToast(`${file.name}: acima de 20 MB`, 'erro')
          continue
        }
        const meta = await uploadAnexo({
          supabase,
          file,
          officeId,
          contexto: 'peticao',
          refId: documentId,
        })
        const { data: row, error } = await supabase
          .from('document_anexos')
          .insert({
            document_id: documentId,
            office_id: officeId,
            client_id: clientId,
            nome: file.name,
            mime: file.type || meta.mime,
            size_bytes: file.size,
            storage_path: meta.path,
            status: 'pendente',
            citar_nas_provas: true,
            origem: 'aba_anexos',
          })
          .select('id')
          .maybeSingle()
        if (error || !row?.id) {
          showToast(
            error?.message ||
              'Não foi possível registrar o anexo (aplique a migration 20270356).',
            'erro',
          )
          continue
        }
        await analisarArquivo(file, meta.path, row.id)
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Falha no upload', 'erro')
    } finally {
      setUploading(false)
      void carregar()
    }
  }

  async function remover(id: string) {
    const row = lista.find((a) => a.id === id)
    if (!row) return
    if (!window.confirm(`Remover «${row.nome}»?`)) return
    await supabase.from('document_anexos').delete().eq('id', id)
    if (row.storage_path) {
      void supabase.storage
        .from('conversation-attachments')
        .remove([row.storage_path])
    }
    setLista((prev) => prev.filter((a) => a.id !== id))
    if (painel?.anexoId === id) setPainel(null)
  }

  function emitirProvas(nextLista: AnexoRow[]) {
    const provas = nextLista
      .filter((a) => a.citar_nas_provas && a.status === 'lido')
      .map((a) => {
        const tipo = (a.tipo_detectado || 'outro') as TipoAnexoPeticao
        return DESCRICAO_PROVA[tipo] || a.nome
      })
    onAtualizarProvas?.(provas)
  }

  async function toggleProva(id: string, citar: boolean) {
    await supabase
      .from('document_anexos')
      .update({ citar_nas_provas: citar })
      .eq('id', id)
    setLista((prev) => {
      const next = prev.map((a) =>
        a.id === id ? { ...a, citar_nas_provas: citar } : a,
      )
      emitirProvas(next)
      return next
    })
  }

  function aplicarCampo(campo: string, valor: string) {
    const next = {
      ...formData,
      [campo]: valor,
      [`_origem_${campo}`]: 'anexo',
    }
    onFormDataChange?.(next)
    onAplicarCamposNoTexto?.({ [campo]: valor })
    setPainel((p) =>
      p
        ? {
            ...p,
            conflitos: p.conflitos.map((c) =>
              c.campo === campo
                ? { ...c, atual: valor, status: 'igual' as const }
                : c,
            ),
          }
        : p,
    )
  }

  const provasAtivas = lista.filter(
    (a) => a.citar_nas_provas && a.status === 'lido',
  )

  return (
    <div className="p-3 sm:p-4 space-y-4" data-testid="peticao-anexos">
      <div>
        <h3 className="text-sm font-semibold" style={{ color: ink }}>
          Anexos
        </h3>
        <p className="text-xs mt-1" style={{ color: muted }}>
          Arraste documentos para preencher automaticamente os dados do caso e
          as provas. PDF, JPG, PNG e DOCX — até {ANEXO_MAX_ARQUIVOS} arquivos,
          20 MB cada.
        </p>
      </div>

      <MediaDropCard
        labelSoltar="Arraste ou anexe documentos para preencher automaticamente"
        hint="Selecionar arquivos"
        acceptAttr={ACCEPT_ATTR}
        acceptFile={ehTipoAceito}
        onFile={(file) => void processarFiles([file])}
        uploading={uploading}
        isLight={isLight}
        minHeight={120}
        emptyIcon={<FileUp size={22} style={{ color: muted }} />}
      />
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT_ATTR}
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || [])
          e.target.value = ''
          void processarFiles(files)
        }}
      />
      <button
        type="button"
        className="text-xs font-semibold px-3 py-2 rounded-lg"
        style={{ background: 'rgba(212,175,55,0.2)', color: '#D4AF37' }}
        onClick={() => inputRef.current?.click()}
        disabled={uploading || !documentId}
      >
        Selecionar arquivos
      </button>

      {!documentId ? (
        <p className="text-xs" style={{ color: muted }}>
          Salve a petição para anexar arquivos ao caso.
        </p>
      ) : null}

      {loading ? (
        <p className="text-xs flex items-center gap-2" style={{ color: muted }}>
          <Loader2 size={14} className="animate-spin" /> Carregando anexos…
        </p>
      ) : null}

      <ul className="space-y-2">
        {lista.map((a) => {
          const tipo = (a.tipo_detectado || 'outro') as TipoAnexoPeticao
          const label = LABEL_TIPO_ANEXO[tipo] || LABEL_TIPO_ANEXO.outro
          const statusLabel =
            a.status === 'lendo'
              ? 'Lendo…'
              : a.status === 'lido'
                ? 'Lido'
                : a.status === 'erro'
                  ? `Erro — tentar de novo`
                  : 'Pendente'
          return (
            <li
              key={a.id}
              className="rounded-xl p-3 flex flex-wrap items-start gap-2"
              style={{ background: cardBg, border: `1px solid ${border}` }}
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate" style={{ color: ink }}>
                  {a.nome}
                </p>
                <p className="text-[11px]" style={{ color: muted }}>
                  {label}
                  {a.size_bytes != null
                    ? ` · ${formatarTamanho(a.size_bytes)}`
                    : ''}
                  {a.created_at
                    ? ` · ${new Date(a.created_at).toLocaleDateString('pt-BR')}`
                    : ''}
                  {' · '}
                  <span
                    style={{
                      color:
                        a.status === 'erro'
                          ? '#F87171'
                          : a.status === 'lido'
                            ? '#22C55E'
                            : '#EAB308',
                    }}
                  >
                    {statusLabel}
                  </span>
                </p>
                {a.erro_msg ? (
                  <p className="text-[11px] mt-1" style={{ color: '#F87171' }}>
                    {a.erro_msg}
                  </p>
                ) : null}
                <label className="mt-2 inline-flex items-center gap-1.5 text-[11px]" style={{ color: muted }}>
                  <input
                    type="checkbox"
                    checked={a.citar_nas_provas}
                    onChange={(e) => void toggleProva(a.id, e.target.checked)}
                  />
                  Citar nas provas
                </label>
              </div>
              <div className="flex items-center gap-1">
                {a.status === 'erro' ? (
                  <button
                    type="button"
                    title="Tentar de novo"
                    className="p-2 rounded-lg"
                    style={{ color: muted }}
                    onClick={() => {
                      showToast(
                        'Envie o arquivo novamente pela área de upload.',
                        'ok',
                      )
                    }}
                  >
                    <RefreshCw size={14} />
                  </button>
                ) : null}
                <button
                  type="button"
                  title="Ver dados"
                  className="p-2 rounded-lg"
                  style={{ color: muted }}
                  onClick={() => {
                    const campos = a.campos_json || []
                    setPainel({
                      anexoId: a.id,
                      conflitos: compararCamposComForm(formData, campos),
                    })
                  }}
                >
                  <Eye size={14} />
                </button>
                <button
                  type="button"
                  title="Remover"
                  className="p-2 rounded-lg"
                  style={{ color: '#F87171' }}
                  onClick={() => void remover(a.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      {painel ? (
        <div
          className="rounded-xl p-3 space-y-2"
          style={{ background: cardBg, border: `1px solid ${border}` }}
        >
          <h4 className="text-xs font-semibold" style={{ color: ink }}>
            Dados encontrados
          </h4>
          {painel.conflitos.length === 0 ? (
            <p className="text-[11px]" style={{ color: muted }}>
              Nenhum campo estruturado detectado neste documento.
            </p>
          ) : (
            painel.conflitos.map((c) => (
              <div
                key={c.campo}
                className="text-[11px] rounded-lg p-2"
                style={{
                  background:
                    c.status === 'igual'
                      ? 'rgba(34,197,94,0.1)'
                      : c.status === 'conflito'
                        ? 'rgba(234,179,8,0.12)'
                        : 'rgba(212,175,55,0.08)',
                  border: `1px solid ${
                    c.status === 'igual'
                      ? 'rgba(34,197,94,0.35)'
                      : 'rgba(212,175,55,0.25)'
                  }`,
                }}
              >
                <p className="font-semibold" style={{ color: ink }}>
                  {c.rotulo}
                </p>
                {c.status === 'vazio' ? (
                  <p style={{ color: muted }}>
                    Preenchido pelo anexo: <strong>{c.documento}</strong>
                  </p>
                ) : null}
                {c.status === 'igual' ? (
                  <p style={{ color: '#16A34A' }}>
                    Confirmado pelo documento ({c.documento})
                  </p>
                ) : null}
                {c.status === 'conflito' ? (
                  <div className="space-y-1 mt-1">
                    <p style={{ color: muted }}>
                      Conflito: atual <strong>{c.atual}</strong>, documento{' '}
                      <strong>{c.documento}</strong>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="px-2 py-1 rounded font-semibold"
                        style={{ background: '#D4AF37', color: '#18213A' }}
                        onClick={() => aplicarCampo(c.campo, c.documento)}
                      >
                        Usar do documento
                      </button>
                      <button
                        type="button"
                        className="px-2 py-1 rounded"
                        style={{ border: `1px solid ${border}`, color: muted }}
                        onClick={() =>
                          setPainel((p) =>
                            p
                              ? {
                                  ...p,
                                  conflitos: p.conflitos.map((x) =>
                                    x.campo === c.campo
                                      ? { ...x, status: 'igual' }
                                      : x,
                                  ),
                                }
                              : p,
                          )
                        }
                      >
                        Manter atual
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      ) : null}

      {provasAtivas.length > 0 ? (
        <div
          className="rounded-xl p-3"
          style={{ background: cardBg, border: `1px solid ${border}` }}
        >
          <h4 className="text-xs font-semibold mb-2" style={{ color: ink }}>
            Provas a citar (IV / folha §05)
          </h4>
          <ol className="list-decimal pl-4 space-y-1 text-[11px]" style={{ color: muted }}>
            {provasAtivas.map((a) => {
              const tipo = (a.tipo_detectado || 'outro') as TipoAnexoPeticao
              return (
                <li key={a.id}>
                  {DESCRICAO_PROVA[tipo] || a.nome}
                </li>
              )
            })}
          </ol>
        </div>
      ) : null}
    </div>
  )
}

'use client'

/**
 * Tela cheia de um documento por id — reutiliza SeguroDefesoTelaResultado
 * quando for Seguro-Defeso; demais usam o editor com prévia.
 * Portal no body + 100dvh (igual Gerar peça) para o corpo das abas não colapsar.
 * TipTap / prévia / SD só entram via dynamic (fora do bundle da lista).
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { X } from 'lucide-react'
import { MarpleModalPortal } from '@/components/ui/MarpleModalPortal'
import { useEscapeKey } from '@/lib/use-escape-key'
import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'
import { tituloDocumentoSeguroDefeso } from '@/lib/seguro-defeso/nomes'
import {
  normalizarEstiloPeticao,
  type DadosAdvogadoPeticao,
  type EstiloPeticao,
} from '@/lib/peticao-export'
import { logDocsPerf, readDocsListReturnPath } from '@/lib/documentos-lista-url'
import type { Database, Json } from '@/lib/supabase/database.types'

function EditorSkeleton({ isLight }: { isLight: boolean }) {
  const bar = isLight ? '#E5E7EB' : '#2a2a28'
  const sheet = isLight ? '#F3F4F6' : '#1a1a16'
  const bg = isLight ? '#fff' : '#14120E'
  return (
    <div className="flex-1 min-h-0 flex flex-col w-full h-full p-3 sm:p-4 gap-3" data-testid="documento-skeleton">
      <div
        className="flex-shrink-0 flex items-center gap-2 px-3 py-2.5 rounded-xl"
        style={{ background: bg, border: `1px solid ${isLight ? '#E5E7EB' : 'rgba(255,255,255,0.08)'}` }}
      >
        <div className="h-4 w-40 rounded animate-pulse" style={{ background: bar }} />
        <div className="flex-1" />
        <div className="h-8 w-20 rounded-lg animate-pulse" style={{ background: bar }} />
        <div className="h-8 w-24 rounded-lg animate-pulse" style={{ background: bar }} />
      </div>
      <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-2 gap-3">
        <div
          className="rounded-xl p-4 space-y-3 min-h-[280px]"
          style={{ background: bg, border: `1px solid ${isLight ? '#E5E7EB' : 'rgba(255,255,255,0.08)'}` }}
        >
          <div className="h-3 w-1/3 rounded animate-pulse" style={{ background: bar }} />
          <div className="h-3 w-full rounded animate-pulse" style={{ background: bar }} />
          <div className="h-3 w-5/6 rounded animate-pulse" style={{ background: bar }} />
          <div className="h-3 w-2/3 rounded animate-pulse" style={{ background: bar }} />
          <div className="h-40 w-full rounded-lg animate-pulse mt-4" style={{ background: sheet }} />
        </div>
        <div
          className="rounded-xl hidden xl:block min-h-[280px] animate-pulse"
          style={{ background: sheet, border: '1px solid rgba(212,175,55,0.12)' }}
          aria-hidden
        />
      </div>
    </div>
  )
}

const PeticaoEditorComPreview = dynamic(
  () =>
    import('@/components/peticao/PeticaoEditorComPreview').then((m) => ({
      default: m.PeticaoEditorComPreview,
    })),
  { ssr: false, loading: () => <EditorSkeleton isLight={false} /> },
)

const SeguroDefesoTelaResultado = dynamic(
  () =>
    import('@/components/agentes/SeguroDefesoTelaResultado').then((m) => ({
      default: m.SeguroDefesoTelaResultado,
    })),
  { ssr: false, loading: () => <EditorSkeleton isLight={false} /> },
)

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type Props = {
  documentId: string
}

function formDataFromJson(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v == null) continue
    if (
      typeof v === 'string' ||
      typeof v === 'number' ||
      typeof v === 'boolean'
    ) {
      out[k] = String(v)
    }
  }
  return out
}

function strField(
  obj: Record<string, unknown>,
  ...keys: string[]
): string {
  for (const k of keys) {
    const v = obj[k]
    if (typeof v === 'string' && v.trim()) return v
    if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  }
  return ''
}

function advFromSnapshot(raw: Json | null | undefined): DadosAdvogadoPeticao | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const s = raw as Record<string, unknown>
  const name = strField(s, 'name', 'nome', 'nome_completo')
  if (!name && !strField(s, 'office_name', 'oab_number')) return null
  const officeIdRaw = s.office_id
  return {
    name: name || null,
    office_name: strField(s, 'office_name') || null,
    office_id: typeof officeIdRaw === 'string' ? officeIdRaw : null,
    oab_number: strField(s, 'oab_number', 'oab') || null,
    oab_uf: strField(s, 'oab_uf') || undefined,
    oab_sociedade: strField(s, 'oab_sociedade') || null,
    email: strField(s, 'email') || null,
    whatsapp: strField(s, 'whatsapp') || null,
    phone: strField(s, 'phone', 'telefone') || null,
    cidade: strField(s, 'cidade', 'city') || null,
    estado: strField(s, 'estado', 'state', 'uf') || null,
    logo_url: strField(s, 'logo_url') || null,
    banner_url: strField(s, 'banner_url') || null,
    signature_url: strField(s, 'signature_url') || null,
    cor_peticao: strField(s, 'cor_peticao') || null,
    estilo_peticao: strField(s, 'estilo_peticao') || 'moderno',
  }
}

function Shell({
  isLight,
  testId,
  children,
}: {
  isLight: boolean
  testId: string
  children: ReactNode
}) {
  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col"
      style={{
        background: isLight ? '#F3F4F6' : '#0a0a0a',
        width: '100vw',
        height: '100dvh',
        maxHeight: '100dvh',
      }}
      data-testid={testId}
    >
      {children}
    </div>
  )
}

export function DocumentoTelaCheia({ documentId }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [isLight, setIsLight] = useState(false)
  const [text, setText] = useState('')
  const [contentHtml, setContentHtml] = useState<string | null>(null)
  const [formData, setFormData] = useState<Record<string, string>>({})
  const [fileName, setFileName] = useState('Documento')
  const [agentType, setAgentType] = useState<string | null>(null)
  const [clientId, setClientId] = useState<string | null>(null)
  const [clientName, setClientName] = useState<string | null>(null)
  const [docId, setDocId] = useState<string | null>(documentId)
  const [estilo, setEstilo] = useState<EstiloPeticao>('moderno')
  const [adv, setAdv] = useState<DadosAdvogadoPeticao | null>(null)
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)

  const voltarLista = useCallback(() => {
    const ret = readDocsListReturnPath()
    if (ret && ret.startsWith('/documentos')) {
      router.push(ret)
      return
    }
    router.push('/documentos')
  }, [router])

  const tentarDeNovo = useCallback(() => {
    setReloadKey((k) => k + 1)
  }, [])

  useEscapeKey(true, voltarLista)

  useEffect(() => {
    const check = () =>
      setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  useEffect(() => {
    let cancel = false
    ;(async () => {
      const t0 = performance.now()
      setLoading(true)
      setErro(null)
      setText('')
      setFormData({})
      setUpdatedAt(null)
      setAgentType(null)
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser()
        if (cancel) return
        if (authError || !user) {
          setErro(
            'Sessão expirada ou sem permissão para abrir este documento. Entre de novo e tente outra vez.',
          )
          setLoading(false)
          return
        }

        const { data: doc, error } = await supabase
          .from('documents')
          .select(
            'id, title, content, content_html, form_data, agent_type, client_id, client_name, lawyer_snapshot, updated_at, created_at',
          )
          .eq('id', documentId)
          .maybeSingle()
        if (cancel) return
        if (error) {
          setErro(
            'Não foi possível carregar o documento. Verifique a conexão e tente de novo.',
          )
          setLoading(false)
          return
        }
        if (!doc) {
          setErro(
            'Documento não encontrado ou você não tem permissão para visualizá-lo.',
          )
          setLoading(false)
          return
        }
        logDocsPerf('rota /documentos/[id]', performance.now() - t0, 'payload ok')

        const fd = formDataFromJson(doc.form_data)
        const conteudo = String(doc.content || '')
        const htmlSalvo =
          typeof doc.content_html === 'string' && doc.content_html.trim()
            ? doc.content_html
            : String(fd._sd_html_peticao || '').trim() || null
        setDocId(doc.id)
        setText(conteudo)
        setContentHtml(htmlSalvo)
        setFormData(fd)
        setUpdatedAt(
          typeof doc.updated_at === 'string' && doc.updated_at
            ? doc.updated_at
            : typeof doc.created_at === 'string' && doc.created_at
              ? doc.created_at
              : null,
        )
        setAgentType(doc.agent_type || null)
        setClientId(doc.client_id || null)
        setClientName(doc.client_name || null)
        const titulo =
          String(doc.title || '').trim() ||
          (doc.agent_type === AGENT_SEGURO_DEFESO
            ? tituloDocumentoSeguroDefeso(
                String(doc.client_name || fd.nome || 'Cliente'),
              )
            : 'Documento')
        setFileName(titulo)

        const fromSnap = advFromSnapshot(doc.lawyer_snapshot)
        if (fromSnap) {
          setEstilo(normalizarEstiloPeticao(fromSnap.estilo_peticao))
          setAdv(fromSnap)
        }

        const { data: lawyerRaw } = await supabase
          .from('lawyers')
          .select('*')
          .eq('id', user.id)
          .maybeSingle()
        if (cancel) return

        const lawyer =
          lawyerRaw && typeof lawyerRaw === 'object'
            ? (lawyerRaw as Record<string, unknown>)
            : null
        let office: {
          nome?: string | null
          logo_url?: string | null
          email_intimacao?: string | null
          telefone?: string | null
          cidade?: string | null
          uf?: string | null
          oab_sociedade?: string | null
        } | null = null
        const officeId =
          typeof lawyer?.office_id === 'string'
            ? lawyer.office_id
            : fromSnap?.office_id || null
        if (officeId) {
          const { data: officeRow } = await supabase
            .from('offices')
            .select(
              'nome, logo_url, email_intimacao, telefone, cidade, uf, oab_sociedade',
            )
            .eq('id', officeId)
            .maybeSingle()
          office = officeRow
        }

        const estiloLive = normalizarEstiloPeticao(
          lawyer?.estilo_peticao ?? fromSnap?.estilo_peticao,
        )
        setEstilo(estiloLive)
        setAdv({
          name:
            strField(lawyer || {}, 'nome_completo', 'name') ||
            fromSnap?.name ||
            null,
          office_name:
            office?.nome ||
            strField(lawyer || {}, 'office_name') ||
            fromSnap?.office_name ||
            null,
          office_id: officeId,
          oab_number:
            strField(lawyer || {}, 'oab_number', 'oab') ||
            fromSnap?.oab_number ||
            null,
          oab_uf:
            typeof lawyer?.oab_uf === 'string'
              ? lawyer.oab_uf
              : fromSnap?.oab_uf,
          oab_sociedade:
            office?.oab_sociedade || fromSnap?.oab_sociedade || null,
          email:
            office?.email_intimacao ||
            strField(lawyer || {}, 'email') ||
            fromSnap?.email ||
            null,
          whatsapp:
            office?.telefone ||
            strField(lawyer || {}, 'whatsapp') ||
            fromSnap?.whatsapp ||
            null,
          phone:
            office?.telefone ||
            strField(lawyer || {}, 'phone') ||
            fromSnap?.phone ||
            null,
          cidade:
            office?.cidade ||
            strField(lawyer || {}, 'cidade') ||
            fromSnap?.cidade ||
            null,
          estado:
            office?.uf ||
            strField(lawyer || {}, 'estado') ||
            fromSnap?.estado ||
            null,
          logo_url:
            String(
              office?.logo_url ||
                lawyer?.logo_url ||
                fromSnap?.logo_url ||
                '',
            ).trim() || null,
          banner_url:
            strField(lawyer || {}, 'banner_url') ||
            fromSnap?.banner_url ||
            null,
          signature_url:
            strField(lawyer || {}, 'signature_url') ||
            fromSnap?.signature_url ||
            null,
          cor_peticao:
            strField(lawyer || {}, 'cor_peticao') ||
            fromSnap?.cor_peticao ||
            null,
          estilo_peticao: estiloLive,
        })
      } catch {
        if (!cancel) {
          setErro(
            'Falha ao carregar o documento. Tente de novo em instantes.',
          )
        }
      } finally {
        if (!cancel) setLoading(false)
      }
    })()
    return () => {
      cancel = true
    }
  }, [documentId, reloadKey])

  const ehSd = agentType === AGENT_SEGURO_DEFESO
  const bg = isLight ? '#F3F4F6' : '#0a0a0a'

  let corpo: ReactNode
  if (loading) {
    corpo = (
      <Shell isLight={isLight} testId="documento-tela-cheia-loading">
        <header
          className="flex-shrink-0 flex items-center gap-2 px-4 py-2.5 border-b"
          style={{
            background: isLight ? '#fff' : '#111',
            borderColor: isLight ? '#E5E7EB' : 'rgba(255,255,255,0.1)',
          }}
        >
          <div
            className="h-4 w-48 rounded animate-pulse"
            style={{ background: isLight ? '#E5E7EB' : '#2a2a28' }}
          />
          <div className="flex-1" />
          <button
            type="button"
            onClick={voltarLista}
            className="px-3 py-2 rounded-xl text-xs font-medium"
            style={{
              border: isLight
                ? '1px solid #E5E7EB'
                : '1px solid rgba(255,255,255,0.1)',
              color: isLight ? '#6B7280' : '#9CA3AF',
            }}
          >
            Voltar
          </button>
        </header>
        <EditorSkeleton isLight={isLight} />
      </Shell>
    )
  } else if (erro) {
    corpo = (
      <Shell isLight={isLight} testId="documento-tela-cheia-erro">
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-4 p-6">
          <p
            className="text-sm text-center max-w-md"
            style={{ color: '#EF4444' }}
          >
            {erro}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={tentarDeNovo}
              className="px-4 py-2 rounded-xl text-sm font-bold"
              style={{ background: '#D4AF37', color: '#18213A' }}
            >
              Tentar de novo
            </button>
            <button
              type="button"
              onClick={voltarLista}
              className="px-4 py-2 rounded-xl text-sm font-medium"
              style={{
                border: isLight
                  ? '1px solid #E5E7EB'
                  : '1px solid rgba(255,255,255,0.15)',
                color: isLight ? '#374151' : '#D1D5DB',
              }}
            >
              Voltar
            </button>
          </div>
        </div>
      </Shell>
    )
  } else if (ehSd) {
    corpo = (
      <Shell isLight={isLight} testId="documento-tela-cheia-sd">
        <div className="flex-1 min-h-0 flex flex-col w-full h-full">
          <SeguroDefesoTelaResultado
            text={text}
            onChange={setText}
            formData={formData}
            onFormDataChange={setFormData}
            estilo={estilo}
            adv={adv}
            isLight={isLight}
            clientId={clientId}
            clientName={clientName || formData.nome || null}
            fileName={fileName}
            onFileNameChange={setFileName}
            documentId={docId}
            onDocumentIdChange={setDocId}
            updatedAt={updatedAt}
            onVoltarFormulario={voltarLista}
            onFechar={voltarLista}
            onGerarDeNovo={voltarLista}
            voltarLabel="Voltar"
          />
        </div>
      </Shell>
    )
  } else {
    corpo = (
      <Shell isLight={isLight} testId="documento-tela-cheia">
        <header
          className="flex-shrink-0 flex items-center gap-2 px-4 py-2.5 border-b"
          style={{
            background: isLight ? '#fff' : '#111',
            borderColor: isLight ? '#E5E7EB' : 'rgba(255,255,255,0.1)',
          }}
        >
          <h1
            className="flex-1 min-w-0 text-sm font-bold truncate"
            style={{ color: isLight ? '#111' : '#F5F5F5' }}
          >
            {fileName}
          </h1>
          <button
            type="button"
            onClick={voltarLista}
            className="px-4 rounded-xl text-[15px] font-medium inline-flex items-center justify-center"
            style={{
              minHeight: 44,
              border: isLight
                ? '1px solid #E5E7EB'
                : '1px solid rgba(255,255,255,0.1)',
              color: isLight ? '#6B7280' : '#9CA3AF',
            }}
          >
            Voltar
          </button>
          <button
            type="button"
            onClick={voltarLista}
            aria-label="Fechar"
            className="inline-flex items-center justify-center rounded-lg"
            style={{
              minHeight: 44,
              minWidth: 44,
              color: isLight ? '#6B7280' : '#9CA3AF',
            }}
          >
            <X size={18} />
          </button>
        </header>
        <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-4">
          {(text || '').trim() ? (
            <>
              {/* Banner de completar é renderizado também dentro do editor. */}
              <PeticaoEditorComPreview
                text={text}
                onChange={setText}
                fileName={fileName}
                onFileNameChange={setFileName}
                estilo={estilo}
                editable
                isLight={isLight}
                adv={adv}
                agentType={agentType}
                clientId={clientId}
                clientName={clientName}
                documentId={docId}
                layoutMode="split"
                formData={Object.keys(formData).length ? formData : null}
                onFormDataChange={setFormData}
                contentHtml={contentHtml}
                autoAvaliar={false}
                onSaved={({ title, content }) => {
                  setFileName(title)
                  setText(content)
                }}
              />
            </>
          ) : (
            <div
              className="rounded-xl p-6 max-w-lg mx-auto space-y-2"
              style={{
                background: isLight ? '#fff' : '#14120E',
                border: `1px solid ${isLight ? '#E5E7EB' : 'rgba(255,255,255,0.1)'}`,
              }}
            >
              <p
                className="text-sm font-semibold"
                style={{ color: isLight ? '#111' : '#F5F5F5' }}
              >
                Este documento não tem texto salvo
              </p>
              <p
                className="text-sm"
                style={{ color: isLight ? '#6B7280' : '#9CA3AF' }}
              >
                O registro existe, mas o conteúdo da petição está vazio no banco.
                Gere a peça de novo ou abra outro documento.
              </p>
              <button
                type="button"
                onClick={voltarLista}
                className="mt-2 px-4 py-2 rounded-xl text-sm font-bold"
                style={{ background: '#D4AF37', color: '#18213A' }}
              >
                Voltar à lista
              </button>
            </div>
          )}
        </div>
      </Shell>
    )
  }

  return (
    <MarpleModalPortal open={true}>
      <div style={{ background: bg }}>{corpo}</div>
    </MarpleModalPortal>
  )
}

'use client'

/**
 * Tela cheia de um documento por id — reutiliza SeguroDefesoTelaResultado
 * quando for Seguro-Defeso; demais usam o editor com prévia.
 */

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { Loader2, X } from 'lucide-react'
import { SeguroDefesoTelaResultado } from '@/components/agentes/SeguroDefesoTelaResultado'
import { PeticaoEditorComPreview } from '@/components/peticao/PeticaoEditorComPreview'
import { useEscapeKey } from '@/lib/use-escape-key'
import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'
import { tituloDocumentoSeguroDefeso } from '@/lib/seguro-defeso/nomes'
import {
  normalizarEstiloPeticao,
  type DadosAdvogadoPeticao,
  type EstiloPeticao,
} from '@/lib/peticao-export'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type Props = {
  documentId: string
}

function formDataFromJson(
  raw: unknown,
): Record<string, string> {
  const out: Record<string, string> = {}
  if (!raw || typeof raw !== 'object') return out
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

export function DocumentoTelaCheia({ documentId }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [isLight, setIsLight] = useState(false)
  const [text, setText] = useState('')
  const [formData, setFormData] = useState<Record<string, string>>({})
  const [fileName, setFileName] = useState('Documento')
  const [agentType, setAgentType] = useState<string | null>(null)
  const [clientId, setClientId] = useState<string | null>(null)
  const [clientName, setClientName] = useState<string | null>(null)
  const [docId, setDocId] = useState<string | null>(documentId)
  const [estilo, setEstilo] = useState<EstiloPeticao>('moderno')
  const [adv, setAdv] = useState<DadosAdvogadoPeticao | null>(null)

  const voltarLista = useCallback(() => {
    router.push('/documentos')
  }, [router])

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
    let cancel = false
    ;(async () => {
      setLoading(true)
      setErro(null)
      try {
        const { data: doc, error } = await supabase
          .from('documents')
          .select(
            'id, title, content, form_data, agent_type, client_id, client_name',
          )
          .eq('id', documentId)
          .maybeSingle()
        if (cancel) return
        if (error || !doc) {
          setErro('Documento não encontrado.')
          setLoading(false)
          return
        }
        const fd = formDataFromJson(doc.form_data)
        setDocId(doc.id)
        setText(String(doc.content || ''))
        setFormData(fd)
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

        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (user && !cancel) {
          const { data: lawyerRaw } = await supabase
            .from('lawyers')
            .select('*')
            .eq('id', user.id)
            .maybeSingle()
          const lawyer = lawyerRaw as Record<string, unknown> | null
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
            typeof lawyer?.office_id === 'string' ? lawyer.office_id : null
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
          setEstilo(normalizarEstiloPeticao(undefined))
          setAdv({
            name: String(
              lawyer?.nome_completo || lawyer?.name || '',
            ),
            office_name: office?.nome || String(lawyer?.office_name || ''),
            office_id: officeId,
            oab_number: String(lawyer?.oab_number || lawyer?.oab || ''),
            oab_uf:
              typeof lawyer?.oab_uf === 'string' ? lawyer.oab_uf : undefined,
            oab_sociedade: office?.oab_sociedade || null,
            email: office?.email_intimacao || String(lawyer?.email || ''),
            whatsapp: office?.telefone || String(lawyer?.whatsapp || ''),
            phone: office?.telefone || String(lawyer?.phone || ''),
            cidade: office?.cidade || String(lawyer?.cidade || ''),
            estado: office?.uf || String(lawyer?.estado || ''),
            logo_url:
              String(office?.logo_url || lawyer?.logo_url || '').trim() ||
              null,
            estilo_peticao: 'moderno',
          })
        }
      } catch {
        if (!cancel) setErro('Falha ao carregar o documento.')
      } finally {
        if (!cancel) setLoading(false)
      }
    })()
    return () => {
      cancel = true
    }
  }, [documentId])

  const ehSd = agentType === AGENT_SEGURO_DEFESO

  if (loading) {
    return (
      <div
        className="fixed inset-0 z-[200] flex items-center justify-center"
        style={{ background: '#0a0a0a' }}
      >
        <Loader2 className="animate-spin" size={28} color="#D4AF37" />
      </div>
    )
  }

  if (erro) {
    return (
      <div
        className="fixed inset-0 z-[200] flex flex-col items-center justify-center gap-4 p-6"
        style={{ background: '#0a0a0a' }}
      >
        <p className="text-sm" style={{ color: '#EF4444' }}>
          {erro}
        </p>
        <button
          type="button"
          onClick={voltarLista}
          className="px-4 py-2 rounded-xl text-sm font-bold"
          style={{ background: '#D4AF37', color: '#18213A' }}
        >
          Voltar à lista
        </button>
      </div>
    )
  }

  if (ehSd) {
    return (
      <div
        className="fixed inset-0 z-[200] flex flex-col"
        style={{ background: isLight ? '#F3F4F6' : '#0a0a0a' }}
        data-testid="documento-tela-cheia-sd"
      >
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
          onVoltarFormulario={voltarLista}
          onFechar={voltarLista}
          onGerarDeNovo={voltarLista}
          voltarLabel="Voltar"
        />
      </div>
    )
  }

  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col"
      style={{ background: isLight ? '#F3F4F6' : '#0a0a0a' }}
      data-testid="documento-tela-cheia"
    >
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
        <button
          type="button"
          onClick={voltarLista}
          aria-label="Fechar"
          className="p-2 rounded-lg"
          style={{ color: isLight ? '#6B7280' : '#9CA3AF' }}
        >
          <X size={18} />
        </button>
      </header>
      <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-4">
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
          onSaved={({ title, content }) => {
            setFileName(title)
            setText(content)
          }}
        />
      </div>
    </div>
  )
}

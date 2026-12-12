'use client'

import { useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { MessageCircle, Loader2 } from 'lucide-react'
import { telefoneParaWaMe } from '@/lib/aprovacao-cliente'
import type { Database } from '@/lib/supabase/database.types'

type Props = {
  pendingDocs: string[]
  /** Preferir `whatsapp`, senão `phone` do cliente. */
  phone?: string | null
  clientName?: string | null
  /** Se informado, tenta Cloud API (template) antes do fallback wa.me. */
  clientId?: string | null
  linkPortal?: string | null
}

export function montarMensagemDocsPendentes(
  clientName: string | null | undefined,
  pendingDocs: string[],
): string {
  const nome = clientName?.trim() || 'cliente'
  const lista = pendingDocs.map((d) => `- ${d}`).join('\n')
  return (
    `Olá, ${nome}. Para darmos andamento ao seu caso, ainda precisamos dos seguintes documentos:\n` +
    `${lista}\n` +
    `Poderia nos enviar, por favor?`
  )
}

/**
 * Solicita documentos via WhatsApp.
 * Com Cloud API configurada + opt-in: envia template oficial.
 * Senão: abre wa.me (fallback legado).
 */
export function SolicitarDocsWhatsApp({
  pendingDocs,
  phone,
  clientName,
  clientId,
  linkPortal,
}: Props) {
  const [enviando, setEnviando] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)

  if (!pendingDocs.length) return null

  const digits = telefoneParaWaMe(phone)
  const disabled = !digits
  const mensagem = montarMensagemDocsPendentes(clientName, pendingDocs)
  const href = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(mensagem)}`
    : undefined

  async function enviarOficial() {
    if (!clientId || enviando) return
    setEnviando(true)
    setFeedback(null)
    try {
      const supabase = createBrowserClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      )
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token
      const res = await fetch('/api/whatsapp/enviar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          client_id: clientId,
          template_id: 'documentos_pendentes',
          lista_docs: pendingDocs.join(', '),
          link_portal: linkPortal || undefined,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (res.status === 503 || body.error === 'desligado') {
        // Feature off → fallback wa.me
        if (href) window.open(href, '_blank', 'noopener,noreferrer')
        return
      }
      if (!res.ok) {
        setFeedback(
          typeof body.message === 'string'
            ? body.message
            : 'Não foi possível enviar. Verifique opt-in e limite.',
        )
        return
      }
      setFeedback('Template enviado via WhatsApp oficial.')
    } catch {
      setFeedback('Falha de rede. Tente o link wa.me.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="mt-3">
      {disabled ? (
        <button
          type="button"
          disabled
          title="Cadastre o telefone do cliente para solicitar via WhatsApp"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium opacity-50 cursor-not-allowed"
          style={{ border: '1px solid rgba(255,255,255,0.1)', color: '#888' }}
        >
          <MessageCircle size={13} /> Solicitar via WhatsApp
        </button>
      ) : clientId ? (
        <button
          type="button"
          disabled={enviando}
          onClick={() => void enviarOficial()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors hover:bg-white/5 disabled:opacity-60"
          style={{ border: '1px solid rgba(37,211,102,0.35)', color: '#25D366' }}
        >
          {enviando ? <Loader2 size={13} className="animate-spin" /> : <MessageCircle size={13} />}
          Solicitar via WhatsApp
        </button>
      ) : (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors hover:bg-white/5"
          style={{ border: '1px solid rgba(37,211,102,0.35)', color: '#25D366' }}
        >
          <MessageCircle size={13} /> Solicitar via WhatsApp
        </a>
      )}
      {disabled && (
        <p className="text-[10px] mt-1.5" style={{ color: '#888' }}>
          Cadastre o telefone do cliente para solicitar via WhatsApp
        </p>
      )}
      {feedback && (
        <p className="text-[10px] mt-1.5" style={{ color: '#888' }}>
          {feedback}
        </p>
      )}
    </div>
  )
}

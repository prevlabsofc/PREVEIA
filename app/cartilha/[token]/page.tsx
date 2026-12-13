'use client'

import { use, useCallback, useEffect, useState } from 'react'
import { Download, Loader2, ScrollText } from 'lucide-react'

type Estado =
  | { fase: 'carregando' }
  | { fase: 'erro'; msg: string }
  | {
      fase: 'ok'
      titulo: string
      corpo: string
      arquivoUrl: string | null
      expira_em: string
    }

export default function CartilhaPublicaPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = use(params)
  const [estado, setEstado] = useState<Estado>({ fase: 'carregando' })

  const carregar = useCallback(async (t: string) => {
    setEstado({ fase: 'carregando' })
    try {
      const res = await fetch(`/api/cartilha/${encodeURIComponent(t)}`, {
        cache: 'no-store',
      })
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
      if (res.status === 410) {
        setEstado({ fase: 'erro', msg: 'Este link expirou (validade de 30 dias).' })
        return
      }
      if (!res.ok) {
        setEstado({
          fase: 'erro',
          msg: 'Cartilha não encontrada ou indisponível.',
        })
        return
      }
      setEstado({
        fase: 'ok',
        titulo: String(data.titulo || 'Cartilha'),
        corpo: String(data.corpo || 'Conteúdo em preparação'),
        arquivoUrl: data.arquivoUrl ? String(data.arquivoUrl) : null,
        expira_em: String(data.expira_em || ''),
      })
    } catch {
      setEstado({ fase: 'erro', msg: 'Falha ao carregar a cartilha.' })
    }
  }, [])

  useEffect(() => {
    void carregar(token)
  }, [token, carregar])

  return (
    <div
      className="min-h-dvh px-4 py-10 flex justify-center"
      style={{
        background:
          'radial-gradient(ellipse at top, rgba(212,175,55,0.12), transparent 55%), #0a0a0a',
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl p-6 sm:p-8"
        style={{
          background: 'rgba(20,20,20,0.92)',
          border: '1px solid rgba(212,175,55,0.25)',
          boxShadow: '0 20px 60px rgba(0,0,0,0.45)',
        }}
      >
        {estado.fase === 'carregando' ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-[#D4AF37]" />
          </div>
        ) : null}

        {estado.fase === 'erro' ? (
          <div className="text-center space-y-3 py-8">
            <ScrollText className="w-10 h-10 mx-auto text-[#D4AF37]/opacity-70" />
            <p className="text-white font-semibold">{estado.msg}</p>
          </div>
        ) : null}

        {estado.fase === 'ok' ? (
          <div className="space-y-4">
            <p className="text-xs uppercase tracking-wide text-[#D4AF37]/font-semibold">
              Cartilha
            </p>
            <h1 className="text-xl sm:text-2xl font-semibold text-white leading-snug">
              {estado.titulo}
            </h1>
            <p className="text-sm text-neutral-400 whitespace-pre-wrap leading-relaxed">
              {estado.corpo}
            </p>
            {estado.arquivoUrl ? (
              <a
                href={estado.arquivoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
                style={{
                  background: 'linear-gradient(90deg,#D4AF37,#F0D060)',
                  color: '#1a1200',
                }}
              >
                <Download size={16} /> Baixar PDF
              </a>
            ) : (
              <p className="text-xs text-neutral-500">
                PDF ainda não disponível — conteúdo em preparação.
              </p>
            )}
            {estado.expira_em ? (
              <p className="text-[11px] text-neutral-600 pt-2">
                Link válido até{' '}
                {new Date(estado.expira_em).toLocaleDateString('pt-BR')}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

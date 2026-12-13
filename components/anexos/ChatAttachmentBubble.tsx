'use client'

import { useState } from 'react'
import { Download, ExternalLink, FileSpreadsheet, FileText, File, X } from 'lucide-react'
import { formatarTamanho, type AnexoMeta } from '@/lib/anexos/types'
import { reportarAcessoDocumentoSensivel } from '@/lib/lgpd/reportar-acesso'

type Props = {
  attachments: AnexoMeta[]
  isLight?: boolean
  clientId?: string | null
}

function IconeDoc({ kind }: { kind: AnexoMeta['kind'] }) {
  if (kind === 'xlsx' || kind === 'xls' || kind === 'csv')
    return <FileSpreadsheet size={22} color="#D4AF37" />
  if (kind === 'pdf' || kind === 'doc' || kind === 'docx' || kind === 'txt')
    return <FileText size={22} color="#D4AF37" />
  return <File size={22} color="#D4AF37" />
}

export function ChatAttachmentBubble({ attachments, isLight, clientId }: Props) {
  const [lightbox, setLightbox] = useState<string | null>(null)
  if (!attachments?.length) return null

  const muted = isLight ? '#555' : '#999'
  const cardBg = isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.05)'
  const border = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)'

  return (
    <>
      <div className="flex flex-col gap-2 mt-1.5">
        {attachments.map((a) => {
          if (a.kind === 'image' && (a.url || a.previewUrl)) {
            const src = a.url || a.previewUrl || ''
            return (
              <button
                key={a.id || a.path}
                type="button"
                onClick={() => {
                  setLightbox(src)
                  reportarAcessoDocumentoSensivel({
                    nomeArquivo: a.name,
                    storagePath: a.path,
                    clientId,
                    acao: 'visualizacao',
                  })
                }}
                className="block rounded-xl overflow-hidden text-left max-w-[260px]"
                style={{ border: `1px solid ${border}` }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={a.name} className="w-full max-h-48 object-cover" />
              </button>
            )
          }
          return (
            <div
              key={a.id || a.path}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl max-w-[280px]"
              style={{ background: cardBg, border: `1px solid ${border}` }}
            >
              <IconeDoc kind={a.kind} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium truncate">{a.name}</p>
                <p className="text-[10px]" style={{ color: muted }}>
                  {formatarTamanho(a.size)}
                </p>
              </div>
              {a.url && (
                <div className="flex items-center gap-1 flex-shrink-0">
                  <a
                    href={a.url}
                    target="_blank"
                    rel="noreferrer"
                    title="Abrir"
                    className="w-8 h-8 rounded-lg flex items-center justify-center"
                    style={{ color: '#D4AF37' }}
                    onClick={() =>
                      reportarAcessoDocumentoSensivel({
                        nomeArquivo: a.name,
                        storagePath: a.path,
                        clientId,
                        acao: 'visualizacao',
                      })
                    }
                  >
                    <ExternalLink size={14} />
                  </a>
                  <a
                    href={a.url}
                    download={a.name}
                    title="Baixar"
                    className="w-8 h-8 rounded-lg flex items-center justify-center"
                    style={{ color: '#D4AF37' }}
                    onClick={() =>
                      reportarAcessoDocumentoSensivel({
                        nomeArquivo: a.name,
                        storagePath: a.path,
                        clientId,
                        acao: 'download',
                      })
                    }
                  >
                    <Download size={14} />
                  </a>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {lightbox && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.85)' }}
          onClick={() => setLightbox(null)}
          role="dialog"
          aria-modal
        >
          <button
            type="button"
            aria-label="Fechar"
            className="absolute top-4 right-4 w-10 h-10 rounded-full flex items-center justify-center"
            style={{ background: 'rgba(255,255,255,0.1)', color: '#fff' }}
            onClick={() => setLightbox(null)}
          >
            <X size={20} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightbox}
            alt="Anexo"
            className="max-w-full max-h-[90vh] rounded-lg object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  )
}

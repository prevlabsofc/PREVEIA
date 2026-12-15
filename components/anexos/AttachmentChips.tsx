'use client'

import {
  FileSpreadsheet,
  FileText,
  File,
  Image as ImageIcon,
  Loader2,
  X,
} from 'lucide-react'
import {
  formatarTamanho,
  type AnexoKind,
  type PendingAttachment,
} from '@/lib/anexos/types'

function Icone({ kind }: { kind: AnexoKind }) {
  if (kind === 'image') return <ImageIcon size={16} color="#D4AF37" />
  if (kind === 'pdf' || kind === 'doc' || kind === 'docx' || kind === 'txt')
    return <FileText size={16} color="#D4AF37" />
  if (kind === 'xlsx' || kind === 'xls' || kind === 'csv')
    return <FileSpreadsheet size={16} color="#D4AF37" />
  return <File size={16} color="#D4AF37" />
}

type Props = {
  items: PendingAttachment[]
  onRemove: (localId: string) => void
  isLight?: boolean
  /** Ex.: "7/10" */
  contador?: string | null
}

export function AttachmentChips({ items, onRemove, isLight, contador }: Props) {
  if (!items.length) return null
  const border = isLight ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.1)'
  const bg = isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)'
  const text = isLight ? '#1E1E1E' : '#ddd'
  const muted = isLight ? '#666' : '#888'

  return (
    <div className="mb-2">
      {contador ? (
        <p className="text-[10px] mb-1 font-medium" style={{ color: muted }}>
          Anexos {contador}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
      {items.map((a) => (
        <div
          key={a.localId}
          className="relative flex items-center gap-2 pl-2 pr-1 py-1.5 rounded-xl max-w-[240px]"
          style={{
            background: a.status === 'error' ? 'rgba(239,68,68,0.1)' : bg,
            border: `1px solid ${a.status === 'error' ? 'rgba(239,68,68,0.4)' : border}`,
          }}
          title={a.error || a.name}
        >
          {a.previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={a.previewUrl}
              alt=""
              className="w-9 h-9 rounded-lg object-cover flex-shrink-0"
            />
          ) : (
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ background: 'rgba(212,175,55,0.12)' }}
            >
              <Icone kind={a.kind} />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium truncate" style={{ color: text }}>
              {a.name}
            </p>
            <p className="text-[10px]" style={{ color: a.status === 'error' ? '#F87171' : muted }}>
              {a.status === 'error'
                ? a.error || 'Erro'
                : a.status === 'uploading'
                  ? `${a.progress}%`
                  : formatarTamanho(a.size)}
            </p>
            {a.status === 'uploading' && (
              <div
                className="mt-1 h-1 rounded-full overflow-hidden"
                style={{ background: 'rgba(212,175,55,0.15)' }}
              >
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${a.progress}%`, background: '#D4AF37' }}
                />
              </div>
            )}
          </div>
          {a.status === 'uploading' ? (
            <Loader2 size={14} className="animate-spin flex-shrink-0 mr-1" color="#D4AF37" />
          ) : (
            <button
              type="button"
              aria-label={`Remover ${a.name}`}
              onClick={() => onRemove(a.localId)}
              className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 hover:bg-black/10"
              style={{ color: muted }}
            >
              <X size={14} />
            </button>
          )}
        </div>
      ))}
      </div>
    </div>
  )
}

'use client'

import { Check, CheckCheck, RotateCcw, X } from 'lucide-react'
import type { OpAplicadaLocal } from '@/lib/editor/paragrafo-ops'

type Props = {
  ops: OpAplicadaLocal[]
  disabled?: boolean
  isLight?: boolean
  onAceitarTudo: () => void
  onDesfazerTudo: () => void
  onAceitarOp: (opId: string) => void
  onRecusarOp: (opId: string) => void
  onFocarOp?: (opId: string) => void
}

/**
 * Barra final: Aceitar tudo / Desfazer tudo + aceitar/recusar por trecho.
 * Nada é persistido antes de Aceitar.
 */
export function BarraAceiteEdicao({
  ops,
  disabled = false,
  isLight = false,
  onAceitarTudo,
  onDesfazerTudo,
  onAceitarOp,
  onRecusarOp,
  onFocarOp,
}: Props) {
  const pendentes = ops.filter((o) => o.status === 'pendente')
  const aguardando = ops.filter(
    (o) =>
      o.status === 'aguardando_formatacao' ||
      o.status === 'aguardando_clausula',
  )
  if (!ops.length) return null

  const border = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.1)'
  const bg = isLight ? '#fff' : '#12141a'

  return (
    <div
      className="rounded-xl border p-3 space-y-2"
      style={{ borderColor: border, background: bg }}
      role="region"
      aria-label="Aceitar ou desfazer alterações"
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled || pendentes.length === 0}
          onClick={onAceitarTudo}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-40"
          style={{ background: '#D4AF37', color: '#18213A' }}
        >
          <CheckCheck size={14} />
          Aceitar tudo
          {pendentes.length > 0 ? ` (${pendentes.length})` : ''}
        </button>
        <button
          type="button"
          disabled={disabled || (pendentes.length === 0 && ops.every((o) => o.status === 'recusada'))}
          onClick={onDesfazerTudo}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-40"
          style={{
            border: `1px solid ${border}`,
            color: isLight ? '#333' : '#ddd',
          }}
        >
          <RotateCcw size={14} />
          Desfazer tudo
        </button>
      </div>

      {aguardando.length > 0 ? (
        <p className="text-[11px]" style={{ color: '#F59E0B' }}>
          {aguardando.length} alteração(ões) aguardando confirmação
          (formatação ou cláusula jurídica).
        </p>
      ) : null}

      <ul className="space-y-1.5 max-h-40 overflow-y-auto">
        {ops.map((o) => (
          <li
            key={o.opId}
            className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-[11px]"
            style={{
              background:
                o.status === 'pendente'
                  ? 'rgba(250,204,21,0.12)'
                  : o.status === 'aceita'
                    ? 'rgba(34,197,94,0.1)'
                    : o.status === 'recusada'
                      ? 'rgba(239,68,68,0.08)'
                      : 'rgba(245,158,11,0.1)',
            }}
          >
            <button
              type="button"
              className="flex-1 text-left min-w-0"
              onClick={() => onFocarOp?.(o.opId)}
            >
              <span className="font-semibold block truncate">
                {o.titulo || `${o.op} · ${o.id}`}
              </span>
              <span className="opacity-70 block truncate">
                {o.status === 'pendente' && 'Prévia — aguarda aceite'}
                {o.status === 'aceita' && 'Aceita'}
                {o.status === 'recusada' && 'Recusada'}
                {o.status === 'aguardando_formatacao' &&
                  'Confirmar formatação'}
                {o.status === 'aguardando_clausula' &&
                  'Confirmar cláusula jurídica'}
                {o.status === 'streaming' && 'Recebendo…'}
              </span>
            </button>
            {o.status === 'pendente' ? (
              <span className="flex gap-1 shrink-0">
                <button
                  type="button"
                  title="Aceitar trecho"
                  disabled={disabled}
                  onClick={() => onAceitarOp(o.opId)}
                  className="p-1 rounded-md"
                  style={{ background: 'rgba(34,197,94,0.2)', color: '#166534' }}
                >
                  <Check size={12} />
                </button>
                <button
                  type="button"
                  title="Recusar trecho"
                  disabled={disabled}
                  onClick={() => onRecusarOp(o.opId)}
                  className="p-1 rounded-md"
                  style={{ background: 'rgba(239,68,68,0.15)', color: '#991b1b' }}
                >
                  <X size={12} />
                </button>
              </span>
            ) : null}
          </li>
        ))}
      </ul>

      <p className="text-[10px]" style={{ color: '#888' }}>
        Nada é salvo no servidor antes de Aceitar. O .docx final aplica as
        mesmas operações no arquivo original (não na prévia).
      </p>
    </div>
  )
}

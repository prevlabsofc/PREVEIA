'use client'

/**
 * Banner "N campos para completar" em /documentos/[id].
 * Lista clicável que rola até cada caixa na prévia/editor.
 */

import { listarCamposCompletar, type CampoCompletar } from '@/lib/peticao/completar'

type Props = {
  /** Texto HTML ou plain da petição + folha. */
  texto: string
  className?: string
}

function rolarAte(id: string) {
  if (typeof document === 'undefined') return
  const el =
    document.getElementById(`completar-${id}`) ||
    document.querySelector(`[data-completar="${id}"]`)
  if (el && 'scrollIntoView' in el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    if (el instanceof HTMLElement) {
      el.style.outline = '2px solid #CA8A04'
      window.setTimeout(() => {
        el.style.outline = ''
      }, 1600)
    }
  }
}

export function BannerCamposCompletar({ texto, className }: Props) {
  const campos: CampoCompletar[] = listarCamposCompletar(texto)
  if (!campos.length) return null

  const n = campos.length
  return (
    <div
      className={className}
      role="status"
      data-testid="banner-campos-completar"
      style={{
        background: 'rgba(254, 249, 195, 0.95)',
        border: '1px solid #CA8A04',
        borderRadius: 10,
        padding: '10px 14px',
        color: '#713F12',
      }}
    >
      <p className="text-[13px] font-semibold m-0 mb-1.5">
        {n} {n === 1 ? 'campo' : 'campos'} para completar
      </p>
      <ul className="m-0 pl-4 flex flex-col gap-0.5">
        {campos.map((c) => (
          <li key={c.id} className="text-[12px]">
            <button
              type="button"
              className="underline underline-offset-2 hover:opacity-80 text-left"
              style={{ color: '#854D0E', background: 'none', border: 0, padding: 0, cursor: 'pointer' }}
              onClick={() => rolarAte(c.id)}
            >
              {c.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

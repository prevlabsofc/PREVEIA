/**
 * Toast DOM leve (sem dependência) — substitui alert() no dashboard.
 */

export type ToastTipo = 'ok' | 'aviso' | 'erro'

const TOAST_ID = 'marple-toast-sistema'

export function showToast(msg: string, tipo: ToastTipo = 'aviso'): void {
  if (typeof document === 'undefined') return
  const texto = String(msg || '').trim() || 'Algo deu errado.'
  if (tipo === 'erro') {
    void import('@/lib/analytics/client')
      .then(({ trackEvent }) => {
        trackEvent('erro_exibido', { fonte: 'toast' })
      })
      .catch(() => {})
  }
  const existing = document.getElementById(TOAST_ID)
  if (existing) existing.remove()

  const toast = document.createElement('div')
  toast.id = TOAST_ID
  toast.setAttribute('role', 'status')
  toast.textContent = texto
  applyToastStyle(toast, tipo, false)
  document.body.appendChild(toast)
  window.setTimeout(() => toast.remove(), 4500)
}

/** Toast com link clicável (ex.: Abrir em Meus documentos). */
export function showToastComLink(opts: {
  msg: string
  linkLabel: string
  href: string
  tipo?: ToastTipo
}): void {
  if (typeof document === 'undefined') return
  const existing = document.getElementById(TOAST_ID)
  if (existing) existing.remove()

  const toast = document.createElement('div')
  toast.id = TOAST_ID
  toast.setAttribute('role', 'status')

  const span = document.createElement('span')
  span.textContent = String(opts.msg || '').trim() || 'Salvo.'
  toast.appendChild(span)

  const sep = document.createElement('span')
  sep.textContent = ' · '
  sep.style.opacity = '0.85'
  toast.appendChild(sep)

  const a = document.createElement('a')
  a.href = opts.href
  a.textContent = opts.linkLabel
  a.style.cssText = 'color:#fff;text-decoration:underline;font-weight:700;cursor:pointer;'
  a.addEventListener('click', (e) => {
    e.preventDefault()
    window.location.href = opts.href
  })
  toast.appendChild(a)

  applyToastStyle(toast, opts.tipo || 'ok', true)
  document.body.appendChild(toast)
  window.setTimeout(() => toast.remove(), 6000)
}

function applyToastStyle(
  toast: HTMLDivElement,
  tipo: ToastTipo,
  interactive: boolean,
): void {
  const bg =
    tipo === 'ok'
      ? 'rgba(34,197,94,0.95)'
      : tipo === 'erro'
        ? 'rgba(239,68,68,0.95)'
        : 'rgba(28,25,20,0.96)'
  const border =
    tipo === 'ok'
      ? 'rgba(34,197,94,0.5)'
      : tipo === 'erro'
        ? 'rgba(239,68,68,0.5)'
        : 'rgba(212,175,55,0.45)'

  const mobile =
    typeof window !== 'undefined' &&
    window.matchMedia('(max-width: 767px)').matches
  const bottom = mobile
    ? 'calc(var(--marple-bottom-nav-space, 5.5rem) + env(safe-area-inset-bottom, 0px) + 8px)'
    : '24px'

  toast.style.cssText = [
    'position:fixed',
    `bottom:${bottom}`,
    'left:50%',
    'transform:translateX(-50%)',
    'z-index:99999',
    'max-width:min(440px,92vw)',
    'padding:12px 18px',
    'border-radius:14px',
    `background:${bg}`,
    `border:1px solid ${border}`,
    'color:#fff',
    'font-size:13px',
    'font-weight:600',
    'line-height:1.4',
    'box-shadow:0 12px 40px rgba(0,0,0,0.35)',
    interactive ? 'pointer-events:auto' : 'pointer-events:none',
  ].join(';')
}

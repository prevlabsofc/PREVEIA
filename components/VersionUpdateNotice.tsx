'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { RefreshCw } from 'lucide-react'

const CHECK_INTERVAL_MS = 5 * 60 * 1000
const TOAST_ID = 'marple-version-toast'

type VersionPayload = { version?: string }

/**
 * Guarda a versão do carregamento e checa `/api/version` ao focar a aba
 * e ao trocar de página (no máx. 1× / 5 min). Se mudou: toast + reload na
 * próxima navegação.
 */
export function VersionUpdateNotice() {
  const pathname = usePathname()
  const loadedVersion = useRef<string | null>(null)
  const lastCheckAt = useRef(0)
  const reloadOnNextNav = useRef(false)
  const prevPath = useRef(pathname)
  const [showToast, setShowToast] = useState(false)

  async function checarVersao(force = false) {
    const agora = Date.now()
    if (!force && agora - lastCheckAt.current < CHECK_INTERVAL_MS) return
    lastCheckAt.current = agora
    try {
      const res = await fetch('/api/version', { cache: 'no-store' })
      if (!res.ok) return
      const data = (await res.json()) as VersionPayload
      const next = String(data.version || 'dev')
      if (!loadedVersion.current) {
        loadedVersion.current = next
        return
      }
      if (next !== loadedVersion.current) {
        reloadOnNextNav.current = true
        setShowToast(true)
      }
    } catch {
      /* rede / offline — ignora */
    }
  }

  useEffect(() => {
    void checarVersao(true)

    function onFocus() {
      void checarVersao()
    }
    function onVisibility() {
      if (document.visibilityState === 'visible') void checarVersao()
    }

    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  useEffect(() => {
    if (reloadOnNextNav.current && pathname !== prevPath.current) {
      window.location.reload()
      return
    }
    prevPath.current = pathname
    void checarVersao()
  }, [pathname])

  useEffect(() => {
    if (!showToast) {
      document.getElementById(TOAST_ID)?.remove()
      return
    }
    // Toast custom com botão (showToast do sistema não aceita ações).
    let el = document.getElementById(TOAST_ID)
    if (!el) {
      el = document.createElement('div')
      el.id = TOAST_ID
      el.setAttribute('role', 'status')
      el.setAttribute('aria-live', 'polite')
      document.body.appendChild(el)
    }
    el.style.cssText = [
      'position:fixed',
      'bottom:24px',
      'left:50%',
      'transform:translateX(-50%)',
      'z-index:99999',
      'display:flex',
      'align-items:center',
      'gap:12px',
      'max-width:min(440px,92vw)',
      'padding:12px 16px',
      'border-radius:14px',
      'background:rgba(28,25,20,0.96)',
      'border:1px solid rgba(212,175,55,0.45)',
      'color:#fff',
      'font-size:13px',
      'font-weight:600',
      'line-height:1.4',
      'box-shadow:0 12px 40px rgba(0,0,0,0.35)',
      'pointer-events:auto',
    ].join(';')

    el.innerHTML = ''
    const texto = document.createElement('span')
    texto.textContent = 'Nova versão do Marple disponível'
    el.appendChild(texto)

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.textContent = 'Atualizar'
    btn.style.cssText = [
      'flex-shrink:0',
      'padding:6px 12px',
      'border-radius:10px',
      'border:none',
      'background:#D4AF37',
      'color:#18213A',
      'font-size:12px',
      'font-weight:700',
      'cursor:pointer',
    ].join(';')
    btn.onclick = () => window.location.reload()
    el.appendChild(btn)

    return () => {
      el?.remove()
    }
  }, [showToast])

  if (!showToast) return null

  // Fallback acessível caso o toast DOM seja removido por outro script
  return (
    <button
      type="button"
      className="sr-only"
      onClick={() => window.location.reload()}
      aria-label="Atualizar para nova versão do Marple"
    >
      <RefreshCw size={14} /> Atualizar
    </button>
  )
}

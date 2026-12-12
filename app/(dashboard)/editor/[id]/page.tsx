'use client'

import { useParams, useRouter } from 'next/navigation'
import { useEffect } from 'react'

/**
 * Atalho /editor/:id → /editor?id=
 * Mantém uma única página de implementação.
 */
export default function EditorByIdRedirect() {
  const params = useParams()
  const router = useRouter()
  const id = typeof params.id === 'string' ? params.id : Array.isArray(params.id) ? params.id[0] : ''

  useEffect(() => {
    if (id) router.replace(`/editor?id=${encodeURIComponent(id)}`)
    else router.replace('/editor')
  }, [id, router])

  return (
    <p className="p-6 text-sm text-black/50 dark:text-white/45">Abrindo editor…</p>
  )
}

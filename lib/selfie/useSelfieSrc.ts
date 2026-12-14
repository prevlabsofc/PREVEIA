'use client'

import { useEffect, useState } from 'react'
import { createClientComponentClient } from '@/lib/supabase/client'
import {
  precisaAssinarSelfieSrc,
  resolverSelfieSrc,
  srcSelfieSeguroSincrono,
} from '@/lib/selfie/resolve-src'

/**
 * Resolve selfie_url (path privado ou URL) para src de <img>.
 * Path cru nunca vira src; se a assinatura falhar, retorna null (fallback inicial).
 */
export function useSelfieSrc(raw?: string | null): string | null {
  const [src, setSrc] = useState<string | null>(() => srcSelfieSeguroSincrono(raw))

  useEffect(() => {
    let cancelled = false
    const v = String(raw || '').trim()

    if (!v) {
      setSrc(null)
      return
    }

    if (!precisaAssinarSelfieSrc(v)) {
      setSrc(srcSelfieSeguroSincrono(v))
      return
    }

    // Enquanto assina, não usar path relativo (evita GET no domínio do app → 404).
    setSrc(null)

    const supabase = createClientComponentClient()
    void resolverSelfieSrc(supabase, v).then((signed) => {
      if (!cancelled) setSrc(signed)
    })

    return () => {
      cancelled = true
    }
  }, [raw])

  return src
}

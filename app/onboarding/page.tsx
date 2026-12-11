'use client'

/**
 * Onboarding wizard removido do fluxo principal.
 * Mantém apenas vinculação de convite (?invite=) e redireciona ao dashboard.
 * Tutorial / completar cadastro: banner no dashboard + Configurações.
 */

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { Loader2 } from 'lucide-react'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

export default function OnboardingPage() {
  const router = useRouter()
  const [msg, setMsg] = useState('Redirecionando…')

  useEffect(() => {
    async function run() {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        router.replace('/login')
        return
      }

      const params = new URLSearchParams(window.location.search)
      const inviteToken = (params.get('invite') || params.get('convite') || '').trim()

      // Links antigos /onboarding?invite= → tela única /convite/[codigo]
      if (inviteToken) {
        router.replace(`/convite/${encodeURIComponent(inviteToken)}`)
        return
      }

      await supabase.from('lawyers').update({ onboarding_done: true }).eq('id', user.id)

      router.replace('/ia')
    }

    void run()
  }, [router])

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center gap-3"
      style={{ background: '#000' }}
    >
      <Loader2 size={28} className="animate-spin" color="#D4AF37" />
      <p className="text-sm" style={{ color: '#888' }}>
        {msg}
      </p>
    </div>
  )
}

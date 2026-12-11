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

      if (inviteToken) {
        setMsg('Vinculando você ao escritório…')
        try {
          const { data: me } = await supabase
            .from('lawyers')
            .select('office_id, office_role')
            .eq('id', user.id)
            .maybeSingle()

          const jaVinculado = me?.office_id && me.office_id !== user.id

          if (!jaVinculado) {
            const res = await fetch(
              `/api/validar-convite?codigo=${encodeURIComponent(inviteToken)}`
            )
            const d = await res.json()
            if (!d?.valido) {
              if (d?.motivo === 'expirado') {
                setMsg(
                  'Este link de convite expirou. Peça um novo ao dono do escritório.'
                )
                await new Promise((r) => setTimeout(r, 2500))
              }
            } else {
              const { data: accept } = await supabase.rpc('accept_office_invite', {
                p_code: inviteToken,
              })
              if (!accept?.ok) {
                const { data: invite } = await supabase
                  .from('office_invites')
                  .select('*')
                  .eq('code', inviteToken)
                  .eq('used', false)
                  .maybeSingle()

                if (
                  invite &&
                  !(invite.expires_at && new Date(invite.expires_at).getTime() < Date.now())
                ) {
                  await supabase
                    .from('lawyers')
                    .update({ office_id: invite.office_id, office_role: 'member' })
                    .eq('id', user.id)
                  await supabase
                    .from('office_invites')
                    .update({
                      used: true,
                      status: 'aceito',
                      accepted_at: new Date().toISOString(),
                      accepted_by: user.id,
                    })
                    .eq('id', invite.id)
                } else if (invite?.expires_at && new Date(invite.expires_at).getTime() < Date.now()) {
                  setMsg(
                    'Este link de convite expirou. Peça um novo ao dono do escritório.'
                  )
                  await new Promise((r) => setTimeout(r, 2500))
                }
              }
            }
          }
        } catch {
          // segue para o dashboard mesmo se o convite falhar
        }
      }

      await supabase.from('lawyers').update({ onboarding_done: true }).eq('id', user.id)

      router.replace('/dashboard')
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

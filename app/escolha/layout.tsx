import { redirect } from 'next/navigation'
import { createServerComponentClient } from '@/lib/supabase/server'
import { resolveIsSuperAdmin } from '@/lib/auth/super-admin'

/**
 * Barreira server-side: /escolha só para super admin da plataforma.
 * Complementa o proxy. Não usa cargo CEO/Dono de escritório.
 */
export default async function EscolhaLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createServerComponentClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const ok = await resolveIsSuperAdmin(supabase, user.id)
  if (!ok) {
    redirect('/dashboard')
  }

  return <>{children}</>
}

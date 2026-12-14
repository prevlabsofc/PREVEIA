import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createServerComponentClient } from '@/lib/supabase/server'
import { resolvePodeAcessarAdminMonitor } from '@/lib/auth/admin-conteudo'
import { privateRobotsMetadata } from '@/lib/seo/private-metadata'

export const metadata: Metadata = {
  ...privateRobotsMetadata,
  title: 'Admin',
}

/**
 * Barreira server-side: /admin para super admin OU admin_conteudo.
 * admin_conteudo usa sobretudo /admin/monitor (aprovação de conteúdo).
 * NÃO usa cargo CEO/Dono de escritório.
 */
export default async function AdminLayout({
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

  const ok = await resolvePodeAcessarAdminMonitor(supabase, user.id)
  if (!ok) {
    redirect('/dashboard')
  }

  return <div className="admin-panel">{children}</div>
}

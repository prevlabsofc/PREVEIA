import Link from 'next/link'
import { redirect } from 'next/navigation'
import { FinanceiroDashboard } from '@/components/financeiro/FinanceiroDashboard'
import { podeAcessarFinanceiro } from '@/lib/permissions/financeiro'
import { carregarPermissoesUsuario } from '@/lib/permissions/office-roles'
import { createServerComponentClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export default async function FinanceiroPage() {
  const supabase = await createServerComponentClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: lawyer } = await supabase
    .from('lawyers')
    .select('id, role, office_role')
    .eq('id', user.id)
    .maybeSingle()

  const perms = await carregarPermissoesUsuario(supabase, user.id)
  const autorizado = podeAcessarFinanceiro({
    role: lawyer?.role,
    office_role: lawyer?.office_role,
    canContext: perms.context,
  })

  if (!autorizado) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <p className="text-xs font-bold uppercase tracking-widest mb-2" style={{ color: '#D4AF37' }}>
          403
        </p>
        <h1 className="text-2xl font-black text-white mb-2">Acesso restrito</h1>
        <p className="text-sm text-gray-400 mb-6">
          O módulo Financeiro exige a permissão &quot;Acessar financeiro&quot;. Peça ao sócio fundador do escritório
          para liberar o acesso.
        </p>
        <Link
          href="/dashboard"
          className="inline-flex items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold"
          style={{
            background: 'rgba(212,175,55,0.15)',
            color: '#D4AF37',
            border: '1px solid rgba(212,175,55,0.35)',
          }}
        >
          Voltar ao início
        </Link>
      </div>
    )
  }

  return <FinanceiroDashboard officeId={perms.officeId} />
}

import { createClient } from '@supabase/supabase-js'
import Link from 'next/link'
import { Scale } from 'lucide-react'
import { AdvogadosGrid } from '@/components/motion/AdvogadosGrid'
import type { Database } from '@/lib/supabase/database.types'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { resolverSelfieUrlParaExibicao } from '@/lib/selfie/upload'

const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

export default async function DiretorioAdvogadosPage() {
  const { data: advogados } = await supabase
    .from('lawyers')
    .select('id, name, oab_number, oab_uf, specialty, office_name, city, estado, logo_url, selfie_url, email, phone')
    .eq('status', 'active')
    .neq('role', 'super_admin')
    .order('name')

  const admin = tryCreateAdminClient()
  const lista = await Promise.all(
    (advogados || []).map(async (a) => {
      if (!a.selfie_url) return a
      if (!admin) return { ...a, selfie_url: null }
      const signed = await resolverSelfieUrlParaExibicao(admin, a.selfie_url)
      // Sem URL assinada: não deixar path cru no src (404 no domínio).
      return { ...a, selfie_url: signed }
    }),
  )

  return (
    <div className="min-h-screen" style={{ background: '#050505' }}>
      <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse 70% 50% at 50% 0%, rgba(212,175,55,0.08) 0%, transparent 60%)' }}/>

      {/* HEADER */}
      <div className="border-b px-8 py-4 flex items-center justify-between" style={{ borderColor: 'rgba(255,255,255,0.06)', background: 'rgba(0,0,0,0.3)', backdropFilter: 'blur(20px)' }}>
        <Link href="/" className="text-xl font-black">
          <span className="text-white">Mar</span><span style={{ color: '#D4AF37' }}>ple</span>
        </Link>
        <div className="flex items-center gap-4">
          <Link href="/login" className="text-sm text-gray-400 hover:text-white transition-colors">Entrar</Link>
          <Link href="/registro" className="px-4 py-2 rounded-xl text-sm font-bold transition-all hover:scale-105" style={{ background: 'linear-gradient(135deg, #D4AF37, #F0D060)', color: '#000' }}>
            Começar grátis
          </Link>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-12 relative z-10">
        <div className="text-center mb-10">
          <h1 className="text-4xl font-black text-white mb-3">
            Encontre um <span style={{ color: '#D4AF37' }}>Advogado Previdenciarista</span>
          </h1>
          <p className="text-gray-400">Profissionais especializados em Direito Previdenciário que utilizam o Marple</p>
        </div>

        <AdvogadosGrid advogados={lista} />

        {lista.length === 0 && (
          <div className="text-center py-16">
            <Scale size={40} color="#333" className="mx-auto mb-3"/>
            <p className="text-gray-500">Nenhum advogado cadastrado ainda</p>
          </div>
        )}

        <div className="text-center mt-12 p-6 rounded-2xl" style={{ background: 'rgba(212,175,55,0.05)', border: '1px solid rgba(212,175,55,0.15)' }}>
          <p className="text-sm text-gray-400 mb-3">É advogado previdenciarista? Apareça neste diretório!</p>
          <Link href="/registro" className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold" style={{ background: 'linear-gradient(135deg, #D4AF37, #F0D060)', color: '#000' }}>
            Criar conta grátis no Marple →
          </Link>
        </div>
      </div>
    </div>
  )
}
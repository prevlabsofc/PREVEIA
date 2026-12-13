'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/lib/supabase/database.types'
import { Building2 } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageTitle } from '@/components/ui/PageTitle'
import { TabTransition } from '@/components/motion/TabTransition'
import { FadeUp } from '@/components/motion/Stagger'
import { CadastroInstitucional } from '@/components/institucional/CadastroInstitucional'
import { InstitucionalAbasNav } from '@/components/institucional/InstitucionalAbasNav'
import { DocsRapidosPanel } from '@/components/institucional/DocsRapidosPanel'
import { OrientacoesPanel } from '@/components/institucional/OrientacoesPanel'
import { CartilhasPanel } from '@/components/institucional/CartilhasPanel'
import { SecoesCustomPanel } from '@/components/institucional/SecoesCustomPanel'
import { listarSecoesInstitucionais } from '@/lib/institucional/conteudo'
import type { SecaoInstitucional } from '@/lib/institucional/tipos'
import { can, type CanContext } from '@/lib/permissions/can'
import { carregarPermissoesUsuario } from '@/lib/permissions/office-roles'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

export default function InstitucionalPage() {
  const [isLight, setIsLight] = useState(false)
  const [aba, setAba] = useState('cadastro')
  const [officeId, setOfficeId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [canCtx, setCanCtx] = useState<CanContext>({ isDono: false, permissions: {} })
  const [secoes, setSecoes] = useState<SecaoInstitucional[]>([])

  useEffect(() => {
    const check = () =>
      setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const a = params.get('aba')
    if (a) setAba(a)
  }, [])

  const boot = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return
    setUserId(user.id)
    const { data: me } = await supabase
      .from('lawyers')
      .select('office_id')
      .eq('id', user.id)
      .maybeSingle()
    const oid = me?.office_id || null
    setOfficeId(oid)
    const perms = await carregarPermissoesUsuario(supabase, user.id)
    setCanCtx(perms.context)
    if (oid) {
      try {
        const rows = await listarSecoesInstitucionais(supabase, oid)
        setSecoes(rows)
      } catch {
        setSecoes([])
      }
    }
  }, [])

  useEffect(() => {
    void boot()
  }, [boot])

  function goAba(id: string) {
    setAba(id)
    const url = new URL(window.location.href)
    url.searchParams.set('aba', id)
    // Mantém ?tab= do cadastro intacto quando volta
    if (id !== 'cadastro') {
      url.searchParams.delete('tab')
    }
    window.history.replaceState({}, '', url.toString())
  }

  const canEdit = can(canCtx, 'edit_office')
  const secaoIdFocada = aba.startsWith('secao:') ? aba.slice(6) : null
  const mostrarMais = aba === 'mais' || !!secaoIdFocada

  const subtitle = useMemo(() => {
    switch (aba) {
      case 'docs':
        return 'Contratos, procurações, declarações e seus modelos.'
      case 'orientacoes':
        return 'Guias internos para o advogado.'
      case 'cartilhas':
        return 'Material para entregar ao cliente final.'
      case 'mais':
        return 'Seções próprias do escritório.'
      default:
        if (secaoIdFocada) return 'Conteúdo da seção personalizada.'
        return 'Cadastro, documentos rápidos, orientações e cartilhas.'
    }
  }, [aba, secaoIdFocada])

  return (
    <PageContainer
      title={<PageTitle icon={Building2} lead="Dados" accent="Institucionais" />}
      subtitle={subtitle}
      className="flex flex-col min-h-[calc(100dvh-7.5rem)]"
    >
      <FadeUp index={0}>
        <InstitucionalAbasNav
          activeId={mostrarMais && secaoIdFocada ? `secao:${secaoIdFocada}` : aba}
          secoes={secoes}
          isLight={isLight}
          onSelect={goAba}
        />
      </FadeUp>

      <TabTransition tabKey={aba} className="flex-1 min-h-0">
        {aba === 'cadastro' ? <CadastroInstitucional isLight={isLight} /> : null}
        {aba === 'docs' ? (
          <DocsRapidosPanel
            isLight={isLight}
            officeId={officeId}
            userId={userId}
          />
        ) : null}
        {aba === 'orientacoes' ? (
          <OrientacoesPanel
            isLight={isLight}
            officeId={officeId}
            userId={userId}
            canEdit={canEdit}
          />
        ) : null}
        {aba === 'cartilhas' ? (
          <CartilhasPanel
            isLight={isLight}
            officeId={officeId}
            userId={userId}
            canEdit={canEdit}
          />
        ) : null}
        {mostrarMais ? (
          <SecoesCustomPanel
            isLight={isLight}
            officeId={officeId}
            userId={userId}
            canEdit={canEdit}
            secaoIdFocada={secaoIdFocada}
            onSecoesChange={setSecoes}
          />
        ) : null}
      </TabTransition>
    </PageContainer>
  )
}

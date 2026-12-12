'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { createBrowserClient } from '@supabase/ssr'
import {
  MembroPerfilPanel,
  type MembroPerfil,
} from '@/components/institucional/MembroPerfilPanel'
import { listarCargosEscritorio, type OfficeRoleRow } from '@/lib/permissions/office-roles'
import { carregarMembroPerfil, capsDoViewer } from '@/lib/membro-perfil'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

type Ctx = {
  openMemberProfile: (lawyerId: string) => void
  closeMemberProfile: () => void
}

const MembroPerfilCtx = createContext<Ctx>({
  openMemberProfile: () => {},
  closeMemberProfile: () => {},
})

export function useMembroPerfil() {
  return useContext(MembroPerfilCtx)
}

export function MembroPerfilProvider({ children }: { children: ReactNode }) {
  const [isLight, setIsLight] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [membro, setMembro] = useState<MembroPerfil | null>(null)
  const [meId, setMeId] = useState('')
  const [officeId, setOfficeId] = useState('')
  const [officeName, setOfficeName] = useState('')
  const [isDono, setIsDono] = useState(false)
  const [viewerRole, setViewerRole] = useState<string | null>(null)
  const [viewerRoleNome, setViewerRoleNome] = useState<string | null>(null)
  const [roles, setRoles] = useState<OfficeRoleRow[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const bootstrapViewer = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return null
    setMeId(user.id)
    const { data: me } = await supabase
      .from('lawyers')
      .select('id, office_id, office_role')
      .eq('id', user.id)
      .maybeSingle()
    const oid = (me?.office_id as string) || ''
    setOfficeId(oid)
    if (!oid) {
      setIsDono(false)
      setRoles([])
      setOfficeName('')
      return { userId: user.id, officeId: '' }
    }
    const [{ data: mem }, { data: office }, rolesList] = await Promise.all([
      supabase
        .from('office_members')
        .select('role, role_id')
        .eq('office_id', oid)
        .eq('lawyer_id', user.id)
        .maybeSingle(),
      supabase.from('offices').select('nome').eq('id', oid).maybeSingle(),
      listarCargosEscritorio(supabase, oid),
    ])
    setOfficeName((office?.nome as string) || '')
    setIsDono(mem?.role === 'dono' || me?.office_role === 'owner')
    setViewerRole((mem?.role as string) || (me?.office_role as string) || null)
    setRoles(rolesList)
    if (mem?.role_id) {
      const r = rolesList.find((x) => x.id === mem.role_id)
      setViewerRoleNome(r?.nome || null)
    } else {
      setViewerRoleNome(null)
    }
    return { userId: user.id, officeId: oid }
  }, [])

  const openMemberProfile = useCallback(
    (lawyerId: string) => {
      if (!lawyerId) return
      setOpenId(lawyerId)
      setLoading(true)
      void (async () => {
        const boot = await bootstrapViewer()
        const perfil = await carregarMembroPerfil(
          supabase,
          lawyerId,
          boot?.officeId || null
        )
        setMembro(perfil)
        setLoading(false)
      })()
    },
    [bootstrapViewer]
  )

  const closeMemberProfile = useCallback(() => {
    setOpenId(null)
    setMembro(null)
  }, [])

  const caps = useMemo(() => {
    if (!openId || !meId) {
      return capsDoViewer({
        viewerId: '',
        targetId: '',
        viewerIsDono: false,
      })
    }
    return capsDoViewer({
      viewerId: meId,
      targetId: openId,
      viewerIsDono: isDono,
      viewerRole,
      viewerRoleNome,
    })
  }, [openId, meId, isDono, viewerRole, viewerRoleNome])

  const value = useMemo(
    () => ({ openMemberProfile, closeMemberProfile }),
    [openMemberProfile, closeMemberProfile]
  )

  return (
    <MembroPerfilCtx.Provider value={value}>
      {children}
      {openId && (
        <MembroPerfilPanel
          open={!!openId && (!!membro || loading)}
          onClose={closeMemberProfile}
          membro={membro}
          supabase={supabase}
          officeId={officeId}
          meId={meId}
          isDono={isDono}
          roles={roles}
          isLight={isLight}
          officeName={officeName}
          onChanged={() => {
            if (openId) openMemberProfile(openId)
          }}
          podeApresentar={caps.podeApresentar}
          podeVerContatoSensivel={caps.podeVerContatoSensivel}
        />
      )}
    </MembroPerfilCtx.Provider>
  )
}

/** Botão/área clicável que abre o perfil do membro. */
export function MembroClickable({
  lawyerId,
  children,
  className,
  style,
  title,
}: {
  lawyerId: string
  children: ReactNode
  className?: string
  style?: React.CSSProperties
  title?: string
}) {
  const { openMemberProfile } = useMembroPerfil()
  return (
    <button
      type="button"
      className={className}
      style={{
        cursor: 'pointer',
        background: 'transparent',
        border: 'none',
        padding: 0,
        textAlign: 'inherit',
        ...style,
      }}
      title={title || 'Ver perfil'}
      onClick={(e) => {
        e.stopPropagation()
        openMemberProfile(lawyerId)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.stopPropagation()
          openMemberProfile(lawyerId)
        }
      }}
    >
      {children}
    </button>
  )
}

'use client'

import { useCallback, useEffect, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useOfficeScopeOptional } from '@/components/office/OfficeProvider'
import {
  inicialEscritorio,
  montarLinhaResumoEscritorio,
  resolverLogoMarca,
} from '@/lib/escritorio-resumo-topo'
import { logoEscritorioUsuario } from '@/lib/escritorio'

type Props = {
  collapsed: boolean
  isLight?: boolean
  lawyerLogoUrl?: string | null
  /** Variante compacta do header mobile/desktop */
  variant?: 'sidebar' | 'header'
  onClickLogo?: () => void
}

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

/**
 * Logo + nome + resumo do escritório no topo da sidebar / cabeçalho.
 * Prioridade da logo: offices.logo_url → lawyers.logo_url → Marple.
 */
export function SidebarBrand({
  collapsed,
  isLight,
  lawyerLogoUrl,
  variant = 'sidebar',
  onClickLogo,
}: Props) {
  const officeScope = useOfficeScopeOptional()
  const office = officeScope?.currentOffice ?? null
  const [membrosCount, setMembrosCount] = useState<number | null>(null)
  const [parentNome, setParentNome] = useState<string | null>(null)
  const [officeExtra, setOfficeExtra] = useState<{
    logo_url?: string | null
    descricao_curta?: string | null
    cidade?: string | null
    uf?: string | null
    nome?: string | null
    parent_office_id?: string | null
  } | null>(null)

  const carregar = useCallback(async () => {
    const officeId = office?.id
    if (!officeId) {
      setOfficeExtra(null)
      setMembrosCount(null)
      setParentNome(null)
      return
    }

    const { data: of, error: ofErr } = await supabase
      .from('offices')
      .select('id, nome, logo_url, descricao_curta, cidade, uf, parent_office_id')
      .eq('id', officeId)
      .maybeSingle()

    if (ofErr) {
      // Coluna descricao_curta pode ainda não existir — fallback sem ela
      const { data: of2 } = await supabase
        .from('offices')
        .select('id, nome, logo_url, cidade, uf, parent_office_id')
        .eq('id', officeId)
        .maybeSingle()
      setOfficeExtra(of2 || office)
    } else {
      setOfficeExtra(of || office)
    }

    const { count } = await supabase
      .from('office_members')
      .select('lawyer_id', { count: 'exact', head: true })
      .eq('office_id', officeId)
    setMembrosCount(typeof count === 'number' ? count : null)

    const parentId = (of as { parent_office_id?: string | null } | null)?.parent_office_id
    if (parentId) {
      const { data: parent } = await supabase
        .from('offices')
        .select('nome')
        .eq('id', parentId)
        .maybeSingle()
      setParentNome((parent?.nome as string) || null)
    } else {
      setParentNome(null)
    }
  }, [office])

  useEffect(() => {
    void carregar()
    function onRefresh() {
      void carregar()
    }
    window.addEventListener('marple:escritorio-refresh', onRefresh)
    return () => window.removeEventListener('marple:escritorio-refresh', onRefresh)
  }, [carregar])

  const nome =
    officeExtra?.nome ||
    office?.nome ||
    (variant === 'header' ? 'Marple' : 'Marple')
  const { url: logoUrl, logoCliente } = resolverLogoMarca({
    officeLogoUrl: officeExtra?.logo_url || office?.logo_url,
    lawyerLogoUrl,
  })
  const linha = montarLinhaResumoEscritorio({
    descricaoCurta: officeExtra?.descricao_curta,
    cidade: officeExtra?.cidade || office?.cidade,
    uf: officeExtra?.uf || office?.uf,
    membrosCount,
    parentNome,
    isFilial: Boolean(officeExtra?.parent_office_id || office?.parent_office_id),
  })
  const inicial = inicialEscritorio(nome)
  const isHeader = variant === 'header'
  const boxH = isHeader ? 32 : collapsed ? 36 : 40
  const boxMaxW = isHeader ? 120 : collapsed ? 36 : 160
  const logoClienteAtiva = logoCliente && Boolean(logoEscritorioUsuario(logoUrl))

  if (isHeader) {
    return (
      <button
        type="button"
        onClick={onClickLogo}
        className="flex items-center gap-2 min-w-0 flex-shrink-0"
        aria-label={nome}
      >
        <LogoBox
          url={logoUrl}
          inicial={inicial}
          height={boxH}
          maxWidth={boxMaxW}
          roundedSquare={logoClienteAtiva}
          collapsed={false}
        />
      </button>
    )
  }

  return (
    <div className={`flex flex-col ${collapsed ? 'items-center' : ''} min-w-0 flex-1`}>
      <button
        type="button"
        onClick={onClickLogo}
        className={`flex items-center min-w-0 w-full ${collapsed ? 'justify-center' : 'gap-2.5'}`}
        aria-label={nome}
      >
        <LogoBox
          url={logoUrl}
          inicial={inicial}
          height={boxH}
          maxWidth={boxMaxW}
          roundedSquare={logoClienteAtiva}
          collapsed={collapsed}
        />
        {!collapsed && (
          <div className="min-w-0 text-left">
            <div
              className="font-bold text-sm leading-tight truncate"
              style={{ color: isLight ? '#1E1E1E' : '#fff' }}
              title={nome}
            >
              {nome}
            </div>
            {linha ? (
              <div
                className="text-[10px] leading-snug mt-0.5 truncate"
                style={{ color: isLight ? '#9E9E9E' : '#6b7280' }}
                title={linha}
              >
                {linha}
              </div>
            ) : (
              <div
                className="text-[7px] tracking-[0.25em] mt-0.5"
                style={{ color: isLight ? '#9E9E9E' : '#6b7280' }}
              >
                INTELIGÊNCIA JURÍDICA
              </div>
            )}
          </div>
        )}
      </button>
    </div>
  )
}

/** Rodapé discreto quando a logo do cliente está ativa. */
export function SidebarPoweredBy({
  collapsed,
  isLight,
  lawyerLogoUrl,
}: {
  collapsed: boolean
  isLight?: boolean
  lawyerLogoUrl?: string | null
}) {
  const officeScope = useOfficeScopeOptional()
  const office = officeScope?.currentOffice
  const { logoCliente } = resolverLogoMarca({
    officeLogoUrl: office?.logo_url,
    lawyerLogoUrl,
  })
  if (!logoCliente || collapsed) return null
  return (
    <div
      className="px-4 pb-2 text-[9px] text-center tracking-wide"
      style={{ color: isLight ? '#B0B0B0' : '#555' }}
    >
      powered by Marple
    </div>
  )
}

function LogoBox({
  url,
  inicial,
  height,
  maxWidth,
  roundedSquare,
  collapsed,
}: {
  url: string
  inicial: string
  height: number
  maxWidth: number
  roundedSquare: boolean
  collapsed: boolean
}) {
  const [failed, setFailed] = useState(false)
  const showImg = url && !failed

  if (collapsed && roundedSquare) {
    return (
      <div
        style={{
          width: height,
          height,
          borderRadius: 10,
          overflow: 'hidden',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'rgba(212,175,55,0.12)',
          color: '#D4AF37',
          fontSize: 12,
          fontWeight: 800,
        }}
        title={inicial}
      >
        {showImg ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt=""
            width={height}
            height={height}
            loading="lazy"
            decoding="async"
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            onError={() => setFailed(true)}
          />
        ) : (
          inicial
        )}
      </div>
    )
  }

  if (collapsed) {
    return (
      <div
        style={{
          width: height,
          height,
          borderRadius: 10,
          overflow: 'hidden',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'rgba(212,175,55,0.1)',
        }}
      >
        {showImg ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt=""
            width={height}
            height={height}
            loading="lazy"
            decoding="async"
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            onError={() => setFailed(true)}
          />
        ) : (
          <span style={{ color: '#D4AF37', fontSize: 12, fontWeight: 800 }}>{inicial}</span>
        )}
      </div>
    )
  }

  return (
    <div
      style={{
        height,
        maxWidth,
        width: 'auto',
        minWidth: height * 0.7,
        borderRadius: roundedSquare ? 8 : 10,
        overflow: 'hidden',
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'transparent',
      }}
    >
      {showImg ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          width={maxWidth || height * 3}
          height={height}
          loading="lazy"
          decoding="async"
          style={{
            height: '100%',
            width: 'auto',
            maxWidth: '100%',
            objectFit: 'contain',
            display: 'block',
          }}
          onError={() => setFailed(true)}
        />
      ) : (
        <span style={{ color: '#D4AF37', fontSize: 13, fontWeight: 800 }}>{inicial}</span>
      )}
    </div>
  )
}

export function emitirEscritorioRefresh() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('marple:escritorio-refresh'))
}

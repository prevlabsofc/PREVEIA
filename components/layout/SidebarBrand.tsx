'use client'

import { useEffect, useMemo, useState } from 'react'
import { useOfficeScopeOptional } from '@/components/providers/OfficeProvider'
import {
  inicialEscritorio,
  montarLinhaResumoEscritorio,
  resolverLogoMarca,
} from '@/lib/escritorio-resumo-topo'
import { logoEscritorioUsuario } from '@/lib/escritorio'
import { OFFICE_UPDATED_EVENT } from '@/lib/perfil/profile-events'

type Props = {
  collapsed: boolean
  isLight?: boolean
  lawyerLogoUrl?: string | null
  /** Variante compacta do header mobile/desktop */
  variant?: 'sidebar' | 'header'
  onClickLogo?: () => void
}

/**
 * Logo + nome + resumo do escritório no topo da sidebar / cabeçalho.
 * Dados vêm do OfficeProvider — sem SELECT offices/office_members próprio.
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
  const membersCount =
    officeScope?.memberIdsOfScope?.length ||
    officeScope?.members?.length ||
    null
  const [tick, setTick] = useState(0)

  useEffect(() => {
    function onRefresh() {
      setTick((n) => n + 1)
    }
    window.addEventListener(OFFICE_UPDATED_EVENT, onRefresh)
    window.addEventListener('marple:escritorio-refresh', onRefresh)
    return () => {
      window.removeEventListener(OFFICE_UPDATED_EVENT, onRefresh)
      window.removeEventListener('marple:escritorio-refresh', onRefresh)
    }
  }, [])

  const parentNome = useMemo(() => {
    void tick
    const parentId = office?.parent_office_id
    if (!parentId || !officeScope?.accessible) return null
    return officeScope.accessible.find((o) => o.id === parentId)?.nome || null
  }, [office?.parent_office_id, officeScope?.accessible, tick])

  const nome = office?.nome || (variant === 'header' ? 'Marple' : 'Marple')
  const { url: logoUrl, logoCliente } = resolverLogoMarca({
    officeLogoUrl: office?.logo_url,
    lawyerLogoUrl,
  })
  const linha = montarLinhaResumoEscritorio({
    descricaoCurta: null,
    cidade: office?.cidade,
    uf: office?.uf,
    membrosCount: membersCount,
    parentNome,
    isFilial: Boolean(office?.parent_office_id),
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
    <div
      className={`flex flex-col ${collapsed ? 'items-center flex-shrink-0' : 'min-w-0 flex-1'}`}
    >
      <button
        type="button"
        onClick={onClickLogo}
        className={`flex min-w-0 ${collapsed ? 'items-center justify-center w-auto' : 'items-start gap-2.5 w-full'}`}
        aria-label={nome}
        title={collapsed ? nome : undefined}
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
          <div className="min-w-0 flex-1 text-left overflow-hidden">
            <div
              className="font-bold text-sm leading-snug line-clamp-2 break-words whitespace-normal"
              style={{ color: isLight ? '#1E1E1E' : '#fff' }}
              title={nome}
            >
              {nome}
            </div>
            {linha ? (
              <div
                className="text-[10px] leading-snug mt-0.5 line-clamp-2 break-words whitespace-normal"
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
    // Mesmo asset e object-fit do estado expandido — evita “retângulo branco”
    // quando o header fica em flex-col e o brand esticava com flex-1.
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
          background: 'transparent',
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
  window.dispatchEvent(new Event(OFFICE_UPDATED_EVENT))
  window.dispatchEvent(new CustomEvent('marple:escritorio-refresh'))
}

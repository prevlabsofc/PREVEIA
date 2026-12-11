'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Building2, Check, ChevronDown } from 'lucide-react'
import { useOfficeScope } from '@/components/office/OfficeProvider'
import { ALL_OFFICES_ID, pageSupportsAllOffices } from '@/lib/office-scope'
import { useEscapeKey } from '@/lib/use-escape-key'

export function OfficeSelector({
  isLight,
  /** Em telas menores que o breakpoint, mostra só o ícone. */
  compactBelow,
}: {
  isLight: boolean
  compactBelow?: 'md' | 'lg' | 'xl'
}) {
  const pathname = usePathname()
  const {
    loading,
    accessible,
    selectedOfficeId,
    setSelectedOfficeId,
    isMatrizGestor,
    isAllMode,
    currentOffice,
  } = useOfficeScope()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEscapeKey(open, () => setOpen(false))

  useEffect(() => {
    if (!open) return
    function onDoc(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  // Fora das páginas com "Todos", força um office concreto se estava em all
  useEffect(() => {
    if (!pageSupportsAllOffices(pathname) && isAllMode && accessible[0]) {
      setSelectedOfficeId(accessible[0].id)
    }
  }, [pathname, isAllMode, accessible, setSelectedOfficeId])

  if (loading || accessible.length === 0) return null
  // Só mostra seletor se há mais de um escritório OU matriz com visão Todos
  if (accessible.length < 2 && !isMatrizGestor) return null

  const labelAberto = isAllMode
    ? 'Todos os meus escritórios'
    : currentOffice?.nome || 'Escritório'
  /** Botão do topo: só "Escritório" (nome fica dentro do menu). */
  const label = isAllMode ? 'Todos os meus escritórios' : 'Escritório'

  const muted = isLight ? '#5E5E5E' : '#999'
  const title = isLight ? '#1E1E1E' : '#fff'
  // Qualquer membro com 2+ escritórios (ou CEO da matriz) pode ver "Todos" nas páginas suportadas
  const showAll =
    pageSupportsAllOffices(pathname) && (accessible.length >= 2 || isMatrizGestor)

  const labelHideCls =
    compactBelow === 'xl'
      ? 'hidden xl:inline'
      : compactBelow === 'lg'
        ? 'hidden lg:inline'
        : compactBelow === 'md'
          ? 'hidden md:inline'
          : ''

  return (
    <div ref={ref} className="relative flex-shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="marple-office-selector flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium max-w-[200px] whitespace-nowrap"
        style={{
          background: isLight ? '#F5F5F5' : 'rgba(255,255,255,0.04)',
          border: isLight ? '1px solid #E8E8E8' : '1px solid rgba(212,175,55,0.2)',
          color: title,
        }}
        aria-label={`Trocar escritório: ${labelAberto}`}
        title={labelAberto}
      >
        <Building2 size={14} color="#D4AF37" className="flex-shrink-0" />
        <span className={`truncate ${labelHideCls}`}>{label}</span>
        <ChevronDown
          size={14}
          style={{ color: muted }}
          className={`flex-shrink-0 ${labelHideCls}`}
        />
      </button>

      {open && (
        <div
          className="absolute left-0 top-full mt-2 z-[80] min-w-[240px] max-w-[320px] max-h-[min(70vh,420px)] overflow-y-auto rounded-2xl py-2 shadow-xl"
          style={{
            background: isLight ? '#FFFFFF' : 'rgba(24,22,16,0.98)',
            border: isLight ? '1px solid #EDEDED' : '1px solid rgba(212,175,55,0.25)',
          }}
        >
          {showAll && (
            <button
              type="button"
              className="w-full flex items-center gap-2 px-3 py-2.5 text-left text-sm hover:opacity-90"
              style={{ color: title }}
              onClick={() => {
                setSelectedOfficeId(ALL_OFFICES_ID)
                setOpen(false)
              }}
            >
              <span className="flex-1 font-medium">Todos os meus escritórios</span>
              {isAllMode && <Check size={14} color="#D4AF37" />}
            </button>
          )}
          {accessible.map((o) => {
            const active = !isAllMode && selectedOfficeId === o.id
            const sub = o.parent_office_id
              ? 'Filial'
              : o.is_matriz
                ? 'Matriz'
                : ''
            return (
              <button
                key={o.id}
                type="button"
                className="w-full flex items-center gap-2 px-3 py-2.5 text-left text-sm hover:opacity-90"
                style={{
                  color: title,
                  background: active
                    ? isLight
                      ? '#FFF8E7'
                      : 'rgba(212,175,55,0.1)'
                    : 'transparent',
                }}
                onClick={() => {
                  setSelectedOfficeId(o.id)
                  setOpen(false)
                }}
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{o.nome || 'Escritório'}</div>
                  <div className="text-[10px]" style={{ color: muted }}>
                    {[sub, o.cidade, o.uf].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {active && <Check size={14} color="#D4AF37" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

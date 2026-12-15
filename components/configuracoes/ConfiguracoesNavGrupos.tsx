'use client'

import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { ScrollPills } from '@/components/layout/ScrollPills'
import { MarpleLogoIcon } from '@/components/brand/MarpleLogoIcon'

export type ConfigTabIcon = LucideIcon | typeof MarpleLogoIcon

export type ConfigTabDef = {
  id: string
  label: string
  icon: ConfigTabIcon
}

export const CONFIG_TAB_GRUPOS: {
  id: string
  label: string
  tabIds: string[]
}[] = [
  {
    id: 'conta',
    label: 'Conta',
    tabIds: ['pessoal', 'seguranca', 'notificacoes'],
  },
  {
    id: 'profissional',
    label: 'Profissional e escritório',
    tabIds: ['profissional', 'escritorio', 'assinatura'],
  },
  {
    id: 'documentos',
    label: 'Documentos e IA',
    tabIds: ['documentos', 'ia', 'armazenamento'],
  },
  {
    id: 'privacidade',
    label: 'Privacidade e plano',
    tabIds: ['privacidade', 'plano'],
  },
  {
    id: 'sistema',
    label: 'Módulos e personalização',
    tabIds: ['modulos', 'personalizacao'],
  },
]

type Props = {
  tabs: ConfigTabDef[]
  tab: string
  onTabChange: (id: string) => void
  isLight: boolean
  /** Conteúdo da aba (formulário) — fica à direita do menu em >= 768px. */
  children?: ReactNode
}

function grupoAtivo(tab: string): string {
  for (const g of CONFIG_TAB_GRUPOS) {
    if (g.tabIds.includes(tab)) return g.id
  }
  return CONFIG_TAB_GRUPOS[0]!.id
}

export function ConfiguracoesNavGrupos({ tabs, tab, onTabChange, isLight, children }: Props) {
  const grupoId = grupoAtivo(tab)
  const grupo = CONFIG_TAB_GRUPOS.find((g) => g.id === grupoId) ?? CONFIG_TAB_GRUPOS[0]!
  const pillsDoGrupo = grupo.tabIds
    .map((id) => tabs.find((t) => t.id === id))
    .filter((t): t is ConfigTabDef => Boolean(t))

  const muted = isLight ? '#5E5E5E' : '#888'
  const activeBg = isLight ? 'rgba(212,175,55,0.12)' : 'rgba(212,175,55,0.1)'
  const activeColor = '#D4AF37'

  return (
    <div className="flex flex-col md:flex-row gap-4 md:gap-6 items-stretch">
      <nav
        className="flex md:flex-col gap-1 md:w-52 flex-shrink-0 overflow-x-auto md:overflow-visible pb-1 md:pb-0 md:sticky md:top-2 md:self-start"
        aria-label="Grupos de configurações"
      >
        {CONFIG_TAB_GRUPOS.map((g) => {
          const ativo = g.id === grupoId
          const primeiraAba = g.tabIds[0]
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                if (g.tabIds.includes(tab)) return
                if (primeiraAba) onTabChange(primeiraAba)
              }}
              className="text-left px-3 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap md:whitespace-normal transition-colors"
              style={{
                background: ativo ? activeBg : 'transparent',
                color: ativo ? activeColor : muted,
              }}
              aria-current={ativo ? 'true' : undefined}
            >
              {g.label}
            </button>
          )
        })}
      </nav>
      <div className="flex-1 min-w-0 flex flex-col gap-4 md:gap-6">
        <ScrollPills
          aria-label={`Abas: ${grupo.label}`}
          isLight={isLight}
          value={tab}
          onChange={onTabChange}
          items={pillsDoGrupo.map((t) => {
            const icon =
              t.icon === MarpleLogoIcon ? (
                <MarpleLogoIcon size={14} />
              ) : (
                (() => {
                  const Icon = t.icon as LucideIcon
                  return <Icon size={14} aria-hidden />
                })()
              )
            return {
              id: t.id,
              label: t.label,
              icon,
            }
          })}
        />
        {children}
      </div>
    </div>
  )
}

'use client'

import type { LucideIcon } from 'lucide-react'
import { ScrollPills } from '@/components/layout/ScrollPills'

export type ConfigTabDef = {
  id: string
  label: string
  icon: LucideIcon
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
}

function grupoAtivo(tab: string): string {
  for (const g of CONFIG_TAB_GRUPOS) {
    if (g.tabIds.includes(tab)) return g.id
  }
  return CONFIG_TAB_GRUPOS[0]!.id
}

export function ConfiguracoesNavGrupos({ tabs, tab, onTabChange, isLight }: Props) {
  const grupoId = grupoAtivo(tab)
  const grupo = CONFIG_TAB_GRUPOS.find((g) => g.id === grupoId) ?? CONFIG_TAB_GRUPOS[0]!
  const pillsDoGrupo = grupo.tabIds
    .map((id) => tabs.find((t) => t.id === id))
    .filter((t): t is ConfigTabDef => Boolean(t))

  const muted = isLight ? '#5E5E5E' : '#888'
  const activeBg = isLight ? 'rgba(212,175,55,0.12)' : 'rgba(212,175,55,0.1)'
  const activeColor = '#D4AF37'

  return (
    <div className="flex flex-col lg:flex-row gap-4 lg:gap-6 mb-6">
      <nav
        className="flex lg:flex-col gap-1 lg:w-52 flex-shrink-0 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0"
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
              className="text-left px-3 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap lg:whitespace-normal transition-colors"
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
      <div className="flex-1 min-w-0">
        <ScrollPills
          aria-label={`Abas: ${grupo.label}`}
          isLight={isLight}
          value={tab}
          onChange={onTabChange}
          items={pillsDoGrupo.map((t) => {
            const Icon = t.icon
            return {
              id: t.id,
              label: t.label,
              icon: <Icon size={14} />,
            }
          })}
        />
      </div>
    </div>
  )
}
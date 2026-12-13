'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import {
  Building2,
  Check,
  Loader2,
  MapPin,
  Plus,
  Users,
} from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageTitle } from '@/components/ui/PageTitle'
import { GlassCard } from '@/components/GlassCard'
import { MiniTourOnMount } from '@/components/tutorial/MiniTourOnMount'
import { useOfficeScopeOptional } from '@/components/office/OfficeProvider'
import { FilialModal, type MembroOpcao } from '@/components/escritorio/FilialModal'
import { logoEscritorioUsuario, mascaraCNPJ, type Office } from '@/lib/escritorio'
import type { UnidadeResumo } from '@/lib/escritorio-grupo'
import { ALL_OFFICES_ID } from '@/lib/office-scope'
import { showToast } from '@/lib/ui/toast'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type ResumoApi = {
  matriz: Office
  unidades: UnidadeResumo[]
  totais: {
    filiais: number
    membros: number
    clientes: number
    peticoes_mes: number
    tarefas_abertas: number
  }
  plano: {
    id: string
    nome: string
    escopoCota: string
    peticoesLimite: number
  }
  consumoPorUnidade: Record<string, { peticoes: number; mensagens: number; anexos: number }>
  podeGerenciarGrupo: boolean
  podeCriarFilial: boolean
}

export default function EscritorioPage() {
  const router = useRouter()
  const officeScope = useOfficeScopeOptional()
  const [isLight, setIsLight] = useState(false)
  const [loading, setLoading] = useState(true)
  const [filtro, setFiltro] = useState('todos')
  const [data, setData] = useState<ResumoApi | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Office | null>(null)
  const [membros, setMembros] = useState<MembroOpcao[]>([])
  const [ativando, setAtivando] = useState<string | null>(null)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const obs = new MutationObserver(check)
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const officeId = officeScope?.selectedOfficeId
      const q = new URLSearchParams({ filtro })
      if (officeId && officeId !== ALL_OFFICES_ID) q.set('office_id', officeId)
      const res = await fetch(`/api/escritorio/resumo?${q}`)
      if (!res.ok) {
        setData(null)
        return
      }
      const json = (await res.json()) as ResumoApi
      setData(json)

      if (json.matriz?.id) {
        const { data: mems } = await supabase
          .from('office_members')
          .select('lawyer_id, lawyers(name, email)')
          .eq('office_id', json.matriz.id)
        const opts: MembroOpcao[] = (mems || []).map((m: any) => ({
          lawyer_id: m.lawyer_id,
          name: m.lawyers?.name || m.lawyers?.email || 'Membro',
          email: m.lawyers?.email,
        }))
        setMembros(opts)
      }
    } finally {
      setLoading(false)
    }
  }, [filtro, officeScope?.selectedOfficeId])

  useEffect(() => {
    void load()
  }, [load])

  const matriz = data?.matriz

  useEffect(() => {
    if (!loading && (!data || !matriz)) {
      router.replace('/institucional')
    }
  }, [loading, data, matriz, router])

  const muted = isLight ? '#6B7280' : '#999'
  const title = isLight ? '#1E1E1E' : '#fff'
  const border = isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.08)'

  const unidades = useMemo(() => {
    const list = data?.unidades || []
    return [...list].sort((a, b) => {
      if (a.is_matriz !== b.is_matriz) return a.is_matriz ? -1 : 1
      return (a.nome || '').localeCompare(b.nome || '', 'pt-BR')
    })
  }, [data?.unidades])

  const filiaisFiltro = unidades.filter((u) => !u.is_matriz)

  async function tornarAtivo(officeId: string) {
    setAtivando(officeId)
    try {
      const res = await fetch('/api/escritorio/ativar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ office_id: officeId }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        showToast(json.error || 'Não foi possível ativar', 'erro')
        return
      }
      officeScope?.setSelectedOfficeId(officeId)
      await officeScope?.refreshOffices()
      showToast(`Ativo: ${json.office_nome || 'unidade'}`, 'ok')
    } finally {
      setAtivando(null)
    }
  }

  const logo = logoEscritorioUsuario(data?.matriz?.logo_url)
  const cidadeUf = [matriz?.cidade, matriz?.uf].filter(Boolean).join('/')
  const ativoId = officeScope?.selectedOfficeId

  if (loading && !data) {
    return (
      <PageContainer
        title={<PageTitle icon={Building2} accent="Escritório" />}
        subtitle="Matriz, filiais e unidades do grupo."
      >
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin" style={{ color: '#D4AF37' }} />
        </div>
      </PageContainer>
    )
  }

  if (!data || !matriz) {
    return (
      <PageContainer
        title={<PageTitle icon={Building2} accent="Escritório" />}
        subtitle="Matriz, filiais e unidades do grupo."
      >
        <GlassCard className="p-6">
          <p style={{ color: muted }}>Redirecionando para Institucional…</p>
        </GlassCard>
      </PageContainer>
    )
  }

  const stats = [
    { label: 'Filiais', value: data.totais.filiais },
    { label: 'Membros', value: data.totais.membros },
    { label: 'Clientes', value: data.totais.clientes },
    { label: 'Petições no mês', value: data.totais.peticoes_mes },
    { label: 'Tarefas abertas', value: data.totais.tarefas_abertas },
  ]

  return (
    <PageContainer
      title={<PageTitle icon={Building2} accent="Escritório" />}
      subtitle="Matriz, filiais e unidades do grupo."
      primaryAction={
        data.podeCriarFilial ? (
          <button
            type="button"
            onClick={() => {
              setEditing(null)
              setModalOpen(true)
            }}
            className="btn-gold flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold"
          >
            <Plus size={16} /> Nova filial
          </button>
        ) : undefined
      }
    >
      <MiniTourOnMount id="escritorio" />
      {/* Resumo da matriz */}
      <div data-tour="escritorio-estrutura">
      <GlassCard className="p-4 md:p-5 mb-5">
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center overflow-hidden flex-shrink-0"
            style={{
              background: logo ? '#fff' : 'rgba(212,175,55,0.15)',
              border: '1px solid rgba(212,175,55,0.25)',
            }}
          >
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="" className="w-full h-full object-contain" />
            ) : (
              <Building2 size={28} color="#D4AF37" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-lg md:text-xl font-bold truncate" style={{ color: title }}>
                {matriz.nome || 'Escritório'}
              </span>
              <span
                className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md"
                style={{ background: 'rgba(212,175,55,0.18)', color: '#D4AF37' }}
              >
                Matriz
              </span>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs" style={{ color: muted }}>
              {matriz.cnpj && <span>CNPJ {mascaraCNPJ(matriz.cnpj)}</span>}
              {cidadeUf && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={12} /> {cidadeUf}
                </span>
              )}
              <span>Plano {data.plano.nome}</span>
            </div>
            {data.podeGerenciarGrupo && (
              <Link
                href={`/escritorio/${matriz.id}?tab=equipe`}
                data-tour="escritorio-convites"
                className="inline-flex items-center gap-1.5 mt-3 text-xs font-bold"
                style={{ color: '#D4AF37' }}
              >
                <Users size={13} /> Convites e equipe
              </Link>
            )}
          </div>
        </div>
      </GlassCard>
      </div>

      {/* Filtro + cards */}
      <div className="flex flex-wrap gap-2 mb-3">
        {[
          { id: 'todos', label: 'Todos' },
          { id: 'matriz', label: 'Só matriz' },
          ...filiaisFiltro.map((f) => ({ id: f.id, label: f.nome || 'Filial' })),
        ].map((opt) => {
          const active = filtro === opt.id
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFiltro(opt.id)}
              className="px-3 py-1.5 rounded-full text-xs font-medium"
              style={{
                background: active
                  ? isLight
                    ? '#FFF8E7'
                    : 'rgba(212,175,55,0.15)'
                  : 'transparent',
                color: active ? '#D4AF37' : muted,
                border: active
                  ? '1px solid rgba(212,175,55,0.35)'
                  : isLight
                    ? '1px solid #E8E8E8'
                    : '1px solid rgba(255,255,255,0.08)',
              }}
            >
              {opt.label}
            </button>
          )
        })}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6" data-tour="escritorio-membros">
        {stats.map((s) => (
          <GlassCard key={s.label} className="p-3 md:p-4">
            <div className="text-[11px] mb-1" style={{ color: muted }}>
              {s.label}
            </div>
            <div className="text-xl font-bold" style={{ color: title }}>
              {s.value}
            </div>
          </GlassCard>
        ))}
      </div>

      {data.plano.escopoCota === 'office' && (
        <p className="text-xs mb-4" style={{ color: muted }}>
          Cota compartilhada do grupo ({data.plano.nome}
          {data.plano.peticoesLimite > 0
            ? ` · até ${data.plano.peticoesLimite} petições/mês`
            : ' · uso ilimitado'}
          ). Consumo por unidade abaixo nos cards.
        </p>
      )}

      <h2 className="text-sm font-semibold mb-3" style={{ color: title }}>
        Unidades
      </h2>

      <div className="space-y-3">
        {unidades.map((u) => {
          const isAtivo = ativoId === u.id
          const cons = data.consumoPorUnidade[u.id]
          return (
            <GlassCard
              key={u.id}
              gold={u.is_matriz}
              className="p-4"
            >
              <div className="flex flex-col md:flex-row md:items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="font-semibold truncate" style={{ color: title }}>
                      {u.nome}
                    </span>
                    <span
                      className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded"
                      style={{
                        background: u.is_matriz
                          ? 'rgba(212,175,55,0.18)'
                          : isLight
                            ? '#F3F4F6'
                            : 'rgba(255,255,255,0.06)',
                        color: u.is_matriz ? '#D4AF37' : muted,
                      }}
                    >
                      {u.is_matriz ? 'Matriz' : 'Filial'}
                    </span>
                    <span
                      className="text-[10px] px-1.5 py-0.5 rounded"
                      style={{
                        color: u.is_active === false ? '#EF4444' : '#16A34A',
                        background:
                          u.is_active === false
                            ? 'rgba(239,68,68,0.1)'
                            : 'rgba(22,163,74,0.1)',
                      }}
                    >
                      {u.is_active === false ? 'Inativa' : 'Ativa'}
                    </span>
                    {isAtivo && (
                      <span
                        className="text-[10px] inline-flex items-center gap-0.5"
                        style={{ color: '#D4AF37' }}
                      >
                        <Check size={12} /> Ativo para mim
                      </span>
                    )}
                  </div>
                  <div className="text-xs flex flex-wrap gap-x-3 gap-y-1" style={{ color: muted }}>
                    {[u.cidade, u.uf].filter(Boolean).join('/') || '—'}
                    {u.gestor_nome && (
                      <span className="inline-flex items-center gap-1">
                        <Users size={11} /> {u.gestor_nome}
                      </span>
                    )}
                    <span>{u.membros_count} membros</span>
                    <span>{u.clientes_count} clientes</span>
                    <span>{u.peticoes_mes} petições/mês</span>
                    {cons && data.plano.escopoCota === 'office' && (
                      <span>consumo: {cons.peticoes} petições</span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => router.push(`/escritorio/${u.id}`)}
                    className="px-3 py-2 rounded-xl text-xs font-medium"
                    style={{
                      border,
                      color: title,
                      background: isLight ? '#F9F9F9' : 'rgba(255,255,255,0.04)',
                    }}
                  >
                    Abrir
                  </button>
                  <button
                    type="button"
                    disabled={isAtivo || ativando === u.id || u.is_active === false}
                    onClick={() => void tornarAtivo(u.id)}
                    className="px-3 py-2 rounded-xl text-xs font-semibold disabled:opacity-40"
                    style={{
                      background: isAtivo ? 'transparent' : 'rgba(212,175,55,0.15)',
                      color: '#D4AF37',
                      border: '1px solid rgba(212,175,55,0.3)',
                    }}
                  >
                    {ativando === u.id ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : isAtivo ? (
                      'Ativo'
                    ) : (
                      'Tornar ativo para mim'
                    )}
                  </button>
                  {data.podeGerenciarGrupo && !u.is_matriz && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(u)
                        setModalOpen(true)
                      }}
                      className="px-3 py-2 rounded-xl text-xs"
                      style={{ color: muted }}
                    >
                      Editar
                    </button>
                  )}
                </div>
              </div>
            </GlassCard>
          )
        })}
      </div>

      <FilialModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        isLight={isLight}
        matriz={matriz}
        membros={membros}
        editing={editing}
        gestorIdInicial={editing ? (editing as UnidadeResumo).gestor_id : null}
        onSaved={() => void load()}
      />
    </PageContainer>
  )
}

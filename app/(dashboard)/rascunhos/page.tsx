'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { FileClock, Pencil, Search, Trash2 } from 'lucide-react'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageTitle } from '@/components/ui/PageTitle'
import { showToast } from '@/lib/ui/toast'
import { encontrarAgenteNoCatalogo, GRUPOS_AGENTES } from '@/lib/agentes/catalogo'
import type { RascunhoPecaResumo } from '@/lib/rascunhos-peca/tipos'
import { MarpleModal } from '@/components/ui/MarpleModalPortal'

function rotuloPeca(tipo: string): string {
  return encontrarAgenteNoCatalogo(tipo)?.agente.nome || tipo.replace(/-/g, ' ')
}

function formatarSalvoEm(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

const TIPOS_PECA = Array.from(
  new Set(GRUPOS_AGENTES.flatMap((g) => g.agentes.map((a) => a.key))),
).sort()

export default function RascunhosPage() {
  const [lista, setLista] = useState<RascunhoPecaResumo[]>([])
  const [busca, setBusca] = useState('')
  const [tipoFiltro, setTipoFiltro] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [isLight, setIsLight] = useState(false)
  const [renomearId, setRenomearId] = useState<string | null>(null)
  const [tituloRenomear, setTituloRenomear] = useState('')
  const [excluirId, setExcluirId] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const obs = new MutationObserver(check)
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const q = new URLSearchParams()
      if (tipoFiltro) q.set('tipo_peca', tipoFiltro)
      if (busca.trim()) q.set('busca', busca.trim())
      const res = await fetch(`/api/rascunhos-peca?${q.toString()}`, { credentials: 'include' })
      const json = (await res.json()) as { rascunhos?: RascunhoPecaResumo[] }
      setLista(json.rascunhos || [])
    } catch {
      showToast('Não foi possível carregar os rascunhos.')
    } finally {
      setCarregando(false)
    }
  }, [busca, tipoFiltro])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const listaFiltrada = useMemo(() => lista, [lista])

  async function confirmarRenomear() {
    if (!renomearId || !tituloRenomear.trim()) return
    setSalvando(true)
    try {
      const res = await fetch(`/api/rascunhos-peca/${renomearId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ titulo: tituloRenomear.trim() }),
      })
      if (!res.ok) {
        showToast('Não foi possível renomear.')
        return
      }
      showToast('Rascunho renomeado.')
      setRenomearId(null)
      void carregar()
      window.dispatchEvent(new Event('marple:rascunhos-atualizados'))
    } finally {
      setSalvando(false)
    }
  }

  async function confirmarExcluir() {
    if (!excluirId) return
    setSalvando(true)
    try {
      const res = await fetch(`/api/rascunhos-peca/${excluirId}`, { method: 'DELETE' })
      if (!res.ok) {
        showToast('Não foi possível excluir.')
        return
      }
      showToast('Rascunho excluído.')
      setExcluirId(null)
      void carregar()
      window.dispatchEvent(new Event('marple:rascunhos-atualizados'))
    } finally {
      setSalvando(false)
    }
  }

  const border = isLight ? '#E5E7EB' : 'rgba(255,255,255,0.1)'
  const muted = isLight ? '#6B7280' : '#9CA3AF'

  return (
    <PageContainer
      title={<PageTitle icon={FileClock} accent="Rascunhos" />}
      subtitle="Formulários de peças salvos para continuar depois. Somente você vê seus rascunhos."
      backFallback="/gerar-peca"
    >
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 opacity-50"
            aria-hidden
          />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por cliente ou peça"
            className="w-full rounded-xl pl-9 pr-3 py-2.5 text-sm border"
            style={{
              borderColor: border,
              background: isLight ? '#FFFFFF' : '#121212',
              color: isLight ? '#18213A' : '#FAFAFA',
            }}
          />
        </div>
        <select
          value={tipoFiltro}
          onChange={(e) => setTipoFiltro(e.target.value)}
          className="rounded-xl px-3 py-2.5 text-sm border min-w-[12rem]"
          style={{
            borderColor: border,
            background: isLight ? '#FFFFFF' : '#121212',
            color: isLight ? '#18213A' : '#FAFAFA',
          }}
          aria-label="Filtrar por tipo de peça"
        >
          <option value="">Todas as peças</option>
          {TIPOS_PECA.map((t) => (
            <option key={t} value={t}>
              {rotuloPeca(t)}
            </option>
          ))}
        </select>
      </div>

      {carregando ? (
        <p className="text-sm" style={{ color: muted }}>
          Carregando…
        </p>
      ) : listaFiltrada.length === 0 ? (
        <p className="text-sm" style={{ color: muted }}>
          Nenhum rascunho salvo. Em Gerar peça, use &quot;Salvar rascunho&quot; no formulário.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {listaFiltrada.map((r) => (
            <li
              key={r.id}
              className="rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3"
              style={{
                borderColor: border,
                background: isLight ? '#FFFFFF' : 'rgba(255,255,255,0.03)',
              }}
            >
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm truncate" style={{ color: isLight ? '#18213A' : '#FAFAFA' }}>
                  {r.titulo || rotuloPeca(r.tipo_peca)}
                </p>
                <p className="text-xs mt-1" style={{ color: muted }}>
                  {rotuloPeca(r.tipo_peca)} · {r.cliente_nome || 'Sem cliente'} ·{' '}
                  {formatarSalvoEm(r.updated_at)}
                  {r.campos_faltando > 0
                    ? ` · faltam ${r.campos_faltando} campos obrigatórios`
                    : ' · pronto para gerar'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <Link
                  href={`/gerar-peca?tab=fluxos&peca_rascunho=${r.id}`}
                  className="peticao-btn-primary text-xs px-3 py-2"
                >
                  Continuar
                </Link>
                <button
                  type="button"
                  className="peticao-btn-secondary text-xs px-3 py-2 inline-flex items-center gap-1"
                  onClick={() => {
                    setRenomearId(r.id)
                    setTituloRenomear(r.titulo)
                  }}
                >
                  <Pencil size={14} aria-hidden />
                  Renomear
                </button>
                <button
                  type="button"
                  className="peticao-btn-secondary text-xs px-3 py-2 inline-flex items-center gap-1"
                  onClick={() => setExcluirId(r.id)}
                >
                  <Trash2 size={14} aria-hidden />
                  Excluir
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <MarpleModal
        open={Boolean(renomearId)}
        onClose={() => setRenomearId(null)}
        title="Renomear rascunho"
        footer={
          <RascunhoModalFooter
            onCancel={() => setRenomearId(null)}
            onConfirm={() => void confirmarRenomear()}
            salvando={salvando}
            confirmLabel="Salvar nome"
          />
        }
      >
        <input
          type="text"
          value={tituloRenomear}
          onChange={(e) => setTituloRenomear(e.target.value)}
          className="w-full rounded-xl px-3 py-2.5 text-sm border"
          style={{
            borderColor: border,
            background: isLight ? '#FFFFFF' : '#121212',
            color: isLight ? '#18213A' : '#FAFAFA',
          }}
          maxLength={200}
          autoFocus
        />
      </MarpleModal>

      <MarpleModal
        open={Boolean(excluirId)}
        onClose={() => setExcluirId(null)}
        title="Excluir rascunho?"
        footer={
          <RascunhoModalFooter
            onCancel={() => setExcluirId(null)}
            onConfirm={() => void confirmarExcluir()}
            salvando={salvando}
            confirmLabel="Excluir"
            danger
          />
        }
      >
        <p className="text-sm" style={{ color: muted }}>
          Esta ação não pode ser desfeita. O formulário salvo será removido.
        </p>
      </MarpleModal>
    </PageContainer>
  )
}

function RascunhoModalFooter({
  onCancel,
  onConfirm,
  salvando,
  confirmLabel,
  danger,
}: {
  onCancel: () => void
  onConfirm: () => void
  salvando: boolean
  confirmLabel: string
  danger?: boolean
}) {
  return (
    <div className="flex justify-end gap-2 w-full">
      <button type="button" className="peticao-btn-secondary" onClick={onCancel} disabled={salvando}>
        Cancelar
      </button>
      <button
        type="button"
        className={danger ? 'peticao-btn-secondary' : 'peticao-btn-primary'}
        onClick={onConfirm}
        disabled={salvando}
        style={danger ? { color: '#ef4444', borderColor: 'rgba(239,68,68,0.5)' } : undefined}
      >
        {salvando ? 'Aguarde…' : confirmLabel}
      </button>
    </div>
  )
}
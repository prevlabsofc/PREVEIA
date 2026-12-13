'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Loader2, Save } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { PageContainer } from '@/components/layout/PageContainer'
import { showToast } from '@/lib/ui/toast'
import {
  FUNCOES_CATALOGO,
  emitirPersonalizacaoAtualizada,
  type DefinicaoFuncao,
  type FuncoesAtivasMap,
} from '@/lib/personalizacao'
import { useLawyerProfile } from '@/components/providers/ProfileProvider'

type EscopoUi = 'office' | 'user'

export default function PersonalizacaoPage() {
  const { lawyer } = useLawyerProfile()
  const [isLight, setIsLight] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [escopo, setEscopo] = useState<EscopoUi>('user')
  const [officeMap, setOfficeMap] = useState<FuncoesAtivasMap>({})
  const [userMap, setUserMap] = useState<FuncoesAtivasMap>({})
  const [efetivo, setEfetivo] = useState<FuncoesAtivasMap>({})
  const [docs, setDocs] = useState<{ chave: string; label: string; ativo: boolean }[]>([])
  const [isDono, setIsDono] = useState(false)

  useEffect(() => {
    const check = () =>
      setIsLight(document.documentElement.classList.contains('light'))
    check()
    const obs = new MutationObserver(check)
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
    return () => obs.disconnect()
  }, [])

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/personalizacao')
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'erro')
      setOfficeMap(json.office || {})
      setUserMap(json.user || {})
      setEfetivo(json.efetivo || {})
      const dono =
        lawyer?.office_role === 'owner' || !lawyer?.office_id
      setIsDono(Boolean(dono))
      // Docs: chaves doc:* já no office/user
      const docKeys = new Set(
        [
          ...Object.keys(json.office || {}),
          ...Object.keys(json.user || {}),
        ].filter((k) => k.startsWith('doc:')),
      )
      setDocs(
        [...docKeys].map((chave) => ({
          chave,
          label: chave.replace(/^doc:/, ''),
          ativo: (json.efetivo || {})[chave] !== false,
        })),
      )
      if (dono) setEscopo('office')
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Falha ao carregar', 'erro')
    } finally {
      setLoading(false)
    }
  }, [lawyer?.office_id, lawyer?.office_role])

  useEffect(() => {
    void carregar()
  }, [carregar])

  function mapaAtual(): FuncoesAtivasMap {
    return escopo === 'office' ? { ...officeMap } : { ...userMap }
  }

  function setMapa(chave: string, ativo: boolean) {
    if (escopo === 'office') {
      setOfficeMap((m) => ({ ...m, [chave]: ativo }))
    } else {
      setUserMap((m) => ({ ...m, [chave]: ativo }))
    }
  }

  function officeDesligou(chave: string): boolean {
    return officeMap[chave] === false
  }

  async function salvar() {
    setSaving(true)
    try {
      const mapa = mapaAtual()
      const itens: { chave: string; ativo: boolean }[] = FUNCOES_CATALOGO.map(
        (f) => ({
          chave: f.chave as string,
          ativo: mapa[f.chave] !== false,
        }),
      )
      for (const d of docs) {
        itens.push({ chave: d.chave, ativo: d.ativo })
      }
      const res = await fetch('/api/personalizacao', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ escopo, itens }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'erro')
      setOfficeMap(json.office || {})
      setUserMap(json.user || {})
      setEfetivo(json.efetivo || {})
      emitirPersonalizacaoAtualizada(json.efetivo)
      showToast('Personalização salva', 'ok')
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Falha ao salvar', 'erro')
    } finally {
      setSaving(false)
    }
  }

  const muted = isLight ? '#5E5E5E' : '#888'
  const text = isLight ? '#1E1E1E' : '#fff'

  const porCategoria = FUNCOES_CATALOGO.reduce<Record<string, DefinicaoFuncao[]>>(
    (acc, f) => {
      ;(acc[f.categoria] ||= []).push(f)
      return acc
    },
    {},
  )

  return (
    <PageContainer>
      <div className="flex items-center gap-3 mb-6">
        <Link
          href="/configuracoes"
          className="inline-flex items-center gap-1 text-sm"
          style={{ color: muted }}
        >
          <ArrowLeft size={16} /> Configurações
        </Link>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: text }}>
            Personalização
          </h1>
          <p className="text-sm mt-1" style={{ color: muted }}>
            Desligue funções e documentos que o escritório não usa. O que some do
            menu some também dos atalhos e do chat.
          </p>
        </div>
        <button
          type="button"
          disabled={saving || loading}
          onClick={() => void salvar()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold"
          style={{
            background: 'linear-gradient(135deg,#D4AF37,#B8962E)',
            color: '#1a1a1a',
          }}
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          Salvar
        </button>
      </div>

      <div className="flex gap-2 mb-5">
        {isDono && (
          <button
            type="button"
            onClick={() => setEscopo('office')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold"
            style={{
              background:
                escopo === 'office' ? 'rgba(212,175,55,0.2)' : 'transparent',
              color: escopo === 'office' ? '#D4AF37' : muted,
              border: '1px solid rgba(212,175,55,0.25)',
            }}
          >
            Escritório inteiro
          </button>
        )}
        <button
          type="button"
          onClick={() => setEscopo('user')}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold"
          style={{
            background: escopo === 'user' ? 'rgba(212,175,55,0.2)' : 'transparent',
            color: escopo === 'user' ? '#D4AF37' : muted,
            border: '1px solid rgba(212,175,55,0.25)',
          }}
        >
          Só para mim
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="animate-spin" style={{ color: muted }} />
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(porCategoria).map(([cat, funcoes]) => (
            <GlassCard key={cat}>
              <h2
                className="text-xs font-bold tracking-[0.15em] uppercase mb-4"
                style={{ color: muted }}
              >
                {cat}
              </h2>
              <ul className="space-y-3">
                {funcoes.map((f) => {
                  const mapa = mapaAtual()
                  const ligado = mapa[f.chave] !== false
                  const bloqueadoOffice =
                    escopo === 'user' && officeDesligou(f.chave)
                  const locked = Boolean(f.locked)
                  return (
                    <li
                      key={f.chave}
                      className="flex items-center justify-between gap-3 py-1"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium" style={{ color: text }}>
                          {f.label}
                          {locked && (
                            <span className="ml-2 text-[10px]" style={{ color: muted }}>
                              obrigatório
                            </span>
                          )}
                        </div>
                        {bloqueadoOffice && (
                          <div className="text-[11px]" style={{ color: '#EF4444' }}>
                            Desligado pelo escritório
                          </div>
                        )}
                        {!bloqueadoOffice && efetivo[f.chave] === false && (
                          <div className="text-[11px]" style={{ color: muted }}>
                            Inativo no menu
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={ligado}
                        disabled={locked || bloqueadoOffice}
                        onClick={() => setMapa(f.chave, !ligado)}
                        className="relative w-11 h-6 rounded-full transition-colors disabled:opacity-40"
                        style={{
                          background: ligado
                            ? 'rgba(212,175,55,0.85)'
                            : isLight
                              ? 'rgba(0,0,0,0.15)'
                              : 'rgba(255,255,255,0.15)',
                        }}
                      >
                        <span
                          className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform"
                          style={{
                            transform: ligado ? 'translateX(20px)' : 'translateX(0)',
                          }}
                        />
                      </button>
                    </li>
                  )
                })}
              </ul>
            </GlassCard>
          ))}

          {docs.length > 0 && (
            <GlassCard>
              <h2
                className="text-xs font-bold tracking-[0.15em] uppercase mb-4"
                style={{ color: muted }}
              >
                Documentos / PDFs padrão
              </h2>
              <ul className="space-y-3">
                {docs.map((d, i) => (
                  <li
                    key={d.chave}
                    className="flex items-center justify-between gap-3"
                  >
                    <span className="text-sm" style={{ color: text }}>
                      {d.label}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={d.ativo}
                      onClick={() => {
                        setDocs((arr) =>
                          arr.map((x, j) =>
                            j === i ? { ...x, ativo: !x.ativo } : x,
                          ),
                        )
                      }}
                      className="relative w-11 h-6 rounded-full"
                      style={{
                        background: d.ativo
                          ? 'rgba(212,175,55,0.85)'
                          : isLight
                            ? 'rgba(0,0,0,0.15)'
                            : 'rgba(255,255,255,0.15)',
                      }}
                    >
                      <span
                        className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform"
                        style={{
                          transform: d.ativo ? 'translateX(20px)' : 'translateX(0)',
                        }}
                      />
                    </button>
                  </li>
                ))}
              </ul>
            </GlassCard>
          )}
        </div>
      )}
    </PageContainer>
  )
}

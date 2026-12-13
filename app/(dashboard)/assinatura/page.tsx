'use client'

/**
 * Meu plano — barras de consumo, pacotes extras, histórico do mês e upgrade (F1-06 / F1-07).
 */

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createBrowserClient } from '@supabase/ssr'
import { Check, CreditCard, Zap } from 'lucide-react'
import { FadeUp } from '@/components/motion/Stagger'
import { PageTitle } from '@/components/ui/PageTitle'
import { showToast } from '@/lib/ui/toast'
import { fetchJson } from '@/lib/http'
import {
  LIMITES_POR_PLANO,
  PLANOS_COMERCIAIS,
  beneficiosComerciaisDoPlano,
  normalizarPlano,
  precoAnualDoPlano,
  precoMensalDoPlano,
  type PlanoLimiteId,
} from '@/lib/planos/limites'
import {
  REGRA_CANCELAMENTO_ASSINATURA,
  rotuloDescontoAnual,
} from '@/lib/pagamentos/constantes'
import {
  formatarPrecoBrl,
  listarPacotesComerciais,
  precoNoCartao,
  urlCheckoutPacote,
  type PacoteAvulsoDef,
} from '@/lib/planos/pacotes'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

const GOLD = '#D4AF37' /* --action-primary */
const TINTA = '#18213A'
const CREME = '#FBF7EE'

type Barra = {
  usado: number
  limite: number | null
  pct?: number
  aoAtingir?: string
  pacoteExtra?: number
}

type HistoricoItem = {
  id: string
  tipo: string
  quantidade: number
  origem: string | null
  referencia: string | null
  created_at: string
}

type ConsumoMeuPlano = {
  plan?: string
  planNome?: string
  ilimitado?: boolean
  podeComprarPacote?: boolean
  peticoes?: Barra
  mensagens?: Barra
  pdfs?: Barra
  imagens?: Barra
  leitura?: Barra
  armazenamento?: Barra
  memoriaIa?: Barra
  aviso80?: string[]
  aviso100?: string[]
  avisoRecursos80?: string[]
  avisoRecursos100?: string[]
  historico?: HistoricoItem[]
  indisponivel?: boolean
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`
  return `${(n / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

function rotuloTipoEvento(tipo: string): string {
  const map: Record<string, string> = {
    peticao: 'Petição',
    mensagem: 'Mensagem',
    anexo: 'Anexo',
    contrato_ia: 'Contrato IA',
  }
  return map[tipo] || tipo
}

function BarraUso(props: {
  titulo: string
  barra: Barra | undefined
  formatUsado?: (n: number) => string
  formatLimite?: (n: number) => string
  isLight: boolean
  hrefPacote?: string
  /** Enquanto a API de consumo não responde, não mostrar "sem teto". */
  carregando?: boolean
}) {
  const { titulo, barra, isLight, hrefPacote, carregando } = props
  const usado = barra?.usado ?? 0
  const limite = barra?.limite
  const pct =
    limite != null && limite > 0
      ? Math.min(100, Math.round((usado / limite) * 100))
      : 0
  const urgente = limite != null && limite > 0 && pct >= 100
  const near = !urgente && limite != null && limite > 0 && pct >= 80
  const textMain = isLight ? TINTA : '#fff'
  const textMuted = isLight ? '#5E5E5E' : '#888'
  const track = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)'
  const barColor = urgente
    ? 'linear-gradient(90deg, #EF4444, #F87171)'
    : near
      ? 'linear-gradient(90deg, #F59E0B, #FBBF24)'
      : 'linear-gradient(90deg, #D4AF37, #F0D060)'
  const fmtU = props.formatUsado || ((n: number) => String(n))
  const fmtL = props.formatLimite || ((n: number) => String(n))

  return (
    <div
      className="p-4 rounded-xl"
      style={{
        background: isLight ? '#fff' : 'rgba(255,255,255,0.03)',
        border: `1px solid ${
          urgente
            ? 'rgba(239,68,68,0.4)'
            : near
              ? 'rgba(245,158,11,0.45)'
              : isLight
                ? '#E8E4D9'
                : 'rgba(255,255,255,0.08)'
        }`,
      }}
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-semibold" style={{ color: textMain }}>
          {titulo}
        </span>
        <span className="text-xs" style={{ color: textMuted }}>
          {carregando || barra == null
            ? 'carregando'
            : limite == null
              ? `${fmtU(usado)} · sem teto`
              : `${fmtU(usado)} / ${fmtL(limite)}`}
          {!carregando && barra != null && near && !urgente ? ' · 80%+' : ''}
          {!carregando && barra != null && urgente ? ' · limite' : ''}
        </span>
      </div>
      {limite != null && limite > 0 && (
        <div className="w-full rounded-full mb-2" style={{ height: 6, background: track }}>
          <div
            className="h-full rounded-full"
            style={{ width: `${pct}%`, background: barColor }}
          />
        </div>
      )}
      {barra?.aoAtingir && (
        <p className="text-[11px] leading-snug mb-2" style={{ color: textMuted }}>
          Ao atingir: {barra.aoAtingir}
        </p>
      )}
      {(near || urgente) && hrefPacote && (
        <Link
          href={hrefPacote}
          className="inline-flex text-[11px] font-bold px-2.5 py-1 rounded-lg"
          style={{ background: GOLD, color: TINTA }}
        >
          Comprar pacote
        </Link>
      )}
    </div>
  )
}

function CardPacote(props: {
  pacote: PacoteAvulsoDef
  isLight: boolean
}) {
  const { pacote, isLight } = props
  const cartao = precoNoCartao(pacote.precoBrl)
  const href =
    pacote.tipo === 'armazenamento'
      ? urlCheckoutPacote({ tipo: 'armazenamento' })
      : pacote.tipo === 'peticao'
        ? urlCheckoutPacote({ tipo: 'peticoes', qtd: pacote.quantidade })
        : urlCheckoutPacote({ tipo: 'mensagens', qtd: pacote.quantidade })

  return (
    <Link
      href={href}
      className="block p-3 rounded-xl transition-opacity hover:opacity-90"
      style={{
        background: isLight ? '#fff' : 'rgba(255,255,255,0.03)',
        border: `1px solid ${isLight ? '#E8E4D9' : 'rgba(255,255,255,0.08)'}`,
      }}
    >
      <div
        className="text-sm font-semibold mb-1"
        style={{ color: isLight ? TINTA : '#fff' }}
      >
        {pacote.label}
      </div>
      <div className="text-xs" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
        Pix {formatarPrecoBrl(pacote.precoBrl)}
        {pacote.recorrente ? '/mês' : ''}
        {' · '}
        Cartão {formatarPrecoBrl(cartao)}
        {pacote.recorrente ? '/mês' : ''}
      </div>
    </Link>
  )
}

export default function AssinaturaPage() {
  const [lawyer, setLawyer] = useState<{
    plan?: string
    trial_expires_at?: string
    asaas_subscription_id?: string
    stripe_subscription_id?: string
  } | null>(null)
  const [planoEfetivoId, setPlanoEfetivoId] = useState<PlanoLimiteId | null>(null)
  const [planoEfetivoNome, setPlanoEfetivoNome] = useState<string | null>(null)
  const [consumo, setConsumo] = useState<ConsumoMeuPlano | null>(null)
  const [consumoCarregando, setConsumoCarregando] = useState(true)
  const [anual, setAnual] = useState(false)
  const [pagamentos, setPagamentos] = useState<
    { plan?: string; amount?: number; created_at: string }[]
  >([])
  const [isLight, setIsLight] = useState(false)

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
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return
      const { data } = await supabase
        .from('lawyers')
        .select('*')
        .eq('id', user.id)
        .maybeSingle()
      setLawyer(
        data
          ? {
              plan: data.plan ?? undefined,
              trial_expires_at: data.trial_expires_at ?? undefined,
              stripe_subscription_id: data.stripe_subscription_id ?? undefined,
            }
          : null,
      )
      const { data: pays } = await supabase
        .from('payments')
        .select('*')
        .eq('lawyer_id', user.id)
        .order('created_at', { ascending: false })
        .limit(10)
      setPagamentos(
        (pays || []) as unknown as {
          plan?: string
          amount?: number
          created_at: string
        }[],
      )

      const res = await fetchJson<ConsumoMeuPlano>('/api/consumo?historico=1', {
        toast: false,
        friendlyError: 'consumo',
      })
      if (res.ok && !res.data?.indisponivel) {
        setConsumo(res.data)
        const id = normalizarPlano(res.data.plan || data?.plan)
        setPlanoEfetivoId(id)
        setPlanoEfetivoNome(
          res.data.planNome || LIMITES_POR_PLANO[id]?.nome || id,
        )
      } else if (data?.plan) {
        const id = normalizarPlano(data.plan)
        setPlanoEfetivoId(id)
        setPlanoEfetivoNome(LIMITES_POR_PLANO[id]?.nome || id)
      }
      setConsumoCarregando(false)
    }
    void load()
  }, [])

  async function cancelarAssinatura() {
    if (
      !confirm(
        'Tem certeza que deseja cancelar? Você ainda terá acesso até o fim do período pago.',
      )
    )
      return
    const {
      data: { session },
    } = await supabase.auth.getSession()
    const res = await fetch('/api/cancelar-assinatura', {
      method: 'POST',
      headers: { Authorization: `Bearer ${session?.access_token}` },
    })
    const data = await res.json()
    if (data.ok)
      showToast(
        'Assinatura cancelada. Você ainda tem acesso até o fim do período.',
      )
    else showToast(data.error || 'Erro ao cancelar')
  }

  const trialDays = lawyer?.trial_expires_at
    ? Math.max(
        0,
        Math.ceil(
          (new Date(lawyer.trial_expires_at).getTime() - Date.now()) / 86400000,
        ),
      )
    : 0

  const textMain = isLight ? TINTA : '#fff'
  const textMuted = isLight ? '#5E5E5E' : '#888'
  const cardBg = isLight ? '#fff' : 'rgba(255,255,255,0.03)'
  const cardBorder = isLight ? '#E8E4D9' : 'rgba(255,255,255,0.08)'
  const comerciais = listarPacotesComerciais()
  const podePacote = Boolean(consumo?.podeComprarPacote)
  const ilimitado = Boolean(consumo?.ilimitado)
  const avisos =
    [
      ...(consumo?.aviso100 || []).map((t) => `100% ${t}`),
      ...(consumo?.avisoRecursos100 || []).map((t) => `100% ${t}`),
      ...(consumo?.aviso80 || []).map((t) => `80% ${t}`),
      ...(consumo?.avisoRecursos80 || []).map((t) => `80% ${t}`),
    ].slice(0, 6)

  return (
    <div
      className="px-4 sm:px-6 py-5 max-w-6xl mx-auto"
      style={{ background: isLight ? CREME : 'transparent' }}
    >
      <div id="meu-plano" className="mb-8 scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black mb-1">
              <PageTitle icon={CreditCard} lead="Meu" accent="plano" iconSize={28} />
            </h1>
            <p style={{ color: textMuted, fontSize: 13 }}>
              {(planoEfetivoId || normalizarPlano(lawyer?.plan)) === 'trial'
                ? `Teste — ${trialDays} dias restantes.`
                : `Plano atual: ${
                    planoEfetivoNome ||
                    LIMITES_POR_PLANO[
                      planoEfetivoId ||
                        normalizarPlano(lawyer?.plan) ||
                        'trial'
                    ]?.nome
                  }`}
              {ilimitado ? ' · Uso ilimitado' : ''}
            </p>
          </div>
          <Link
            href="#upgrade"
            className="btn-gold inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold"
          >
            <Zap size={14} /> Fazer upgrade
          </Link>
        </div>

        {avisos.length > 0 && !ilimitado && (
          <div
            className="mb-4 p-3 rounded-xl text-sm"
            style={{
              background: 'rgba(245,158,11,0.12)',
              border: '1px solid rgba(245,158,11,0.35)',
              color: isLight ? '#92400E' : '#FBBF24',
            }}
          >
            Aviso de cota: {avisos.join(' · ')}.{' '}
            {podePacote && (
              <Link
                href={urlCheckoutPacote({ tipo: 'peticoes', qtd: 50 })}
                className="font-bold underline"
              >
                Comprar pacote
              </Link>
            )}
            {' · '}
            <Link href="#upgrade" className="font-bold underline">
              Upgrade
            </Link>
          </div>
        )}

        {!ilimitado && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
            <BarraUso
              titulo="Petições"
              carregando={consumoCarregando}
              barra={
                consumo?.peticoes
                  ? {
                      ...consumo.peticoes,
                      aoAtingir:
                        'Não será possível gerar novas petições até comprar pacote, upgrade ou o próximo mês.',
                    }
                  : undefined
              }
              isLight={isLight}
              hrefPacote={
                podePacote
                  ? urlCheckoutPacote({ tipo: 'peticoes', qtd: 50 })
                  : undefined
              }
            />
            <BarraUso
              titulo="Mensagens"
              carregando={consumoCarregando}
              barra={
                consumo?.mensagens
                  ? {
                      ...consumo.mensagens,
                      aoAtingir:
                        'O chat com IA fica bloqueado até comprar pacote, upgrade ou o próximo mês.',
                    }
                  : undefined
              }
              isLight={isLight}
              hrefPacote={
                podePacote
                  ? urlCheckoutPacote({ tipo: 'mensagens', qtd: 500 })
                  : undefined
              }
            />
            <BarraUso
              titulo="PDFs"
              carregando={consumoCarregando}
              barra={consumo?.pdfs}
              isLight={isLight}
            />
            <BarraUso
              titulo="Imagens"
              carregando={consumoCarregando}
              barra={consumo?.imagens}
              isLight={isLight}
            />
            <BarraUso
              titulo="Leitura / OCR"
              carregando={consumoCarregando}
              barra={consumo?.leitura}
              isLight={isLight}
            />
            <BarraUso
              titulo="Armazenamento"
              carregando={consumoCarregando}
              barra={consumo?.armazenamento}
              isLight={isLight}
              formatUsado={formatBytes}
              formatLimite={formatBytes}
              hrefPacote={
                podePacote
                  ? urlCheckoutPacote({ tipo: 'armazenamento' })
                  : undefined
              }
            />
            <BarraUso
              titulo="Memória da IA"
              carregando={consumoCarregando}
              barra={consumo?.memoriaIa}
              isLight={isLight}
            />
          </div>
        )}

        {ilimitado && (
          <div
            className="mb-6 p-4 rounded-xl text-sm"
            style={{
              background: cardBg,
              border: `1px solid ${cardBorder}`,
              color: textMain,
            }}
          >
            Uso ilimitado neste plano.
          </div>
        )}

        {podePacote && (
          <div className="mb-8">
            <h2
              className="text-base font-bold mb-2"
              style={{ color: textMain }}
            >
              Pacotes extras
            </h2>
            <p className="text-xs mb-3" style={{ color: textMuted }}>
              Pix pelo preço cheio. No cartão a taxa Asaas é repassada.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 mb-3">
              {comerciais.peticoes.map((p) => (
                <CardPacote key={p.id} pacote={p} isLight={isLight} />
              ))}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
              {comerciais.mensagens.map((p) => (
                <CardPacote key={p.id} pacote={p} isLight={isLight} />
              ))}
            </div>
            <div className="max-w-xs">
              <CardPacote
                pacote={comerciais.armazenamento}
                isLight={isLight}
              />
            </div>
          </div>
        )}

        <div className="mb-8">
          <h2
            className="text-base font-bold mb-3"
            style={{ color: textMain }}
          >
            Histórico deste mês
          </h2>
          {(consumo?.historico || []).length === 0 ? (
            <p className="text-sm" style={{ color: textMuted }}>
              Nenhum consumo registrado neste mês ainda.
            </p>
          ) : (
            <div className="space-y-2">
              {(consumo?.historico || []).map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between p-3 rounded-xl text-sm"
                  style={{
                    background: cardBg,
                    border: `1px solid ${cardBorder}`,
                  }}
                >
                  <div>
                    <div style={{ color: textMain }}>
                      {rotuloTipoEvento(h.tipo)} · {h.quantidade}
                      {h.origem ? ` · ${h.origem}` : ''}
                    </div>
                    <div className="text-xs" style={{ color: textMuted }}>
                      {new Date(h.created_at).toLocaleString('pt-BR')}
                      {h.referencia
                        ? ` · ref. ${h.referencia.slice(0, 8)}…`
                        : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div id="upgrade" className="text-center mb-5 scroll-mt-24">
        <h2
          className="text-2xl sm:text-3xl font-black mb-1"
          style={{ color: textMain }}
        >
          Escolha seu Plano
        </h2>
        <div className="flex items-center justify-center gap-3 mt-4">
          <span
            className="text-sm"
            style={{ color: anual ? textMuted : textMain }}
          >
            Mensal
          </span>
          <button
            type="button"
            onClick={() => setAnual(!anual)}
            className="w-11 h-6 rounded-full transition-all relative"
            style={{ background: anual ? GOLD : 'rgba(24,33,58,0.25)' }}
            aria-label="Alternar ciclo anual"
          >
            <div
              className="absolute top-1 w-4 h-4 rounded-full bg-white transition-all"
              style={{ left: anual ? 24 : 4 }}
            />
          </button>
          <span
            className="text-sm"
            style={{ color: anual ? textMain : textMuted }}
          >
            Anual
            {rotuloDescontoAnual() && (
              <span
                className="ml-1.5 text-[10px] px-2 py-0.5 rounded-md font-bold"
                style={{
                  background: isLight
                    ? 'rgba(217,162,27,0.15)'
                    : 'rgba(217,162,27,0.2)',
                  color: GOLD,
                }}
              >
                {rotuloDescontoAnual()}
              </span>
            )}
          </span>
        </div>
        <p className="mt-2 text-xs" style={{ color: textMuted }}>
          Cotas renovam todo mês, mesmo no anual. {REGRA_CANCELAMENTO_ASSINATURA}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 mb-6 items-stretch">
        {PLANOS_COMERCIAIS.map((id, i) => {
          const L = LIMITES_POR_PLANO[id]
          const isAtual =
            (planoEfetivoId || normalizarPlano(lawyer?.plan)) === id
          const preco = anual ? precoAnualDoPlano(id) : precoMensalDoPlano(id)
          const features = beneficiosComerciaisDoPlano(id)
          const destaque = id === 'plus'
          const cicloQ = anual ? 'anual' : 'mensal'

          return (
            <FadeUp
              key={id}
              index={i}
              className="p-4 rounded-2xl flex flex-col h-full min-h-[340px]"
              style={{
                background: cardBg,
                border: `1.5px solid ${
                  isAtual
                    ? GOLD
                    : destaque
                      ? 'rgba(217,162,27,0.45)'
                      : cardBorder
                }`,
              }}
            >
              <div className="mb-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div
                    className="text-xs font-bold tracking-wide uppercase"
                    style={{ color: GOLD }}
                  >
                    {L.nome}
                  </div>
                  {isAtual && (
                    <span
                      className="text-[10px] px-2 py-0.5 rounded-md font-bold"
                      style={{
                        background: 'rgba(217,162,27,0.18)',
                        color: GOLD,
                      }}
                    >
                      Atual
                    </span>
                  )}
                </div>
                <div
                  className="text-2xl font-black leading-tight"
                  style={{ color: textMain }}
                >
                  R$ {preco.toLocaleString('pt-BR')}
                </div>
                <div className="text-xs mt-0.5" style={{ color: textMuted }}>
                  /{anual ? 'ano' : 'mês'}
                </div>
              </div>

              <div className="flex-1 space-y-1.5 mb-3">
                {features.map((f) => (
                  <div
                    key={f}
                    className="flex items-start gap-2 text-xs leading-snug"
                    style={{ color: isLight ? '#3A3A3A' : '#ccc' }}
                  >
                    <Check
                      size={12}
                      color={GOLD}
                      className="flex-shrink-0 mt-0.5"
                    />
                    {f}
                  </div>
                ))}
              </div>

              {isAtual ? (
                <div className="mt-auto space-y-2">
                  <button
                    type="button"
                    disabled
                    className="w-full py-2.5 rounded-xl text-sm font-bold opacity-60"
                    style={{
                      background: 'rgba(24,33,58,0.08)',
                      color: textMuted,
                      border: `1px solid ${cardBorder}`,
                    }}
                  >
                    Plano atual
                  </button>
                  {(lawyer?.asaas_subscription_id ||
                    lawyer?.stripe_subscription_id) && (
                    <button
                      type="button"
                      onClick={() => void cancelarAssinatura()}
                      className="w-full py-2 rounded-xl text-xs font-medium"
                      style={{
                        border: '1px solid rgba(239,68,68,0.35)',
                        color: '#EF4444',
                      }}
                    >
                      Cancelar assinatura
                    </button>
                  )}
                </div>
              ) : (
                <Link
                  href={`/checkout/${id}?ciclo=${cicloQ}`}
                  className="mt-auto w-full py-2.5 rounded-xl text-sm font-bold text-center transition-opacity hover:opacity-90"
                  style={{
                    background: GOLD,
                    color: TINTA,
                  }}
                >
                  Assinar
                </Link>
              )}
            </FadeUp>
          )
        })}
      </div>

      {pagamentos.length > 0 && (
        <div id="historico" className="mt-4 scroll-mt-24">
          <h3
            className="text-base font-bold mb-3"
            style={{ color: textMain }}
          >
            Histórico de pagamentos
          </h3>
          <div className="space-y-2">
            {pagamentos.map((p, i) => (
              <div
                key={i}
                className="flex items-center justify-between p-3 rounded-xl"
                style={{
                  background: cardBg,
                  border: `1px solid ${cardBorder}`,
                }}
              >
                <div>
                  <div
                    className="text-sm font-medium"
                    style={{ color: textMain }}
                  >
                    {p.plan || 'Assinatura'}
                  </div>
                  <div className="text-xs" style={{ color: textMuted }}>
                    {new Date(p.created_at).toLocaleDateString('pt-BR')}
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className="text-sm font-bold"
                    style={{ color: '#16A34A' }}
                  >
                    R${' '}
                    {((p.amount || 0) / 100).toLocaleString('pt-BR', {
                      minimumFractionDigits: 2,
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

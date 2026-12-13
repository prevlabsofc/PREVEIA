'use client'

/**
 * Indique e ganhe (PROMPT Z4) — link, contadores e status das indicações.
 */

import { useEffect, useState } from 'react'
import { Check, Copy, Gift, Loader2, Users } from 'lucide-react'
import { PageTitle } from '@/components/ui/PageTitle'
import { showToast } from '@/lib/ui/toast'

const GOLD = '#D4AF37' /* --action-primary */
const TINTA = '#18213A'
const MUTED = '#5C6478'
const BORDER = '#E2E0D8'
const CARD = '#FFFFFF'
const BG = '#FBF7EE'

type Resumo = {
  codigo: string | null
  link: string | null
  total: number
  pendentes: number
  aguardando: number
  liberadas: number
  bloqueadas: number
  lista: Array<{
    id: string
    status: string
    created_at: string | null
    elegivel_em: string | null
    recompensa_liberada_em: string | null
  }>
  recompensa?: { tipo: string; valor: number }
  diasArrependimento?: number
  limiteRecompensasMes?: number
  error?: string
}

function rotuloStatus(s: string): string {
  switch (s) {
    case 'pendente':
      return 'Aguardando 1º pagamento'
    case 'aguardando_arrependimento':
      return 'Aguardando prazo de arrependimento'
    case 'liberada':
      return 'Recompensa liberada'
    case 'bloqueada':
      return 'Bloqueada (antifraude)'
    case 'cancelada':
      return 'Cancelada'
    default:
      return s
  }
}

export default function IndiquePage() {
  const [resumo, setResumo] = useState<Resumo | null>(null)
  const [loading, setLoading] = useState(true)
  const [copiado, setCopiado] = useState(false)

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const res = await fetch('/api/indicacao/resumo')
        const data = (await res.json()) as Resumo
        if (alive) setResumo(data)
      } catch {
        if (alive) setResumo({ codigo: null, link: null, total: 0, pendentes: 0, aguardando: 0, liberadas: 0, bloqueadas: 0, lista: [], error: 'falha_rede' })
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  async function copiarLink() {
    if (!resumo?.link) return
    try {
      await navigator.clipboard.writeText(resumo.link)
      setCopiado(true)
      showToast('Link copiado')
      setTimeout(() => setCopiado(false), 2000)
    } catch {
      showToast('Não foi possível copiar')
    }
  }

  const recompensaTxt =
    resumo?.recompensa?.tipo === 'creditos_peticao'
      ? `${resumo.recompensa.valor} créditos de petição`
      : `${resumo?.recompensa?.valor ?? 1} mês grátis`

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6" style={{ color: TINTA }}>
      <div className="mb-6">
        <p
          className="mb-1 text-[11px] font-bold uppercase tracking-wider"
          style={{ color: GOLD }}
        >
          Indique e ganhe
        </p>
        <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
          <PageTitle icon={Gift} lead="Compartilhe a" accent="Marple" iconSize={28} />
        </h1>
        <p className="mt-2 text-sm leading-relaxed" style={{ color: MUTED }}>
          Seu indicado precisa pagar a primeira mensalidade e passar do prazo de
          arrependimento ({resumo?.diasArrependimento ?? 7} dias). Depois você
          recebe {recompensaTxt}. Cotas mensais do indicado continuam mensais.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm" style={{ color: MUTED }}>
          <Loader2 className="animate-spin" size={16} /> Carregando…
        </div>
      ) : resumo?.error === 'migration_pendente' ? (
        <div
          className="rounded-xl p-4 text-sm"
          style={{ background: BG, border: `1px solid ${BORDER}` }}
        >
          Indicação ainda não disponível neste ambiente (migration pendente).
        </div>
      ) : (
        <>
          <section
            className="mb-4 rounded-xl p-5"
            style={{ background: CARD, border: `1px solid ${BORDER}` }}
          >
            <div className="mb-2 flex items-center gap-2 text-sm font-bold">
              <Gift size={16} color={GOLD} /> Seu link
            </div>
            <div
              className="flex flex-col gap-2 sm:flex-row sm:items-center"
            >
              <code
                className="flex-1 truncate rounded-lg px-3 py-2.5 text-[13px]"
                style={{ background: BG, border: `1px solid ${BORDER}` }}
              >
                {resumo?.link || '—'}
              </code>
              <button
                type="button"
                onClick={() => void copiarLink()}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-bold text-white"
                style={{ background: GOLD }}
                disabled={!resumo?.link}
              >
                {copiado ? <Check size={14} /> : <Copy size={14} />}
                {copiado ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            {resumo?.codigo && (
              <p className="mt-2 text-[12px]" style={{ color: MUTED }}>
                Código: <strong style={{ color: TINTA }}>{resumo.codigo}</strong>
              </p>
            )}
          </section>

          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                { label: 'Indicaram', value: resumo?.total ?? 0, icon: Users },
                { label: 'Pendentes', value: resumo?.pendentes ?? 0 },
                { label: 'Aguardando', value: resumo?.aguardando ?? 0 },
                { label: 'Recompensas', value: resumo?.liberadas ?? 0 },
              ] as const
            ).map((c) => (
              <div
                key={c.label}
                className="rounded-xl p-4"
                style={{ background: CARD, border: `1px solid ${BORDER}` }}
              >
                <p className="text-[11px] font-semibold uppercase" style={{ color: MUTED }}>
                  {c.label}
                </p>
                <p className="mt-1 text-2xl font-black">{c.value}</p>
              </div>
            ))}
          </div>

          <section
            className="rounded-xl p-5"
            style={{ background: CARD, border: `1px solid ${BORDER}` }}
          >
            <h2 className="mb-3 text-sm font-bold">Histórico recente</h2>
            {!resumo?.lista?.length ? (
              <p className="text-sm" style={{ color: MUTED }}>
                Nenhuma indicação ainda. Compartilhe seu link.
              </p>
            ) : (
              <ul className="space-y-2">
                {resumo.lista.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm"
                    style={{ background: BG }}
                  >
                    <span style={{ color: MUTED }}>
                      {item.created_at
                        ? new Date(item.created_at).toLocaleDateString('pt-BR')
                        : '—'}
                    </span>
                    <span className="font-medium">{rotuloStatus(item.status)}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-[11px] leading-relaxed" style={{ color: MUTED }}>
              Antifraude: não vale para mesmo CPF, OAB, CNPJ, cartão, IP ou
              dispositivo. Limite de {resumo?.limiteRecompensasMes ?? 10}{' '}
              recompensas por mês. Autoindicação bloqueada.
            </p>
          </section>
        </>
      )}
    </div>
  )
}

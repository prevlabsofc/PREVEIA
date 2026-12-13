'use client'

import {
  Suspense,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'
import Link from 'next/link'
import { useParams, useSearchParams, useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { QRCodeSVG as QRCode } from 'qrcode.react'
import { Check, Clock, Copy, Loader2, Lock, Shield } from 'lucide-react'
import {
  LIMITES_POR_PLANO,
  PLANOS_COMERCIAIS,
  normalizarPlano,
  precoAnualDoPlano,
  precoMensalDoPlano,
  type PlanoLimiteId,
} from '@/lib/planos/limites'
import {
  OPCOES_PACOTE_MENSAGENS,
  OPCOES_PACOTE_PETICOES,
  PRECOS_PACOTE_MENSAGENS,
  PRECOS_PACOTE_PETICOES,
  pacoteMensagens,
  pacotePeticoes,
  type PacoteMensagensQtd,
  type PacotePeticoesQtd,
} from '@/lib/planos/pacotes'
import {
  mascararCartao,
  mascararCelular,
  mascararCpfCnpj,
  mascararValidade,
  soDigitos,
  validarCpfCnpj,
  validarEmail,
} from '@/lib/pagamentos/validacao'
import {
  formatarPrecoBrl,
  precoCartaoComTaxa,
  precoPixCheio,
} from '@/lib/pagamentos/precos'
import {
  REGRA_CANCELAMENTO_ASSINATURA,
  rotuloDescontoAnual,
} from '@/lib/pagamentos/constantes'
import {
  FORM_ASTERISK_MUTED,
  FORM_ERROR_BORDER,
  FORM_ERROR_MSG,
  useSubmitValidation,
} from '@/lib/ui/form-validation'
import type { Database } from '@/lib/supabase/database.types'

/** Tokens Marple (Hotmart orange → gold) */
const GOLD = '#D9A21B'
const GOLD_HOVER = '#A8770F'
const TINTA = '#18213A'
const MUTED = '#5C6478'
const BORDER = '#E2E0D8'
const BG = '#FBF7EE'
const CARD = '#FFFFFF'
const FIELD_H = 44

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type AbaPagamento = 'cartao' | 'pix'

function formatBrl(n: number) {
  return formatarPrecoBrl(n)
}

/* ——— Ícones de bandeira / Pix (sem marca Hotmart) ——— */

function IconVisa({ h = 14 }: { h?: number }) {
  return (
    <svg height={h} viewBox="0 0 48 16" aria-hidden>
      <rect width="48" height="16" rx="2" fill="#1A1F71" />
      <text
        x="24"
        y="11.5"
        textAnchor="middle"
        fill="#fff"
        fontSize="9"
        fontWeight="700"
        fontFamily="Arial,sans-serif"
        fontStyle="italic"
      >
        VISA
      </text>
    </svg>
  )
}

function IconMastercard({ h = 16 }: { h?: number }) {
  return (
    <svg height={h} viewBox="0 0 28 18" aria-hidden>
      <circle cx="10" cy="9" r="7" fill="#EB001B" />
      <circle cx="18" cy="9" r="7" fill="#F79E1B" />
      <path
        d="M14 3.5a7 7 0 0 1 0 11 7 7 0 0 1 0-11z"
        fill="#FF5F00"
      />
    </svg>
  )
}

function IconElo({ h = 14 }: { h?: number }) {
  return (
    <svg height={h} viewBox="0 0 40 16" aria-hidden>
      <rect width="40" height="16" rx="2" fill="#000" />
      <text
        x="20"
        y="11.5"
        textAnchor="middle"
        fill="#FFCB05"
        fontSize="8"
        fontWeight="800"
        fontFamily="Arial,sans-serif"
      >
        elo
      </text>
    </svg>
  )
}

function IconAmex({ h = 14 }: { h?: number }) {
  return (
    <svg height={h} viewBox="0 0 40 16" aria-hidden>
      <rect width="40" height="16" rx="2" fill="#2E77BC" />
      <text
        x="20"
        y="11.5"
        textAnchor="middle"
        fill="#fff"
        fontSize="7"
        fontWeight="700"
        fontFamily="Arial,sans-serif"
      >
        AMEX
      </text>
    </svg>
  )
}

function IconPix({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden>
      <path
        fill="#32BCAD"
        d="M11.917 11.71a2.076 2.076 0 0 1-1.472-.609l-2.2-2.2a.392.392 0 0 0-.543 0l-2.21 2.21a2.075 2.075 0 0 1-1.472.608h-.418l2.796 2.8a1.953 1.953 0 0 0 2.766 0l2.8-2.808zm-9.813-3.23 1.631-1.635a.792.792 0 0 1 .543-.219.8.8 0 0 1 .547.223l2.2 2.2a.392.392 0 0 0 .543 0l2.2-2.2a.8.8 0 0 1 .547-.223h.006c.204 0 .4.081.543.223l1.629 1.629 1.776-1.776-2.8-2.808a1.953 1.953 0 0 0-2.766 0l-2.8 2.808zm11.16.52v.419a2.076 2.076 0 0 1-.609 1.472l-2.2 2.2a.392.392 0 0 0 0 .543l2.21 2.21c.39.39.901.608 1.472.608h.418l-2.796-2.8a1.953 1.953 0 0 1 0-2.766zm-5.55-10.16L5.92.836a1.953 1.953 0 0 0-2.766 0l-2.8 2.808.418.001c.55 0 1.093.213 1.472.608l2.21 2.21a.392.392 0 0 0 .543 0l2.2-2.2a2.076 2.076 0 0 1 1.472-.609h.006l-1.777-1.776z"
      />
    </svg>
  )
}

function IconCardOutline({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden
    >
      <rect x="2.5" y="5" width="19" height="14" rx="2" />
      <path d="M2.5 10h19" />
      <path d="M7 15h3" strokeLinecap="round" />
    </svg>
  )
}

function FieldLabel({
  children,
  required,
  asteriskColor,
}: {
  children: ReactNode
  required?: boolean
  asteriskColor?: string
}) {
  return (
    <label
      className="mb-1.5 block text-[12px] font-semibold leading-none"
      style={{ color: MUTED }}
    >
      {children}
      {required ? (
        <span style={{ color: asteriskColor || FORM_ASTERISK_MUTED }}> *</span>
      ) : null}
    </label>
  )
}

function FieldError({ message }: { message?: string | null }) {
  if (!message) return null
  return (
    <p className="mt-1.5 text-[11px]" style={{ color: '#EF4444' }}>
      {message}
    </p>
  )
}

function TextField(
  props: InputHTMLAttributes<HTMLInputElement> & {
    className?: string
    hasError?: boolean
  },
) {
  const { className = '', style, hasError, ...rest } = props
  return (
    <input
      {...rest}
      className={`w-full px-3 text-[14px] outline-none transition-colors focus:border-[color:var(--ck-focus)] ${className}`}
      style={{
        height: FIELD_H,
        borderRadius: 4,
        background: CARD,
        border: hasError ? FORM_ERROR_BORDER : `1px solid ${BORDER}`,
        color: TINTA,
        ['--ck-focus' as string]: GOLD,
        ...style,
      }}
    />
  )
}

function SelectField(
  props: SelectHTMLAttributes<HTMLSelectElement>,
) {
  const { className = '', style, children, ...rest } = props
  return (
    <select
      {...rest}
      className={`w-full px-3 text-[14px] outline-none ${className}`}
      style={{
        height: FIELD_H,
        borderRadius: 4,
        background: CARD,
        border: `1px solid ${BORDER}`,
        color: TINTA,
        ...style,
      }}
    >
      {children}
    </select>
  )
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2
      className="mb-3 text-[14px] font-bold tracking-wide"
      style={{ color: TINTA }}
    >
      {children}
    </h2>
  )
}

function ProductCard({
  nome,
  ciclo,
  preco,
  soPacote,
}: {
  nome: string
  ciclo: string
  preco: number
  soPacote: boolean
}) {
  return (
    <div
      className="flex gap-3 rounded-lg p-4"
      style={{
        background: CARD,
        border: `1px solid ${BORDER}`,
        boxShadow: '0 1px 2px rgba(24,33,58,0.04)',
      }}
    >
      <div
        className="flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded"
        style={{ background: '#F3EFE4' }}
      >
        <img
          src="/logo.png"
          alt=""
          className="h-10 w-10 object-contain"
        />
      </div>
      <div className="min-w-0 flex-1">
        <p
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: MUTED }}
        >
          {soPacote ? 'Pacote avulso' : 'Assinatura Marple'}
        </p>
        <p
          className="mt-0.5 truncate text-[15px] font-bold leading-snug"
          style={{ color: TINTA }}
        >
          {nome}
        </p>
        {!soPacote && (
          <p className="mt-0.5 text-[12px]" style={{ color: MUTED }}>
            Ciclo {ciclo}
          </p>
        )}
        <p
          className="mt-1 text-[16px] font-extrabold"
          style={{ color: TINTA }}
        >
          {formatBrl(preco)}
          {!soPacote && (
            <span
              className="ml-1 text-[12px] font-medium"
              style={{ color: MUTED }}
            >
              /{ciclo === 'anual' ? 'ano' : 'mês'}
            </span>
          )}
        </p>
      </div>
    </div>
  )
}

function OrderBumpBox({
  checked,
  onToggle,
  title,
  description,
  priceLabel,
  children,
}: {
  checked: boolean
  onToggle: (v: boolean) => void
  title: string
  description: string
  priceLabel: string
  children?: ReactNode
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onToggle(!checked)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onToggle(!checked)
        }
      }}
      className="cursor-pointer select-none rounded-lg p-4 transition-colors"
      style={{
        background: checked ? 'rgba(217,162,27,0.06)' : CARD,
        border: `2px dashed ${checked ? GOLD : 'rgba(217,162,27,0.55)'}`,
      }}
    >
      <div className="flex items-start gap-3">
        <span
          className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded"
          style={{
            border: `1.5px solid ${checked ? GOLD : '#C4B896'}`,
            background: checked ? GOLD : CARD,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => {
              e.stopPropagation()
              onToggle(e.target.checked)
            }}
            className="sr-only"
            aria-label={title}
          />
          {checked && <Check size={12} strokeWidth={3} color={TINTA} />}
        </span>
        <div className="min-w-0 flex-1">
          <p
            className="text-[14px] font-extrabold leading-tight"
            style={{ color: GOLD }}
          >
            Sim, eu quero!
          </p>
          <div className="mt-1.5 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p
                className="text-[13px] font-bold leading-snug"
                style={{ color: TINTA }}
              >
                {title}
              </p>
              <p className="mt-0.5 text-[12px] leading-snug" style={{ color: MUTED }}>
                {description}
              </p>
            </div>
            <p
              className="shrink-0 text-[14px] font-extrabold"
              style={{ color: TINTA }}
            >
              {priceLabel}
            </p>
          </div>
          {children && (
            <div
              className="mt-3"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              {children}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function CheckoutInner() {
  const params = useParams()
  const sp = useSearchParams()
  const router = useRouter()

  const planoParam = String(params.plano || '')
  const soPacote = planoParam === 'pacote'
  const planoId = soPacote
    ? null
    : (normalizarPlano(planoParam) as PlanoLimiteId)
  const planoValido =
    soPacote ||
    (planoId != null && PLANOS_COMERCIAIS.includes(planoId))

  const cicloInicial = sp.get('ciclo') === 'anual' ? 'anual' : 'mensal'
  const pacoteQuery = sp.get('pacote')
  const qtdQuery = Number(sp.get('qtd') || 0)

  const [ciclo, setCiclo] = useState<'mensal' | 'anual'>(cicloInicial)
  const [aba, setAba] = useState<AbaPagamento>('cartao')
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')
  const [btnHover, setBtnHover] = useState(false)

  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [cpfCnpj, setCpfCnpj] = useState('')
  const [celular, setCelular] = useState('')

  const [cardNumber, setCardNumber] = useState('')
  const [cardName, setCardName] = useState('')
  const [cardExp, setCardExp] = useState('')
  const [cardCvv, setCardCvv] = useState('')
  const [parcelas, setParcelas] = useState(1)
  const { submitted, fieldRefs, trySubmit, asteriskColor, focusField } =
    useSubmitValidation()
  const [cardAttempted, setCardAttempted] = useState(false)

  const [bumpPet, setBumpPet] = useState(false)
  const [bumpMsg, setBumpMsg] = useState(false)
  const [qtdPet, setQtdPet] = useState<PacotePeticoesQtd>(50)
  const [qtdMsg, setQtdMsg] = useState<PacoteMensagensQtd>(500)

  const [cupom, setCupom] = useState('')
  const [mostrarCupom, setMostrarCupom] = useState(false)
  const [pix, setPix] = useState<{
    qrCode: string
    paymentId: string
    paymentUrl?: string | null
    provedor?: string
  } | null>(null)
  const [countdown, setCountdown] = useState(1800)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (pacoteQuery === 'peticoes' && qtdQuery) {
      setBumpPet(true)
      if (qtdQuery in PRECOS_PACOTE_PETICOES) {
        setQtdPet(qtdQuery as PacotePeticoesQtd)
      }
    }
    if (pacoteQuery === 'mensagens' && qtdQuery) {
      setBumpMsg(true)
      if (qtdQuery in PRECOS_PACOTE_MENSAGENS) {
        setQtdMsg(qtdQuery as PacoteMensagensQtd)
      }
    }
  }, [pacoteQuery, qtdQuery])

  useEffect(() => {
    void (async () => {
      // ?preview=1 — só para inspeção visual sem sessão
      if (sp.get('preview') === '1') {
        setNome('Maria Silva')
        setEmail('maria@exemplo.com')
        setCpfCnpj(mascararCpfCnpj('52998224725'))
        setCelular(mascararCelular('11999998888'))
        return
      }
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        router.replace(
          `/login?next=${encodeURIComponent(
            `/checkout/${planoParam}${sp.toString() ? `?${sp}` : ''}`,
          )}`,
        )
        return
      }
      const { data } = await supabase
        .from('lawyers')
        .select('name, email, cpf, whatsapp, phone')
        .eq('id', user.id)
        .maybeSingle()
      if (data) {
        setNome(String(data.name || ''))
        setEmail(String(data.email || user.email || ''))
        setCpfCnpj(mascararCpfCnpj(String(data.cpf || '')))
        setCelular(
          mascararCelular(String(data.whatsapp || data.phone || '')),
        )
      }
    })()
  }, [planoParam, router, sp])

  useEffect(() => {
    if (!pix || !pix.paymentId) return
    const timer = setInterval(() => {
      setCountdown((p) => (p <= 1 ? 0 : p - 1))
    }, 1000)
    const poll = setInterval(async () => {
      try {
        const res = await fetch(`/api/checkout/status?id=${pix.paymentId}`)
        const data = await res.json()
        if (data.paid) {
          clearInterval(poll)
          const q = soPacote
            ? 'tipo=pacote'
            : `plano=${planoId}&ciclo=${ciclo}`
          router.push(`/checkout/obrigado?${q}`)
        }
      } catch {
        /* ignore */
      }
    }, 4000)
    return () => {
      clearInterval(timer)
      clearInterval(poll)
    }
  }, [pix, router, soPacote, planoId, ciclo])

  const pacotePet = bumpPet ? pacotePeticoes(qtdPet) : null
  const pacoteMsg = bumpMsg ? pacoteMensagens(qtdMsg) : null
  const pacotes = useMemo(() => {
    const list = []
    if (pacotePet) list.push(pacotePet)
    if (pacoteMsg) list.push(pacoteMsg)
    return list
  }, [pacotePet, pacoteMsg])

  const precoPlanoPix =
    !soPacote && planoId
      ? precoPixCheio(
          ciclo === 'anual'
            ? precoAnualDoPlano(planoId)
            : precoMensalDoPlano(planoId),
        )
      : 0
  const precoPacotesPix = precoPixCheio(
    pacotes.reduce((s, p) => s + p.precoBrl, 0),
  )
  const totalPix = precoPixCheio(precoPlanoPix + precoPacotesPix)
  const totalCartao = precoCartaoComTaxa(totalPix)
  const precoPlanoCartao = precoCartaoComTaxa(precoPlanoPix)
  const precoPacotesCartao = precoCartaoComTaxa(precoPacotesPix)
  const total = aba === 'cartao' ? totalCartao : totalPix
  const precoPlano = aba === 'cartao' ? precoPlanoCartao : precoPlanoPix
  const precoPacotes = aba === 'cartao' ? precoPacotesCartao : precoPacotesPix

  function msgCampoPessoal(
    key: 'email' | 'nome' | 'cpfCnpj' | 'celular',
  ): string | null {
    if (!submitted) return null
    if (key === 'email') {
      if (!email.trim()) return FORM_ERROR_MSG
      if (!validarEmail(email)) return 'E-mail inválido'
      return null
    }
    if (key === 'nome') {
      return !nome.trim() ? FORM_ERROR_MSG : null
    }
    if (key === 'cpfCnpj') {
      if (!cpfCnpj.trim()) return FORM_ERROR_MSG
      if (!validarCpfCnpj(cpfCnpj)) return 'CPF/CNPJ inválido'
      return null
    }
    if (!celular.trim()) return FORM_ERROR_MSG
    if (soDigitos(celular).length < 10) return 'Celular inválido'
    return null
  }

  function validarDados(): string | null {
    if (
      !trySubmit({
        email,
        nome,
        cpfCnpj,
        celular,
      })
    ) {
      return 'missing'
    }
    if (!validarEmail(email)) {
      focusField('email')
      return 'E-mail inválido'
    }
    if (!validarCpfCnpj(cpfCnpj)) {
      focusField('cpfCnpj')
      return 'CPF/CNPJ inválido'
    }
    if (soDigitos(celular).length < 10) {
      focusField('celular')
      return 'Celular inválido'
    }
    if (soPacote && pacotes.length === 0) return 'Selecione ao menos um pacote'
    if (!soPacote && !planoValido) return 'Plano inválido'
    return null
  }

  async function finalizarCartao() {
    const v = validarDados()
    if (v === 'missing') {
      setErro('')
      return
    }
    if (v) {
      setErro(v)
      return
    }
    setCardAttempted(true)
    if (
      !trySubmit({
        cardNumber: soDigitos(cardNumber).length >= 13 ? 'ok' : '',
        cardName,
        cardExp: soDigitos(cardExp).length === 4 ? 'ok' : '',
        cardCvv: soDigitos(cardCvv).length >= 3 ? 'ok' : '',
      })
    ) {
      setErro('')
      return
    }

    const exp = soDigitos(cardExp)
    setLoading(true)
    setErro('')
    try {
      const res = await fetch('/api/checkout/finalizar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modo: soPacote ? 'pacote' : 'assinatura',
          plano: soPacote ? 'pacote' : planoId,
          ciclo,
          pacotes: pacotes.map((p) => ({
            pacoteId: p.id,
            tipo: p.tipo,
            quantidade: p.quantidade,
          })),
          cupom: cupom || null,
          nome,
          email,
          cpfCnpj,
          celular,
          parcelas: ciclo === 'anual' ? parcelas : 1,
          cartao: {
            holderName: cardName,
            number: soDigitos(cardNumber),
            expiryMonth: exp.slice(0, 2),
            expiryYear: exp.slice(2),
            ccv: soDigitos(cardCvv),
          },
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setErro(data.error || 'Falha no pagamento')
        return
      }
      router.push(
        data.redirect ||
          (soPacote
            ? '/checkout/obrigado?tipo=pacote'
            : `/checkout/obrigado?plano=${planoId}&ciclo=${ciclo}`),
      )
    } catch {
      setErro('Erro de rede ao finalizar')
    } finally {
      setLoading(false)
    }
  }

  async function gerarPixCheckout() {
    const v = validarDados()
    if (v === 'missing') {
      setErro('')
      return
    }
    if (v) {
      setErro(v)
      return
    }
    setLoading(true)
    setErro('')
    setCountdown(1800)
    try {
      const res = await fetch('/api/checkout/pix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modo: soPacote ? 'pacote' : 'assinatura',
          plano: soPacote ? 'pacote' : planoId,
          ciclo,
          pacotes: pacotes.map((p) => ({
            pacoteId: p.id,
            tipo: p.tipo,
            quantidade: p.quantidade,
          })),
          cupom: cupom || null,
          nome,
          email,
          cpfCnpj,
          celular,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setErro(data.error || 'Falha ao gerar Pix')
        return
      }
      setPix({
        qrCode: data.qrCode,
        paymentId: data.paymentId,
        paymentUrl: data.paymentUrl || null,
        provedor: data.provedor,
      })
      if (data.paymentUrl || String(data.qrCode || '').startsWith('http')) {
        window.open(data.paymentUrl || data.qrCode, '_blank', 'noopener,noreferrer')
      }
    } catch {
      setErro('Erro de rede ao gerar Pix')
    } finally {
      setLoading(false)
    }
  }

  if (!planoValido) {
    return (
      <div
        className="flex min-h-screen items-center justify-center p-6"
        style={{ background: BG, color: TINTA }}
      >
        <div className="text-center">
          <p className="mb-4">Plano não encontrado.</p>
          <Link href="/assinatura" style={{ color: GOLD }} className="font-bold">
            Ver planos
          </Link>
        </div>
      </div>
    )
  }

  const nomePlano =
    !soPacote && planoId ? LIMITES_POR_PLANO[planoId].nome : 'Pacote avulso'
  const precoProdutoTopo = soPacote
    ? (aba === 'cartao' ? precoPacotesCartao : precoPacotesPix) || total
    : aba === 'cartao'
      ? precoPlanoCartao
      : precoPlanoPix

  function formatTime(s: number) {
    const m = Math.floor(s / 60)
    const sec = s % 60
    return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  }

  const paymentTabBase =
    'flex flex-1 flex-col items-center justify-center gap-1.5 rounded-lg px-2 py-3 text-center transition-colors'
  const paymentTabStyle = (active: boolean): CSSProperties => ({
    background: active ? 'rgba(217,162,27,0.08)' : CARD,
    border: active ? `2px solid ${GOLD}` : `1px solid ${BORDER}`,
    color: TINTA,
    minHeight: 92,
  })

  return (
    <div
      className="min-h-screen"
      style={{ background: BG, color: TINTA }}
    >
      {/* Header Hotmart-like */}
      <header
        className="sticky top-0 z-30 flex h-14 items-center justify-between px-4 sm:px-6"
        style={{
          background: CARD,
          borderBottom: `1px solid ${BORDER}`,
          boxShadow: '0 1px 0 rgba(24,33,58,0.03)',
        }}
      >
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <img src="/logo.png" alt="Marple" className="h-8 w-8 object-contain" />
          <span
            className="text-[15px] font-extrabold tracking-wide"
            style={{ color: TINTA }}
          >
            Marple
          </span>
        </Link>
        <div
          className="flex items-center gap-1.5 text-[12px] font-semibold"
          style={{ color: MUTED }}
        >
          <Lock size={13} color={GOLD} />
          Compra 100% segura
        </div>
      </header>

      <main className="mx-auto grid max-w-[980px] grid-cols-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[1fr_320px] lg:items-start lg:gap-6 lg:py-7">
        {/* Produto no topo — mobile */}
        <div className="order-1 lg:hidden">
          <ProductCard
            nome={
              soPacote
                ? pacotes.map((p) => p.label).join(' + ') || 'Pacote avulso'
                : `Plano ${nomePlano}`
            }
            ciclo={ciclo}
            preco={precoProdutoTopo}
            soPacote={soPacote}
          />
        </div>

        {/* Coluna formulário */}
        <div className="order-2 space-y-4 lg:order-1">
          {/* Dados pessoais */}
          <section
            className="rounded-lg p-4 sm:p-5"
            style={{
              background: CARD,
              border: `1px solid ${BORDER}`,
              boxShadow: '0 1px 2px rgba(24,33,58,0.04)',
            }}
          >
            <SectionTitle>Informações pessoais</SectionTitle>
            <div className="space-y-3">
              <div ref={(el) => { fieldRefs.current.email = el }}>
                <FieldLabel required asteriskColor={asteriskColor(email)}>
                  E-mail
                </FieldLabel>
                <TextField
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  autoComplete="email"
                  hasError={!!msgCampoPessoal('email')}
                />
                <FieldError message={msgCampoPessoal('email')} />
              </div>
              <div ref={(el) => { fieldRefs.current.nome = el }}>
                <FieldLabel required asteriskColor={asteriskColor(nome)}>
                  Nome completo
                </FieldLabel>
                <TextField
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  autoComplete="name"
                  hasError={!!msgCampoPessoal('nome')}
                />
                <FieldError message={msgCampoPessoal('nome')} />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div ref={(el) => { fieldRefs.current.cpfCnpj = el }}>
                  <FieldLabel required asteriskColor={asteriskColor(cpfCnpj)}>
                    CPF / CNPJ
                  </FieldLabel>
                  <TextField
                    value={cpfCnpj}
                    onChange={(e) =>
                      setCpfCnpj(mascararCpfCnpj(e.target.value))
                    }
                    inputMode="numeric"
                    hasError={!!msgCampoPessoal('cpfCnpj')}
                  />
                  <FieldError message={msgCampoPessoal('cpfCnpj')} />
                </div>
                <div ref={(el) => { fieldRefs.current.celular = el }}>
                  <FieldLabel required asteriskColor={asteriskColor(celular)}>
                    Celular
                  </FieldLabel>
                  <TextField
                    value={celular}
                    onChange={(e) =>
                      setCelular(mascararCelular(e.target.value))
                    }
                    inputMode="tel"
                    hasError={!!msgCampoPessoal('celular')}
                  />
                  <FieldError message={msgCampoPessoal('celular')} />
                </div>
              </div>
            </div>
          </section>

          {!soPacote && (
            <section
              className="rounded-lg p-4 sm:p-5"
              style={{
                background: CARD,
                border: `1px solid ${BORDER}`,
              }}
            >
              <SectionTitle>Ciclo de cobrança</SectionTitle>
              <div className="flex gap-2">
                {(
                  [
                    { id: 'mensal' as const, label: 'Mensal' },
                    {
                      id: 'anual' as const,
                      label: rotuloDescontoAnual()
                        ? `Anual · ${rotuloDescontoAnual()}`
                        : 'Anual',
                    },
                  ] as const
                ).map((opt) => {
                  const active = ciclo === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setCiclo(opt.id)}
                      className="flex-1 px-3 text-[13px] font-bold transition-colors"
                      style={{
                        height: 40,
                        borderRadius: 4,
                        background: active
                          ? 'rgba(217,162,27,0.12)'
                          : '#F7F4EC',
                        border: active
                          ? `1.5px solid ${GOLD}`
                          : `1px solid ${BORDER}`,
                        color: TINTA,
                      }}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
              <p className="mt-2 text-[11px] leading-snug" style={{ color: MUTED }}>
                Cotas (petições, mensagens, anexos) renovam todo mês — mesmo no
                plano anual.
              </p>
            </section>
          )}

          {/* Forma de pagamento */}
          <section
            className="rounded-lg p-4 sm:p-5"
            style={{
              background: CARD,
              border: `1px solid ${BORDER}`,
              boxShadow: '0 1px 2px rgba(24,33,58,0.04)',
            }}
          >
            <SectionTitle>Forma de pagamento</SectionTitle>
            <p className="mb-3 text-[11px] leading-snug" style={{ color: MUTED }}>
              Pix = preço base (Lei 13.455/2017). No cartão, a taxa de
              processamento é repassada no valor.
            </p>
            <div className="mb-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setAba('cartao')
                  setPix(null)
                }}
                className={paymentTabBase}
                style={paymentTabStyle(aba === 'cartao')}
              >
                <IconCardOutline size={22} />
                <span className="text-[12px] font-bold">Cartão de crédito</span>
                <span className="text-[13px] font-extrabold" style={{ color: GOLD }}>
                  {formatBrl(totalCartao)}
                </span>
                <span className="flex items-center gap-1 opacity-90">
                  <IconVisa h={11} />
                  <IconMastercard h={13} />
                  <IconElo h={11} />
                  <IconAmex h={11} />
                </span>
              </button>
              <button
                type="button"
                onClick={() => setAba('pix')}
                className={paymentTabBase}
                style={paymentTabStyle(aba === 'pix')}
              >
                <IconPix size={22} />
                <span className="text-[12px] font-bold">Pix</span>
                <span className="text-[13px] font-extrabold" style={{ color: '#0D9488' }}>
                  {formatBrl(totalPix)}
                </span>
                <span className="text-[10px] font-medium" style={{ color: MUTED }}>
                  Preço base · sem taxa
                </span>
              </button>
            </div>

            {aba === 'cartao' ? (
              <div className="space-y-3">
                <div ref={(el) => { fieldRefs.current.cardNumber = el }}>
                  <FieldLabel
                    required
                    asteriskColor={
                      cardAttempted && soDigitos(cardNumber).length < 13
                        ? '#EF4444'
                        : FORM_ASTERISK_MUTED
                    }
                  >
                    Número do cartão
                  </FieldLabel>
                  <div className="relative">
                    <TextField
                      value={cardNumber}
                      onChange={(e) =>
                        setCardNumber(mascararCartao(e.target.value))
                      }
                      inputMode="numeric"
                      autoComplete="cc-number"
                      placeholder="0000 0000 0000 0000"
                      className="pr-28"
                      hasError={cardAttempted && soDigitos(cardNumber).length < 13}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1">
                      <IconVisa h={12} />
                      <IconMastercard h={14} />
                      <IconElo h={12} />
                    </span>
                  </div>
                  <FieldError
                    message={
                      cardAttempted && soDigitos(cardNumber).length < 13
                        ? FORM_ERROR_MSG
                        : null
                    }
                  />
                </div>
                <div ref={(el) => { fieldRefs.current.cardName = el }}>
                  <FieldLabel
                    required
                    asteriskColor={
                      cardAttempted && !cardName.trim()
                        ? '#EF4444'
                        : FORM_ASTERISK_MUTED
                    }
                  >
                    Nome impresso no cartão
                  </FieldLabel>
                  <TextField
                    value={cardName}
                    onChange={(e) =>
                      setCardName(e.target.value.toUpperCase())
                    }
                    autoComplete="cc-name"
                    placeholder="Como está no cartão"
                    hasError={cardAttempted && !cardName.trim()}
                  />
                  <FieldError
                    message={
                      cardAttempted && !cardName.trim() ? FORM_ERROR_MSG : null
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div ref={(el) => { fieldRefs.current.cardExp = el }}>
                    <FieldLabel
                      required
                      asteriskColor={
                        cardAttempted && soDigitos(cardExp).length !== 4
                          ? '#EF4444'
                          : FORM_ASTERISK_MUTED
                      }
                    >
                      Validade
                    </FieldLabel>
                    <TextField
                      value={cardExp}
                      onChange={(e) =>
                        setCardExp(mascararValidade(e.target.value))
                      }
                      placeholder="MM/AA"
                      inputMode="numeric"
                      autoComplete="cc-exp"
                      hasError={cardAttempted && soDigitos(cardExp).length !== 4}
                    />
                    <FieldError
                      message={
                        cardAttempted && soDigitos(cardExp).length !== 4
                          ? FORM_ERROR_MSG
                          : null
                      }
                    />
                  </div>
                  <div ref={(el) => { fieldRefs.current.cardCvv = el }}>
                    <FieldLabel
                      required
                      asteriskColor={
                        cardAttempted && soDigitos(cardCvv).length < 3
                          ? '#EF4444'
                          : FORM_ASTERISK_MUTED
                      }
                    >
                      CVV
                    </FieldLabel>
                    <TextField
                      value={cardCvv}
                      onChange={(e) =>
                        setCardCvv(soDigitos(e.target.value).slice(0, 4))
                      }
                      inputMode="numeric"
                      autoComplete="cc-csc"
                      placeholder="000"
                      hasError={cardAttempted && soDigitos(cardCvv).length < 3}
                    />
                    <FieldError
                      message={
                        cardAttempted && soDigitos(cardCvv).length < 3
                          ? FORM_ERROR_MSG
                          : null
                      }
                    />
                  </div>
                </div>
                {!soPacote && ciclo === 'anual' && (
                  <div>
                    <FieldLabel>Parcelas</FieldLabel>
                    <SelectField
                      value={parcelas}
                      onChange={(e) => setParcelas(Number(e.target.value))}
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                        <option key={n} value={n}>
                          {n}x de {formatBrl(totalCartao / n)}
                          {n === 1 ? ' à vista' : ''}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                )}
              </div>
            ) : pix ? (
              <div className="text-center">
                {pix.paymentUrl || pix.qrCode.startsWith('http') ? (
                  <>
                    <p className="mb-3 text-[13px]" style={{ color: MUTED }}>
                      Abra o checkout Pix seguro para concluir o pagamento.
                    </p>
                    <a
                      href={pix.paymentUrl || pix.qrCode}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mb-3 inline-flex h-11 items-center justify-center px-5 text-[14px] font-extrabold"
                      style={{
                        background: '#32BCAD',
                        color: '#fff',
                        borderRadius: 4,
                      }}
                    >
                      Abrir pagamento Pix
                    </a>
                    <div
                      className="mb-3 inline-block rounded-lg border p-3"
                      style={{ borderColor: BORDER, background: '#fff' }}
                    >
                      <QRCode value={pix.paymentUrl || pix.qrCode} size={160} />
                    </div>
                    <p className="text-[11px]" style={{ color: MUTED }}>
                      Ou escaneie o QR com o celular. Confirmação automática após o
                      pagamento.
                    </p>
                  </>
                ) : (
                  <>
                    <div
                      className="mb-3 inline-block rounded-lg border p-3"
                      style={{ borderColor: BORDER, background: '#fff' }}
                    >
                      <QRCode value={pix.qrCode} size={180} />
                    </div>
                    <div
                      className="mb-3 flex items-center justify-center gap-2 text-[13px]"
                      style={{ color: countdown < 300 ? '#B91C1C' : MUTED }}
                    >
                      <Clock size={14} />
                      Expira em {formatTime(countdown)}
                    </div>
                    <div className="flex gap-2">
                      <div
                        className="flex-1 truncate px-3 text-[12px]"
                        style={{
                          height: FIELD_H,
                          lineHeight: `${FIELD_H}px`,
                          borderRadius: 4,
                          border: `1px solid ${BORDER}`,
                          color: MUTED,
                          background: '#F7F4EC',
                        }}
                      >
                        {pix.qrCode.slice(0, 42)}…
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(pix.qrCode)
                          setCopied(true)
                          setTimeout(() => setCopied(false), 2000)
                        }}
                        className="flex items-center gap-1 px-3 text-[12px] font-bold"
                        style={{
                          height: FIELD_H,
                          borderRadius: 4,
                          background: GOLD,
                          color: TINTA,
                        }}
                      >
                        <Copy size={12} />
                        {copied ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                    <p className="mt-3 text-[11px]" style={{ color: MUTED }}>
                      Após o pagamento, a confirmação é automática.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <p className="text-[13px]" style={{ color: MUTED }}>
                Ao clicar em Comprar agora, o link/QR Code Pix será gerado nesta
                página no preço base de {formatBrl(totalPix)}.
              </p>
            )}
          </section>

          {/* Order bumps — formato Hotmart */}
          <div className="space-y-3">
            <OrderBumpBox
              checked={bumpPet}
              onToggle={setBumpPet}
              title="Pacote de petições extras"
              description="Créditos válidos no mês atual · não renova automaticamente"
              priceLabel={formatBrl(PRECOS_PACOTE_PETICOES[qtdPet])}
            >
              <SelectField
                disabled={!bumpPet}
                value={qtdPet}
                onChange={(e) =>
                  setQtdPet(Number(e.target.value) as PacotePeticoesQtd)
                }
                style={{ opacity: bumpPet ? 1 : 0.55 }}
              >
                {OPCOES_PACOTE_PETICOES.map((q) => (
                  <option key={q} value={q}>
                    +{q} petições — {formatBrl(PRECOS_PACOTE_PETICOES[q])}
                  </option>
                ))}
              </SelectField>
            </OrderBumpBox>

            <OrderBumpBox
              checked={bumpMsg}
              onToggle={setBumpMsg}
              title="Pacote de mensagens extras"
              description="Créditos de IA válidos no mês atual · não renova automaticamente"
              priceLabel={formatBrl(PRECOS_PACOTE_MENSAGENS[qtdMsg])}
            >
              <SelectField
                disabled={!bumpMsg}
                value={qtdMsg}
                onChange={(e) =>
                  setQtdMsg(Number(e.target.value) as PacoteMensagensQtd)
                }
                style={{ opacity: bumpMsg ? 1 : 0.55 }}
              >
                {OPCOES_PACOTE_MENSAGENS.map((q) => (
                  <option key={q} value={q}>
                    +{q} mensagens — {formatBrl(PRECOS_PACOTE_MENSAGENS[q])}
                  </option>
                ))}
              </SelectField>
            </OrderBumpBox>
          </div>

          {/* Cupom */}
          <div
            className="rounded-lg px-4 py-3"
            style={{ background: CARD, border: `1px solid ${BORDER}` }}
          >
            {!mostrarCupom ? (
              <button
                type="button"
                onClick={() => setMostrarCupom(true)}
                className="text-[13px] font-semibold underline-offset-2 hover:underline"
                style={{ color: GOLD }}
              >
                Tem um cupom de desconto?
              </button>
            ) : (
              <div>
                <FieldLabel>Cupom</FieldLabel>
                <TextField
                  value={cupom}
                  onChange={(e) => setCupom(e.target.value.toUpperCase())}
                  placeholder="Digite o cupom"
                  autoFocus
                />
              </div>
            )}
          </div>

          {/* Total + botão (estilo Hotmart) */}
          <section
            className="rounded-lg p-4 sm:p-5"
            style={{
              background: CARD,
              border: `1px solid ${BORDER}`,
              boxShadow: '0 1px 2px rgba(24,33,58,0.04)',
            }}
          >
            {!soPacote && (
              <div className="mb-1.5 flex justify-between text-[13px]">
                <span style={{ color: MUTED }}>
                  Plano {nomePlano} · {ciclo}
                </span>
                <span className="font-semibold">{formatBrl(precoPlano)}</span>
              </div>
            )}
            {pacotes.map((p) => (
              <div
                key={p.id}
                className="mb-1.5 flex justify-between text-[13px]"
              >
                <span style={{ color: MUTED }}>{p.label}</span>
                <span className="font-semibold">{formatBrl(p.precoBrl)}</span>
              </div>
            ))}
            <div
              className="mt-3 flex items-end justify-between pt-3"
              style={{ borderTop: `1px solid ${BORDER}` }}
            >
              <div>
                <p
                  className="text-[12px] font-semibold"
                  style={{ color: MUTED }}
                >
                  Você pagará ({aba === 'pix' ? 'Pix' : 'cartão'})
                </p>
                <p
                  className="text-[28px] font-black leading-none tracking-tight"
                  style={{ color: TINTA }}
                >
                  {formatBrl(total)}
                </p>
                {aba === 'cartao' && totalCartao !== totalPix && (
                  <p className="mt-1 text-[11px]" style={{ color: MUTED }}>
                    No Pix: {formatBrl(totalPix)} (preço base)
                  </p>
                )}
              </div>
            </div>

            {erro && (
              <p
                className="mt-3 rounded px-3 py-2 text-[13px]"
                style={{
                  background: 'rgba(185,28,28,0.08)',
                  color: '#B91C1C',
                }}
              >
                {erro}
              </p>
            )}

            {!soPacote && (
              <p
                className="mt-3 rounded-md px-3 py-2 text-[11px] leading-snug"
                style={{
                  background: 'rgba(24,33,58,0.04)',
                  color: MUTED,
                  border: `1px solid ${BORDER}`,
                }}
              >
                {REGRA_CANCELAMENTO_ASSINATURA}
              </p>
            )}

            <button
              type="button"
              disabled={loading}
              onMouseEnter={() => setBtnHover(true)}
              onMouseLeave={() => setBtnHover(false)}
              onClick={() => {
                if (aba === 'pix') void gerarPixCheckout()
                else void finalizarCartao()
              }}
              className="mt-4 flex w-full items-center justify-center gap-2 text-[15px] font-extrabold disabled:opacity-60"
              style={{
                height: 52,
                borderRadius: 4,
                background: btnHover && !loading ? GOLD_HOVER : GOLD,
                color: TINTA,
                transition: 'background 0.15s ease',
              }}
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" /> Processando…
                </>
              ) : (
                'Comprar agora'
              )}
            </button>

            <p
              className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px]"
              style={{ color: MUTED }}
            >
              <Lock size={11} color={GOLD} />
              Ambiente seguro. Seus dados estão protegidos.
            </p>
          </section>

          {/* Rodapé de segurança */}
          <footer className="pb-8 pt-2 text-center">
            <div className="mb-3 flex flex-wrap items-center justify-center gap-4 opacity-80">
              <span className="flex items-center gap-1 text-[11px] font-semibold" style={{ color: MUTED }}>
                <Shield size={14} color={GOLD} /> Pagamento seguro
              </span>
              <span className="flex items-center gap-1 text-[11px] font-semibold" style={{ color: MUTED }}>
                <Check size={14} color={GOLD} /> Garantia de 7 dias
              </span>
              <span className="flex items-center gap-1 text-[11px] font-semibold" style={{ color: MUTED }}>
                <Lock size={14} color={GOLD} /> Cancele quando quiser
              </span>
            </div>
            <div className="mb-3 flex items-center justify-center gap-2">
              <IconVisa h={14} />
              <IconMastercard h={16} />
              <IconElo h={14} />
              <IconAmex h={14} />
              <IconPix size={18} />
            </div>
            <p className="text-[11px]" style={{ color: MUTED }}>
              © {new Date().getFullYear()} Marple · Pix InfinitePay · Cartão
              Asaas
            </p>
          </footer>
        </div>

        {/* Sidebar produto — desktop sticky */}
        <aside className="order-1 hidden lg:order-2 lg:block lg:sticky lg:top-[72px]">
          <ProductCard
            nome={
              soPacote
                ? pacotes.map((p) => p.label).join(' + ') || 'Pacote avulso'
                : `Plano ${nomePlano}`
            }
            ciclo={ciclo}
            preco={precoProdutoTopo}
            soPacote={soPacote}
          />
          <div
            className="mt-3 rounded-lg p-4"
            style={{
              background: CARD,
              border: `1px solid ${BORDER}`,
            }}
          >
            <p
              className="mb-2 text-[12px] font-bold uppercase tracking-wide"
              style={{ color: MUTED }}
            >
              Resumo
            </p>
            {!soPacote && (
              <div className="mb-1.5 flex justify-between text-[13px]">
                <span>
                  {nomePlano} · {ciclo}
                </span>
                <span className="font-semibold">{formatBrl(precoPlano)}</span>
              </div>
            )}
            {pacotes.map((p) => (
              <div
                key={p.id}
                className="mb-1.5 flex justify-between text-[13px]"
              >
                <span>{p.label}</span>
                <span className="font-semibold">{formatBrl(p.precoBrl)}</span>
              </div>
            ))}
            <div
              className="mt-3 flex justify-between pt-3"
              style={{ borderTop: `1px solid ${BORDER}` }}
            >
              <span className="text-[13px] font-bold">
                Total ({aba === 'pix' ? 'Pix' : 'cartão'})
              </span>
              <span className="text-[18px] font-black" style={{ color: GOLD }}>
                {formatBrl(total)}
              </span>
            </div>
            <p className="mt-2 text-[11px]" style={{ color: MUTED }}>
              Pix {formatBrl(totalPix)} · Cartão {formatBrl(totalCartao)}
            </p>
            <ul className="mt-4 space-y-2 text-[12px]" style={{ color: MUTED }}>
              <li className="flex items-center gap-2">
                <Lock size={12} color={GOLD} /> Pagamento seguro
              </li>
              <li className="flex items-center gap-2">
                <Shield size={12} color={GOLD} /> Garantia de 7 dias
              </li>
              <li className="flex items-center gap-2">
                <Check size={12} color={GOLD} /> Cancele quando quiser
              </li>
            </ul>
          </div>
        </aside>
      </main>
    </div>
  )
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div
          className="flex min-h-screen items-center justify-center"
          style={{ background: BG }}
        >
          <Loader2 className="animate-spin" color={GOLD} />
        </div>
      }
    >
      <CheckoutInner />
    </Suspense>
  )
}

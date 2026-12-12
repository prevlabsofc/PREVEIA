'use client'

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Loader2 } from 'lucide-react'
import {
  buscarCnpj,
  cnpjSomenteDigitos,
  mascaraCNPJ,
  type CnpjConsultaDados,
} from '@/lib/escritorio'
import { mascaraCEP } from '@/lib/formatar-endereco'
import { mascaraWhatsApp } from '@/lib/mascaras-contato'
import { validarCnpj } from '@/lib/pagamentos/validacao'
import { fadeUpTransition } from '@/lib/motion'

export type CnpjAutoFill = {
  nome: string
  telefone: string
  email: string
  cep: string
  logradouro: string
  numero: string
  complemento: string
  bairro: string
  cidade: string
  uf: string
}

export type CnpjPrimeiroEstado = {
  /** Outros campos visíveis (digitou CNPJ ou marcou sem CNPJ). */
  expanded: boolean
  semCnpj: boolean
  /** true se CNPJ digitado é inválido (após blur/submit). */
  cnpjInvalido: boolean
  buscando: boolean
}

type Props = {
  cnpj: string
  onCnpjChange: (masked: string) => void
  onAplicarDados: (dados: CnpjAutoFill) => void
  /** Edição com dados já salvos: começa expandido. */
  initiallyExpanded?: boolean
  /** true após Continuar/Salvar — valida CNPJ incompleto/inválido. */
  submitted?: boolean
  readOnly?: boolean
  isLight: boolean
  /** Classes/estilos do input alinhados ao formulário pai. */
  inputCls?: string
  inputStyle?: CSSProperties
  labelCls?: string
  children: ReactNode
  onEstadoChange?: (estado: CnpjPrimeiroEstado) => void
  /** Ref para o pai forçar validação (ex.: Continuar). */
  validarRef?: React.MutableRefObject<(() => boolean) | null>
}

type StatusKind = 'ok' | 'warn' | 'error' | 'muted' | ''

export function CnpjPrimeiroSection({
  cnpj,
  onCnpjChange,
  onAplicarDados,
  initiallyExpanded = false,
  submitted = false,
  readOnly = false,
  isLight,
  inputCls = 'w-full px-4 rounded-xl text-sm outline-none disabled:opacity-70',
  inputStyle,
  labelCls = 'block text-xs font-medium mb-1.5',
  children,
  onEstadoChange,
  validarRef,
}: Props) {
  const reduceMotion = useReducedMotion()
  const lastBuscado = useRef('')
  const [buscando, setBuscando] = useState(false)
  const [semCnpj, setSemCnpj] = useState(false)
  const [expanded, setExpanded] = useState(initiallyExpanded)
  const [touched, setTouched] = useState(false)
  const [status, setStatus] = useState<{ kind: StatusKind; text: string }>({
    kind: '',
    text: '',
  })
  const [opcoesNome, setOpcoesNome] = useState<{
    razao: string
    fantasia: string
    pendente: CnpjConsultaDados
  } | null>(null)

  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const title = isLight ? '#1E1E1E' : '#fff'
  const defaultInputStyle: CSSProperties = inputStyle ?? {
    height: 48,
    background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.04)',
    border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.08)',
    color: title,
  }

  const digits = cnpjSomenteDigitos(cnpj)
  const showInvalid =
    !semCnpj &&
    digits.length > 0 &&
    (touched || submitted) &&
    (digits.length < 14 || !validarCnpj(digits))

  const showCampos = expanded || submitted

  const emitirEstado = useCallback(
    (next?: Partial<CnpjPrimeiroEstado>) => {
      onEstadoChange?.({
        expanded: next?.expanded ?? showCampos,
        semCnpj: next?.semCnpj ?? semCnpj,
        cnpjInvalido: next?.cnpjInvalido ?? showInvalid,
        buscando: next?.buscando ?? buscando,
      })
    },
    [onEstadoChange, showCampos, semCnpj, showInvalid, buscando],
  )

  useEffect(() => {
    emitirEstado()
  }, [emitirEstado])

  useEffect(() => {
    if (initiallyExpanded) setExpanded(true)
  }, [initiallyExpanded])

  const aplicarConsulta = useCallback(
    (data: CnpjConsultaDados, nomeEscolhido: string) => {
      onAplicarDados({
        nome: nomeEscolhido,
        telefone: data.telefone ? mascaraWhatsApp(data.telefone) : '',
        email: data.email || '',
        cep: data.cep ? mascaraCEP(data.cep) : '',
        logradouro: data.logradouro || '',
        numero: data.numero || '',
        complemento: data.complemento || '',
        bairro: data.bairro || '',
        cidade: data.municipio || '',
        uf: (data.uf || '').toUpperCase(),
      })
      setStatus({
        kind: 'muted',
        text: 'Dados preenchidos pelo CNPJ — confira',
      })
      setExpanded(true)
    },
    [onAplicarDados],
  )

  const consultar = useCallback(
    async (digitsArg: string) => {
      if (digitsArg === lastBuscado.current) return
      lastBuscado.current = digitsArg
      setBuscando(true)
      setOpcoesNome(null)
      setStatus({ kind: '', text: '' })
      try {
        const data = await buscarCnpj(digitsArg)
        if (!data) {
          setStatus({
            kind: 'warn',
            text: 'Não encontramos esse CNPJ. Preencha os dados abaixo.',
          })
          setExpanded(true)
          return
        }
        const razao = data.razao_social.trim()
        const fantasia = data.nome_fantasia.trim()
        if (razao && fantasia && razao.toLowerCase() !== fantasia.toLowerCase()) {
          setOpcoesNome({ razao, fantasia, pendente: data })
          setExpanded(true)
          setStatus({
            kind: 'muted',
            text: 'Escolha o nome a usar (razão social ou nome fantasia).',
          })
          return
        }
        aplicarConsulta(data, razao || fantasia)
      } catch {
        setStatus({
          kind: 'warn',
          text: 'Não encontramos esse CNPJ. Preencha os dados abaixo.',
        })
        setExpanded(true)
      } finally {
        setBuscando(false)
      }
    },
    [aplicarConsulta],
  )

  function onChangeCnpj(raw: string) {
    const masked = mascaraCNPJ(raw)
    onCnpjChange(masked)
    setStatus({ kind: '', text: '' })
    setOpcoesNome(null)
    const d = cnpjSomenteDigitos(masked)
    if (d.length > 0) setExpanded(true)
    if (d.length === 0) {
      lastBuscado.current = ''
      return
    }
    if (d.length < 14) return
    if (!validarCnpj(d)) {
      // Só mostra erro após blur/submit
      return
    }
    void consultar(d)
  }

  function onBlurCnpj() {
    setTouched(true)
    const d = cnpjSomenteDigitos(cnpj)
    if (d.length === 0) return
    if (d.length < 14 || !validarCnpj(d)) {
      setStatus({ kind: 'error', text: 'CNPJ inválido' })
      return
    }
    void consultar(d)
  }

  function toggleSemCnpj(checked: boolean) {
    setSemCnpj(checked)
    setTouched(false)
    setOpcoesNome(null)
    setStatus({ kind: '', text: '' })
    lastBuscado.current = ''
    if (checked) {
      onCnpjChange('')
      setExpanded(true)
    }
    // Desmarcar: mantém campos abertos (usuário pode voltar a digitar CNPJ).
  }

  const validar = useCallback((): boolean => {
    setExpanded(true)
    if (semCnpj) return true
    const d = cnpjSomenteDigitos(cnpj)
    if (d.length === 0) return true // opcional
    setTouched(true)
    if (d.length !== 14 || !validarCnpj(d)) {
      setStatus({ kind: 'error', text: 'CNPJ inválido' })
      return false
    }
    return true
  }, [semCnpj, cnpj])

  useEffect(() => {
    if (!validarRef) return
    validarRef.current = validar
    return () => {
      validarRef.current = null
    }
  }, [validarRef, validar])

  useEffect(() => {
    if (!submitted) return
    // Continuar/Salvar com campos recolhidos: abre para preencher o nome.
    setExpanded(true)
    if (semCnpj) return
    const d = cnpjSomenteDigitos(cnpj)
    if (d.length > 0 && (d.length !== 14 || !validarCnpj(d))) {
      setTouched(true)
      setStatus({ kind: 'error', text: 'CNPJ inválido' })
    }
  }, [submitted, semCnpj, cnpj])

  const statusColor =
    status.kind === 'error'
      ? '#EF4444'
      : status.kind === 'warn'
        ? '#D97706'
        : status.kind === 'muted'
          ? muted
          : '#D4AF37'

  return (
    <div className="space-y-4">
      {!semCnpj ? (
        <div>
          <label className={labelCls} style={{ color: muted }}>
            CNPJ{' '}
            {buscando ? (
              <Loader2 size={12} className="inline animate-spin ml-1" />
            ) : null}
          </label>
          <input
            className={inputCls}
            style={{
              ...defaultInputStyle,
              border: showInvalid
                ? '1px solid #EF4444'
                : defaultInputStyle.border,
            }}
            value={cnpj}
            disabled={readOnly}
            placeholder="00.000.000/0000-00"
            inputMode="numeric"
            autoComplete="off"
            onChange={(e) => onChangeCnpj(e.target.value)}
            onBlur={onBlurCnpj}
          />
          {status.text ? (
            <p className="text-[11px] mt-1.5" style={{ color: statusColor }}>
              {status.text}
            </p>
          ) : null}
          {opcoesNome && !readOnly ? (
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                className="px-3 py-1.5 rounded-lg text-xs font-medium"
                style={{
                  border: '1px solid rgba(212,175,55,0.4)',
                  color: '#D4AF37',
                  background: 'rgba(212,175,55,0.08)',
                }}
                onClick={() => {
                  aplicarConsulta(opcoesNome.pendente, opcoesNome.razao)
                  setOpcoesNome(null)
                }}
              >
                Usar razão social
              </button>
              <button
                type="button"
                className="px-3 py-1.5 rounded-lg text-xs font-medium"
                style={{
                  border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.12)',
                  color: muted,
                }}
                onClick={() => {
                  aplicarConsulta(opcoesNome.pendente, opcoesNome.fantasia)
                  setOpcoesNome(null)
                }}
              >
                Usar nome fantasia
              </button>
              <p className="w-full text-[11px]" style={{ color: muted }}>
                Razão: {opcoesNome.razao}
                <br />
                Fantasia: {opcoesNome.fantasia}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {!readOnly ? (
        <label
          className="flex items-center gap-2 text-xs cursor-pointer select-none"
          style={{ color: muted }}
        >
          <input
            type="checkbox"
            checked={semCnpj}
            onChange={(e) => toggleSemCnpj(e.target.checked)}
          />
          Não tenho CNPJ (preencher manualmente)
        </label>
      ) : null}

      {/* Sempre monta os filhos (refs/validação); anima altura para recolher. */}
      <motion.div
        initial={false}
        animate={
          showCampos ? { height: 'auto', opacity: 1 } : { height: 0, opacity: 0 }
        }
        transition={reduceMotion ? { duration: 0 } : fadeUpTransition}
        style={{
          overflow: 'hidden',
          pointerEvents: showCampos ? 'auto' : 'none',
        }}
        className="space-y-4"
        aria-hidden={!showCampos}
      >
        {children}
      </motion.div>
    </div>
  )
}

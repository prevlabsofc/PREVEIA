'use client'

/**
 * Campo de data DD/MM/AAAA + calendário (pt-BR).
 * Só ajuda de preenchimento — grava no mesmo formato que montar-conteudo espera.
 */

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type Ref,
} from 'react'
import { Calendar } from 'lucide-react'
import { normalizarDataColada } from '@/lib/seguro-defeso/auto-preenchimento'
import { mascaraDataBR, parseDataLocal } from '@/lib/validar-form-peticao'

const MESES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const

const DIAS_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const

export type CampoDataProps = {
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  className?: string
  style?: CSSProperties
  placeholder?: string
  disabled?: boolean
  /** Lista de anos (ex.: nascimento 1930–hoje). Sem isso, só setas mês a mês. */
  yearSelectRange?: { from: number; to: number }
  inputRef?: Ref<HTMLInputElement>
  'aria-invalid'?: boolean
  id?: string
}

function toBr(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}/${d.getFullYear()}`
}

function diasNoMes(year: number, month0: number): number {
  return new Date(year, month0 + 1, 0).getDate()
}

export function CampoData({
  value,
  onChange,
  onBlur,
  className = '',
  style,
  placeholder = 'DD/MM/AAAA',
  disabled = false,
  yearSelectRange,
  inputRef,
  'aria-invalid': ariaInvalid,
  id,
}: CampoDataProps) {
  const autoId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const [aberto, setAberto] = useState(false)
  const parsed = parseDataLocal(value)
  const hoje = new Date()
  const [viewYear, setViewYear] = useState(
    () => parsed?.getFullYear() ?? hoje.getFullYear(),
  )
  const [viewMonth, setViewMonth] = useState(
    () => parsed?.getMonth() ?? hoje.getMonth(),
  )

  useEffect(() => {
    if (!aberto) return
    const dt = parseDataLocal(value)
    if (dt) {
      setViewYear(dt.getFullYear())
      setViewMonth(dt.getMonth())
    }
  }, [aberto, value])

  useEffect(() => {
    if (!aberto) return
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setAberto(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [aberto])

  function aplicarValor(raw: string) {
    const norm = normalizarDataColada(raw)
    const masked = mascaraDataBR(norm.replace(/\D/g, '').slice(0, 8) || norm)
    // Se já normalizou para DD/MM/AAAA completo, preferir o normalizado
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(norm)) {
      onChange(norm)
      return
    }
    onChange(masked)
  }

  function escolherDia(day: number) {
    const br = toBr(new Date(viewYear, viewMonth, day))
    onChange(br)
    setAberto(false)
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') setAberto(false)
  }

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay()
  const totalDays = diasNoMes(viewYear, viewMonth)
  const cells: (number | null)[] = []
  for (let i = 0; i < firstWeekday; i++) cells.push(null)
  for (let d = 1; d <= totalDays; d++) cells.push(d)

  const years: number[] = []
  if (yearSelectRange) {
    for (let y = yearSelectRange.to; y >= yearSelectRange.from; y--) {
      years.push(y)
    }
  }

  const popCls = 'absolute right-0 z-30 mt-1 w-[272px] rounded-lg border p-2 shadow-lg'
  const popStyle: CSSProperties = {
    background: style?.background || '#fff',
    color: style?.color || '#111',
    borderColor: 'rgba(0,0,0,0.12)',
  }

  return (
    <div ref={rootRef} className="relative">
      <div className="flex gap-1">
        <input
          id={id || autoId}
          ref={inputRef}
          className={className}
          style={style}
          placeholder={placeholder}
          inputMode="numeric"
          maxLength={10}
          disabled={disabled}
          aria-invalid={ariaInvalid}
          value={value}
          onChange={(e) => aplicarValor(e.target.value)}
          onPaste={(e) => {
            const text = e.clipboardData.getData('text')
            if (!text) return
            e.preventDefault()
            aplicarValor(text)
          }}
          onBlur={onBlur}
          onKeyDown={onKeyDown}
        />
        <button
          type="button"
          disabled={disabled}
          className="flex-shrink-0 rounded-md border px-2"
          style={{
            borderColor: 'rgba(0,0,0,0.15)',
            background: 'transparent',
            color: 'inherit',
          }}
          aria-label="Abrir calendário"
          aria-expanded={aberto}
          onClick={() => setAberto((v) => !v)}
        >
          <Calendar size={16} />
        </button>
      </div>

      {aberto ? (
        <div className={popCls} style={popStyle} role="dialog" aria-label="Calendário">
          <div className="mb-2 flex items-center justify-between gap-1">
            <button
              type="button"
              className="rounded px-2 py-1 text-xs"
              onClick={() => {
                if (viewMonth === 0) {
                  setViewMonth(11)
                  setViewYear((y) => y - 1)
                } else setViewMonth((m) => m - 1)
              }}
            >
              ‹
            </button>
            <div className="flex min-w-0 flex-1 items-center justify-center gap-1">
              <span className="text-xs font-medium">{MESES_PT[viewMonth]}</span>
              {yearSelectRange ? (
                <select
                  className="max-w-[5.5rem] rounded border px-1 py-0.5 text-xs"
                  style={{ background: 'inherit', color: 'inherit' }}
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-xs font-medium">{viewYear}</span>
              )}
            </div>
            <button
              type="button"
              className="rounded px-2 py-1 text-xs"
              onClick={() => {
                if (viewMonth === 11) {
                  setViewMonth(0)
                  setViewYear((y) => y + 1)
                } else setViewMonth((m) => m + 1)
              }}
            >
              ›
            </button>
          </div>
          <div className="mb-1 grid grid-cols-7 gap-0.5 text-center text-[10px] opacity-70">
            {DIAS_SEMANA.map((d, i) => (
              <span key={`${d}-${i}`}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((day, i) =>
              day == null ? (
                <span key={`e-${i}`} />
              ) : (
                <button
                  key={`d-${day}`}
                  type="button"
                  className="rounded py-1 text-xs hover:opacity-80"
                  style={{
                    background:
                      parsed &&
                      parsed.getFullYear() === viewYear &&
                      parsed.getMonth() === viewMonth &&
                      parsed.getDate() === day
                        ? 'rgba(212,175,55,0.35)'
                        : undefined,
                  }}
                  onClick={() => escolherDia(day)}
                >
                  {day}
                </button>
              ),
            )}
          </div>
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              className="text-xs font-medium underline"
              onClick={() => {
                onChange(toBr(hoje))
                setAberto(false)
              }}
            >
              Hoje
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

'use client'

/** Subseção judiciária: busca por cidade/UF; texto livre permitido. */
import { useId, useMemo, type CSSProperties } from 'react'
import { filtrarSubsecoesSd } from '@/lib/seguro-defeso/auto-preenchimento'

export type CampoSubsecaoBuscaProps = {
  value: string
  onChange: (v: string) => void
  className?: string
  style?: CSSProperties
  maxLength?: number
  optionStyle?: CSSProperties
  placeholder?: string
}

export function CampoSubsecaoBusca({
  value,
  onChange,
  className,
  style,
  maxLength,
  optionStyle,
  placeholder,
}: CampoSubsecaoBuscaProps) {
  const listId = useId()
  const sugestoes = useMemo(() => filtrarSubsecoesSd(value), [value])

  return (
    <>
      <input
        type="text"
        className={className}
        style={style}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        list={listId}
        maxLength={maxLength}
        placeholder={placeholder}
        autoComplete="off"
      />
      <datalist id={listId}>
        {sugestoes.map((item) => (
          <option key={item} value={item} style={optionStyle} />
        ))}
      </datalist>
    </>
  )
}
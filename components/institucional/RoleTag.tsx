'use client'

type Props = {
  nome?: string | null
  cor?: string | null
  className?: string
}

/** Tag colorida do cargo ao lado do nome. */
export function RoleTag({ nome, cor, className = '' }: Props) {
  if (!nome) return null
  const color = cor || '#D4AF37'
  return (
    <span
      className={`inline-flex items-center text-[10px] px-2 py-0.5 rounded-full font-bold flex-shrink-0 ${className}`}
      style={{
        background: `${color}22`,
        color,
        border: `1px solid ${color}44`,
      }}
      title={nome}
    >
      {nome}
    </span>
  )
}

import Image from 'next/image'

type Props = {
  size?: number
  className?: string
}

/** Flor/asterisco amarelo da marca — mesmo asset que `/logo.png` (header, favicon, documentos). */
export function MarpleLogoIcon({ size = 20, className }: Props) {
  return (
    <Image
      src="/logo.png"
      alt=""
      width={size}
      height={size}
      aria-hidden
      className={className}
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        flexShrink: 0,
        display: 'block',
      }}
    />
  )
}
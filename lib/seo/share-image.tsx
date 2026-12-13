import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

export const shareImageAlt = 'Marple — IA para Advogados Previdenciários'
export const shareImageSize = { width: 1200, height: 630 }
export const shareImageContentType = 'image/png'

export async function renderShareImage(): Promise<ImageResponse> {
  const logoBytes = await readFile(join(process.cwd(), 'public', 'logo.png'))
  const logoSrc = `data:image/png;base64,${Buffer.from(logoBytes).toString('base64')}`

  return new ImageResponse(
    (
      <div
        style={{
          width: 1200,
          height: 630,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#050505',
          color: '#ffffff',
        }}
      >
        <img
          src={logoSrc}
          alt=""
          width={96}
          height={96}
          style={{ marginBottom: 28 }}
        />
        <div
          style={{
            display: 'flex',
            fontSize: 72,
            fontWeight: 700,
            letterSpacing: '-0.02em',
          }}
        >
          Marple
        </div>
        <div
          style={{
            display: 'flex',
            marginTop: 16,
            fontSize: 32,
            color: '#D4AF37',
          }}
        >
          IA para Advogados Previdenciários
        </div>
      </div>
    ),
    {
      ...shareImageSize,
    },
  )
}

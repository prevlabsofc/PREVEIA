/**
 * GET /api/manifest — manifest PWA estático.
 * Sem auth/banco: o proxy exclui esta rota do matcher (como /api/health).
 */

export const dynamic = 'force-static'

const DEFAULT_MANIFEST = {
  name: 'Marple — Inteligência Jurídica com IA',
  short_name: 'Marple',
  description: 'Plataforma de IA para advogados previdenciaristas',
  start_url: '/dashboard',
  display: 'standalone',
  background_color: '#050505',
  theme_color: '#D4AF37',
  orientation: 'portrait-primary',
  icons: [
    { src: '/logo.png', sizes: '192x192', type: 'image/png' },
    { src: '/logo.png', sizes: '512x512', type: 'image/png' },
  ],
  categories: ['business', 'productivity'],
  lang: 'pt-BR',
} as const

const MANIFEST_HEADERS = {
  'Content-Type': 'application/manifest+json',
  'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
  'Access-Control-Allow-Origin': '*',
} as const

export async function GET() {
  try {
    return new Response(JSON.stringify(DEFAULT_MANIFEST), {
      status: 200,
      headers: MANIFEST_HEADERS,
    })
  } catch {
    // Fallback mínimo válido se serialização ou runtime falhar
    const fallback = {
      name: 'Marple',
      short_name: 'Marple',
      start_url: '/',
      display: 'standalone',
      icons: [{ src: '/logo.png', sizes: '192x192', type: 'image/png' }],
    }
    return new Response(JSON.stringify(fallback), {
      status: 200,
      headers: MANIFEST_HEADERS,
    })
  }
}

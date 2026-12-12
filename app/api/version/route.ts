/**
 * GET /api/version — commit do deploy (Vercel) ou "dev" em local.
 * Usado pelo aviso de nova versão no app shell (sem consultar banco).
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const sha =
    process.env.VERCEL_GIT_COMMIT_SHA?.trim() ||
    process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA?.trim() ||
    ''
  const version = sha || 'dev'
  return Response.json(
    {
      version,
      short: version === 'dev' ? 'dev' : version.slice(0, 7),
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  )
}

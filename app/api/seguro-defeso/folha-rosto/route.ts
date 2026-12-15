/**
 * Alias legado → /api/folha-rosto (mantém compatibilidade SD).
 * Força agentType=seguro-defeso no body.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(req: Request) {
  let body: Record<string, unknown> = {}
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    body = {}
  }
  body.agentType = body.agentType || 'seguro-defeso'
  body.agentKey = body.agentKey || 'seguro-defeso'

  const { POST: handleGenerico } = await import('@/app/api/folha-rosto/route')
  return handleGenerico(
    new Request(req.url, {
      method: 'POST',
      headers: req.headers,
      body: JSON.stringify(body),
    }),
  )
}

/**
 * Log operacional de rotas API — sem dados de cliente.
 * Formato fixo para filtrar no console da Vercel.
 */

export function logRotaApi(
  rota: string,
  status: number,
  startedAtMs: number,
): void {
  const duracao_ms = Math.max(0, Date.now() - startedAtMs)
  console.log(
    `[api] rota=${rota} status=${status} duracao_ms=${duracao_ms}`,
  )
}

/** Executa o handler e registra status + duração (sempre JSON em falha não tratada). */
export async function comLogRota(
  rota: string,
  handler: () => Promise<Response>,
  opts?: { erroGenerico?: string },
): Promise<Response> {
  const t0 = Date.now()
  try {
    const res = await handler()
    logRotaApi(rota, res.status, t0)
    return res
  } catch (e: unknown) {
    const status = 500
    logRotaApi(rota, status, t0)
    console.error(`[api] rota=${rota} falha codigo=EXCECAO_NAO_TRATADA status=500`)
    const msg =
      opts?.erroGenerico ||
      (e instanceof Error ? e.message : 'Erro interno')
    return Response.json(
      { erro: msg, codigo: 'EXCECAO_NAO_TRATADA', error: msg },
      { status },
    )
  }
}

/**
 * Inscreve em Realtime só enquanto a aba está visível.
 * Ao ocultar: teardown; ao voltar: setup de novo.
 * Evita canais ociosos consumindo memória/conexões no Postgres.
 */

export type RealtimeSubscription = {
  unsubscribe: () => void
}

/**
 * @param setup — cria a inscrição e devolve teardown (ex.: removeChannel)
 * @returns cleanup completo (remove listener + unsubscribe)
 */
export function subscribeWhileVisible(
  setup: () => RealtimeSubscription,
): () => void {
  let current: RealtimeSubscription | null = null

  function start() {
    if (current || typeof document === 'undefined') return
    if (document.visibilityState === 'hidden') return
    current = setup()
  }

  function stop() {
    current?.unsubscribe()
    current = null
  }

  function onVisibility() {
    if (document.visibilityState === 'hidden') stop()
    else start()
  }

  start()
  document.addEventListener('visibilitychange', onVisibility)

  return () => {
    document.removeEventListener('visibilitychange', onVisibility)
    stop()
  }
}

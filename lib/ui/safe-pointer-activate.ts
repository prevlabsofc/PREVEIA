/**
 * Ativação segura de cards/botões em mobile: evita toque fantasma
 * (pointerup que “vaza” de overlay/tutorial/teclado).
 */

export const SAFE_ACTIVATE_GUARD_MS = 400

type PointerState = {
  pointerId: number | null
  target: EventTarget | null
}

export function createPointerGate() {
  const state: PointerState = { pointerId: null, target: null }
  let guardUntil = 0

  return {
    /** Bloqueia ativações pelos próximos `ms` (após montar / fechar overlay). */
    armGuard(ms = SAFE_ACTIVATE_GUARD_MS) {
      guardUntil = Date.now() + ms
    },
    isGuarded() {
      return Date.now() < guardUntil
    },
    onPointerDown(e: Pick<PointerEvent, 'pointerId' | 'currentTarget'>) {
      state.pointerId = e.pointerId
      state.target = e.currentTarget
    },
    /**
     * true só se o pointerup ocorreu no mesmo alvo do pointerdown
     * e fora da janela de guarda.
     */
    shouldActivate(
      e: Pick<PointerEvent, 'pointerId' | 'currentTarget'>,
    ): boolean {
      if (Date.now() < guardUntil) {
        state.pointerId = null
        state.target = null
        return false
      }
      const ok =
        state.pointerId === e.pointerId && state.target === e.currentTarget
      state.pointerId = null
      state.target = null
      return ok
    },
    cancel() {
      state.pointerId = null
      state.target = null
    },
  }
}

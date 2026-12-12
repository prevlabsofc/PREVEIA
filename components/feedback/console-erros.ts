/**
 * Buffer em memória dos últimos erros de console (PROMPT Y — reportar problema).
 */

const MAX = 30

export type ConsoleErroCapturado = {
  tipo: 'error' | 'unhandledrejection'
  mensagem: string
  em: string
}

let buffer: ConsoleErroCapturado[] = []
let instalado = false

function push(item: ConsoleErroCapturado) {
  buffer = [...buffer.slice(-(MAX - 1)), item]
}

export function instalarCapturaConsoleErros() {
  if (typeof window === 'undefined' || instalado) return
  instalado = true

  window.addEventListener('error', (ev) => {
    const msg =
      ev.message ||
      (ev.error instanceof Error ? ev.error.message : 'erro desconhecido')
    push({
      tipo: 'error',
      mensagem: String(msg).slice(0, 500),
      em: new Date().toISOString(),
    })
  })

  window.addEventListener('unhandledrejection', (ev) => {
    const reason = ev.reason
    const msg =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'promise rejeitada'
    push({
      tipo: 'unhandledrejection',
      mensagem: String(msg).slice(0, 500),
      em: new Date().toISOString(),
    })
  })
}

export function obterUltimosErrosConsole(): ConsoleErroCapturado[] {
  return [...buffer]
}

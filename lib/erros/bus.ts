import type { RelatorioErro } from '@/lib/erros/tipos'

export type ModoAvisoErro = 'toast' | 'tela'

export type EventoErroMarple =
  | {
      tipo: 'aviso'
      relatorio: RelatorioErro
      modo: ModoAvisoErro
      onRetry?: () => void
    }
  | {
      tipo: 'online'
    }

type Listener = (evento: EventoErroMarple) => void

const listeners = new Set<Listener>()

export function emitirAvisoErro(opts: {
  relatorio: RelatorioErro
  modo?: ModoAvisoErro
  onRetry?: () => void
}): void {
  const evento: EventoErroMarple = {
    tipo: 'aviso',
    relatorio: opts.relatorio,
    modo: opts.modo || 'toast',
    onRetry: opts.onRetry,
  }
  for (const fn of listeners) {
    try {
      fn(evento)
    } catch {
      /* listener não deve quebrar o fluxo */
    }
  }
}

export function emitirConexaoOnline(): void {
  const evento: EventoErroMarple = { tipo: 'online' }
  for (const fn of listeners) {
    try {
      fn(evento)
    } catch {
      /* ignore */
    }
  }
}

export function ouvirAvisosErro(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

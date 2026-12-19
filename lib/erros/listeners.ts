/**
 * Listeners globais: offline/online, unhandledrejection, error.
 */

import { emitirAvisoErro, emitirConexaoOnline } from '@/lib/erros/bus'
import { classificarErroRede, classificarErroTela } from '@/lib/erros/classificar'
import { obterVersaoApp } from '@/lib/erros/contexto'
import { registrarErroAutomatico } from '@/lib/erros/registrar'

let instalado = false

function enriquecerVersao(
  relatorio: ReturnType<typeof classificarErroTela>,
): void {
  void obterVersaoApp().then((v) => {
    if (v) relatorio.versaoApp = v
  })
}

export function instalarListenersErroGlobais(): void {
  if (typeof window === 'undefined' || instalado) return
  instalado = true

  window.addEventListener('offline', () => {
    const relatorio = classificarErroRede({
      mensagem: 'navigator.onLine=false',
      timeout: false,
    })
    enriquecerVersao(relatorio)
    emitirAvisoErro({ relatorio, modo: 'toast' })
  })

  window.addEventListener('online', () => {
    emitirConexaoOnline()
  })

  window.addEventListener('unhandledrejection', (ev) => {
    const reason = ev.reason
    // Evita ruido de aborts / cancelamentos esperados
    if (reason && typeof reason === 'object' && 'name' in reason) {
      const name = String((reason as { name?: string }).name || '')
      if (name === 'AbortError') return
    }
    const msg =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'unhandledrejection'

    // Rede sem tratamento
    if (
      typeof navigator !== 'undefined' &&
      !navigator.onLine
    ) {
      const relatorio = classificarErroRede({ mensagem: msg })
      enriquecerVersao(relatorio)
      emitirAvisoErro({ relatorio, modo: 'toast' })
      return
    }

    const relatorio = classificarErroTela(reason)
    enriquecerVersao(relatorio)
    void registrarErroAutomatico(relatorio)
    emitirAvisoErro({ relatorio, modo: 'toast' })
  })

  window.addEventListener('error', (ev) => {
    // Erros de script/resource
    if (ev.message === 'ResizeObserver loop limit exceeded') return
    if (ev.message === 'ResizeObserver loop completed with undelivered notifications.') {
      return
    }
    const relatorio = classificarErroTela(
      ev.error || ev.message || 'window.error',
    )
    enriquecerVersao(relatorio)
    void registrarErroAutomatico(relatorio)
    emitirAvisoErro({ relatorio, modo: 'toast' })
  })
}

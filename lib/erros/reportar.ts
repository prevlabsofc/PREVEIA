/**
 * API pública para componentes: mostrar aviso Marple a partir de qualquer erro.
 */

import { emitirAvisoErro } from '@/lib/erros/bus'
import {
  classificarErroRede,
  classificarErroTela,
  montarRelatorioErro,
} from '@/lib/erros/classificar'
import { obterVersaoApp } from '@/lib/erros/contexto'
import { registrarErroAutomatico } from '@/lib/erros/registrar'
import { MarpleErro, type RelatorioErro } from '@/lib/erros/tipos'

export type ReportarErroOpts = {
  modo?: 'toast' | 'tela'
  onRetry?: () => void
  statusHttp?: number | null
  rotaApi?: string | null
  metodo?: string | null
  timeout?: boolean
  semRegistroAuto?: boolean
  avisar?: boolean
}

export function reportarErro(
  erro: unknown,
  opts: ReportarErroOpts = {},
): RelatorioErro {
  let relatorio: RelatorioErro

  if (erro instanceof MarpleErro) {
    relatorio = erro.relatorio
  } else if (opts.timeout || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    relatorio = classificarErroRede({
      mensagem: erro,
      rotaApi: opts.rotaApi,
      metodo: opts.metodo,
      timeout: opts.timeout,
    })
  } else if (opts.statusHttp != null || opts.rotaApi) {
    relatorio = montarRelatorioErro({
      statusHttp: opts.statusHttp,
      mensagem: erro,
      rotaApi: opts.rotaApi,
      metodo: opts.metodo,
      timeout: opts.timeout,
      origem: opts.rotaApi ? 'api' : 'desconhecido',
    })
  } else {
    relatorio = classificarErroTela(erro)
  }

  void obterVersaoApp().then((v) => {
    if (v) relatorio.versaoApp = v
  })

  if (!opts.semRegistroAuto) {
    void registrarErroAutomatico(relatorio)
  }

  if (opts.avisar !== false) {
    emitirAvisoErro({
      relatorio,
      modo: opts.modo || 'toast',
      onRetry: opts.onRetry,
    })
  }

  return relatorio
}

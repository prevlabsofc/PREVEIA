/**
 * Stubs de integração — NÃO chama APIs pagas.
 * Após aprovação (ZapSign recomendado), implementar envio + webhook aqui.
 */

import type {
  AssinaturaEnvelopeStub,
  AssinaturaProvedor,
  AssinaturaStatus,
} from './tipos'
import { ENV_ASSINATURA } from './tipos'

export type ResultadoStub = {
  ok: false
  codigo: 'nao_configurado' | 'provedor_pendente' | 'sem_chave'
  mensagem: string
}

/** Provedor recomendado no Z5 (justificativa no retorno do prompt). */
export const PROVEDOR_RECOMENDADO: AssinaturaProvedor = 'zapsign'

export function provedorConfigurado(provedor: AssinaturaProvedor): boolean {
  if (provedor === 'zapsign') {
    return Boolean(process.env[ENV_ASSINATURA.zapsign.apiToken]?.trim())
  }
  return Boolean(process.env[ENV_ASSINATURA.clicksign.accessToken]?.trim())
}

/**
 * Envio desativado até aprovação + chaves.
 * Mantém a assinatura da API futura para o restante do app.
 */
export async function enviarParaAssinatura(
  _envelope: AssinaturaEnvelopeStub,
): Promise<ResultadoStub> {
  return {
    ok: false,
    codigo: 'provedor_pendente',
    mensagem:
      'Assinatura digital aguarda aprovação do provedor (recomendado: ZapSign). Nenhuma API paga foi chamada.',
  }
}

export async function processarWebhookStub(_opts: {
  provedor: AssinaturaProvedor
  payload: unknown
}): Promise<{ status: AssinaturaStatus; mensagem: string }> {
  return {
    status: 'aguardando_config',
    mensagem: 'Webhook stub — integração ainda não ativada.',
  }
}

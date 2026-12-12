/**
 * Partes fixas (endereçamento, fechamento, assinatura) do modelo — sem IA.
 * Montagem no formato atual com logo já tratada na rota.
 */

import {
  montarBlocosFixosPreenchidos,
  type BlocosFixosHibrida,
} from '@/lib/peticoes/hibrida-generica'
import { preencherPlaceholders, type MapaPlaceholders } from './placeholders'
import type { SecoesRedacao } from './tipos'

export function blocosFixosPeticao(opts: {
  formData: Record<string, unknown>
  lawyer: Record<string, unknown>
  clientName: string
  agentType?: string
}): Pick<BlocosFixosHibrida, 'enderecamento' | 'fecho_assinatura'> {
  const fixed = montarBlocosFixosPreenchidos(opts)
  return {
    enderecamento: fixed.enderecamento,
    fecho_assinatura: fixed.fecho_assinatura,
  }
}

export function montarTextoPeticaoHibrida(opts: {
  enderecamento: string
  fecho: string
  secoes: SecoesRedacao
  mapa: MapaPlaceholders
  avisosCitacao?: string[]
}): string {
  const q = preencherPlaceholders(opts.secoes.qualificacao, opts.mapa)
  const f = preencherPlaceholders(opts.secoes.fatos, opts.mapa)
  const fund = preencherPlaceholders(opts.secoes.fundamentacao, opts.mapa)
  const p = preencherPlaceholders(opts.secoes.pedidos, opts.mapa)

  const aviso =
    opts.avisosCitacao && opts.avisosCitacao.length > 0
      ? `\n\n<!-- AVISO_CITACAO -->\n${opts.avisosCitacao.join('\n')}\n`
      : ''

  return [
    opts.enderecamento,
    '',
    q,
    '',
    'DOS FATOS',
    '',
    f,
    '',
    'DO DIREITO',
    '',
    fund,
    '',
    'DOS PEDIDOS',
    '',
    p,
    '',
    opts.fecho,
    aviso,
  ]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

import 'server-only'

/**
 * Motor de preenchimento de modelos base (docxtemplater + pizzip).
 * NÃO altera texto jurídico — só preenche {{campos}}.
 * NÃO consome cota de IA.
 */

import {
  preencherTemplateDocx,
  sobrouMarcadorNoDocx,
} from '@/lib/modelos/preencher-docx'
import {
  dadosParaDocxtemplater,
  type MontarDadosInput,
  montarDadosPreenchimento,
} from '@/lib/modelos/montar-dados'
import { injetarLogoCabecalhoDocx } from '@/lib/modelos-pessoais/docx-injetar-logo'
import type { DadosPreenchimentoModelo } from '@/lib/modelos/tipos-base'

export { preencherTemplateDocx, sobrouMarcadorNoDocx }

export type PreencherModeloOpts = {
  templateBuffer: Buffer
  dados?: DadosPreenchimentoModelo
  montar?: MontarDadosInput
  /** Logo do escritório (genéricos). */
  logoDataUrl?: string | null
  logoAlign?: 'left' | 'center' | null
  injetarLogo?: boolean
}

export async function preencherModeloBase(
  opts: PreencherModeloOpts,
): Promise<{ buffer: Buffer; dados: DadosPreenchimentoModelo }> {
  const dados =
    opts.dados ||
    (opts.montar
      ? montarDadosPreenchimento(opts.montar)
      : montarDadosPreenchimento({ cliente: {} }))

  const nested = dadosParaDocxtemplater(dados)
  let buffer = preencherTemplateDocx(opts.templateBuffer, nested)

  if (opts.injetarLogo !== false && opts.logoDataUrl) {
    buffer = await injetarLogoCabecalhoDocx(buffer, {
      logoDataUrl: opts.logoDataUrl,
      align: opts.logoAlign || 'left',
      incluirLogo: true,
    })
  }

  return { buffer, dados }
}

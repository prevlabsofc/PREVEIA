/**
 * DOCX do Seguro-Defeso — preenche a matriz V3 (não cria documento do zero).
 */

import type { DadosAdvogadoPeticao } from '@/lib/peticao-export'
import {
  type ConteudoSeguroDefeso,
  parseConteudoSeguroDefeso,
} from '@/lib/seguro-defeso'
import {
  gerarPeticaoMatrizDocx,
  modeloPeticaoMatrizDisponivel,
} from '@/lib/seguro-defeso/peticao-matriz-impl'
import type { DadosSeguroDefeso } from '@/lib/seguro-defeso/tipos'

export async function montarDocxSeguroDefeso(opts: {
  text: string
  adv: DadosAdvogadoPeticao
  conteudo?: ConteudoSeguroDefeso | null
  dados?: DadosSeguroDefeso | null
  escritorioRodape?: {
    endereco?: string
    telefones?: string
    email?: string
  }
}): Promise<Buffer | null> {
  const c = opts.conteudo || parseConteudoSeguroDefeso(opts.text)
  const dados = opts.dados || c?.dadosFonte || null
  if (!dados) return null
  if (!modeloPeticaoMatrizDisponivel()) return null

  const telefones =
    opts.escritorioRodape?.telefones ||
    String(opts.adv.phone || '').trim() ||
    undefined
  const email =
    opts.escritorioRodape?.email ||
    String(opts.adv.email || '').trim() ||
    undefined

  const gerado = gerarPeticaoMatrizDocx(dados, {
    conteudo: c,
    escritorio: {
      enderecoRodape: opts.escritorioRodape?.endereco,
      telefones,
      email,
      logoDataUrl: String(opts.adv.logo_url || '').trim() || null,
    },
    textoAuxilioTerceiros: dados.textoAuxilioTerceiros,
  })

  if (gerado.bloqueado || !gerado.modeloDisponivel || !gerado.buffer.length) {
    if (gerado.avisos.length) {
      console.warn('[seguro-defeso/docx]', gerado.avisos.join('; '))
    }
    return null
  }
  return gerado.buffer
}

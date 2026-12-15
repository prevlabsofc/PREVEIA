/**
 * Monta os arquivos finais conforme posição capa | separada.
 */

import PizZip from 'pizzip'
import { combinarFolhaComPeticaoDocx } from '@/lib/folha-rosto/combinar-peticao'
import {
  nomesArquivosFolha,
  type PosicaoFolhaRosto,
} from '@/lib/folha-rosto/posicao'

export type ArquivoEntrega = { nome: string; buffer: Buffer }

export function montarEntregaFolhaRosto(opts: {
  posicao: PosicaoFolhaRosto
  folhaBuf: Buffer
  peticaoBuf: Buffer
  nomeBase: string
}): { arquivos: ArquivoEntrega[]; zip?: Buffer } {
  const nomes = nomesArquivosFolha(opts.nomeBase)

  if (opts.posicao === 'capa') {
    const combinado = combinarFolhaComPeticaoDocx(
      opts.folhaBuf,
      opts.peticaoBuf,
    )
    return {
      arquivos: [{ nome: nomes.capa, buffer: combinado }],
    }
  }

  const arquivos: ArquivoEntrega[] = [
    { nome: nomes.peticao, buffer: opts.peticaoBuf },
    { nome: nomes.folha, buffer: opts.folhaBuf },
  ]

  const zip = new PizZip()
  for (const a of arquivos) {
    zip.file(a.nome, a.buffer)
  }
  const zipBuf = Buffer.from(
    zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }),
  )

  return { arquivos, zip: zipBuf }
}

/**
 * Gera e serializa a folha de rosto no momento da geração da petição
 * (não recalcular a cada download).
 */

import { gerarFolhaRosto } from '@/lib/folha-rosto/gerar-folha-rosto'
import { mapearEntradaFolhaRosto } from '@/lib/folha-rosto/mapeamentos'
import {
  CHAVE_FORM_FOLHA_DOCX_B64,
  CHAVE_FORM_FOLHA_HTML,
  CHAVE_FORM_POSICAO_FOLHA,
  normalizarPosicaoFolha,
  POSICAO_FOLHA_PADRAO,
} from '@/lib/folha-rosto/posicao'
import type { EscritorioFolhaRosto } from '@/lib/folha-rosto/tipos'
import { highlightCompletarHtml } from '@/lib/peticao/completar'

export function persistirFolhaNaGeracao(opts: {
  agentKey: string
  form: Record<string, unknown>
  escritorio: EscritorioFolhaRosto
  logoDataUrl?: string | null
}): {
  formPatch: Record<string, string>
  avisos: string[]
  pendencias: string[]
  buffer: Buffer
} {
  const formPatch: Record<string, string> = {}
  const posicao = normalizarPosicaoFolha(
    opts.form[CHAVE_FORM_POSICAO_FOLHA] || POSICAO_FOLHA_PADRAO,
  )
  formPatch[CHAVE_FORM_POSICAO_FOLHA] = posicao

  try {
    const entrada = mapearEntradaFolhaRosto({
      agentKey: opts.agentKey,
      form: opts.form,
      escritorio: opts.escritorio,
    })
    const gerado = gerarFolhaRosto(entrada, {
      logoDataUrl: opts.logoDataUrl,
      gerarMesmoComPendencias: true,
    })
    const avisos = [...gerado.avisos]
    if (gerado.buffer.length > 0) {
      formPatch[CHAVE_FORM_FOLHA_DOCX_B64] = gerado.buffer.toString('base64')
      const resumo = Object.entries(gerado.valores.mapa)
        .map(([k, v]) => `${k}: ${v}`)
        .join('\n')
      formPatch[CHAVE_FORM_FOLHA_HTML] = highlightCompletarHtml(
        `<pre style="white-space:pre-wrap;font-family:Times New Roman,serif;font-size:12px;">${resumo}</pre>`,
      )
    } else {
      avisos.push('folha_rosto_nao_gerada')
    }
    return {
      formPatch,
      avisos,
      pendencias: gerado.pendencias,
      buffer: gerado.buffer,
    }
  } catch (err) {
    return {
      formPatch,
      avisos: [err instanceof Error ? err.message : 'Falha ao gerar folha'],
      pendencias: [],
      buffer: Buffer.alloc(0),
    }
  }
}

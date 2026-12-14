/**
 * Implementação da folha de rosto (fs/path/pizzip).
 * Wrapper fino sobre o gerador genérico em lib/folha-rosto.
 */

import { entradaGenericaSeguroDefeso } from '@/lib/folha-rosto/adaptador-seguro-defeso'
import {
  CAMINHO_MODELO_FOLHA_PADRAO,
  assertUmaPaginaHeuristica,
  carregarModeloFolhaRosto,
  compararPartesImutaveisFolha,
  conferirTextosFixosFolha as conferirTextosFixosFolhaGen,
  gerarFolhaRosto,
  modeloFolhaRostoDisponivel,
  resolverCaminhoModeloFolhaRosto,
  textoPlanoFolhaDocx,
  TEXTOS_FIXOS_FOLHA_ESTRUTURA,
} from '@/lib/folha-rosto/gerar-folha-rosto'
import type { EntradaFolhaRosto } from '@/lib/seguro-defeso/folha-rosto-valores'
import {
  conferirFolhaComPeticao,
  montarValoresFolhaRosto,
} from '@/lib/seguro-defeso/folha-rosto-valores'

/** @deprecated Use TEXTOS_FIXOS_FOLHA_ESTRUTURA + título SD na config. */
export const TEXTOS_FIXOS_FOLHA_ROSTO = [
  ...TEXTOS_FIXOS_FOLHA_ESTRUTURA,
  'Concessão de Seguro-Defeso 2025/2026',
  'Defeso: 15/11/25 a 15/03/26',
  'Circunstância superveniente: O MPA anunciou a suspensão das entrevistas no ciclo então vigente (22/10/2026) para aperfeiçoamento, sem efeito retroativo presumido.',
] as const

export { CAMINHO_MODELO_FOLHA_PADRAO as CAMINHO_MODELO_FOLHA_ROSTO }

export type ResultadoGeracaoFolha = {
  buffer: Buffer
  valores: ReturnType<typeof montarValoresFolhaRosto>
  divergencias: string[]
  modeloDisponivel: boolean
  avisos: string[]
}

export {
  resolverCaminhoModeloFolhaRosto,
  modeloFolhaRostoDisponivel,
  carregarModeloFolhaRosto,
  textoPlanoFolhaDocx,
  assertUmaPaginaHeuristica,
  compararPartesImutaveisFolha,
}

export function gerarFolhaRostoDocx(
  entrada: EntradaFolhaRosto,
  opts?: {
    caminhoModelo?: string
    modeloBuffer?: Buffer
    logoDataUrl?: string | null
  },
): ResultadoGeracaoFolha {
  const valores = montarValoresFolhaRosto(entrada)
  const divergencias = conferirFolhaComPeticao(valores.mapa, entrada.dados)
  const gen = entradaGenericaSeguroDefeso(entrada)
  gen.extras = {
    ...gen.extras,
    provas: valores.provas,
  }
  const r = gerarFolhaRosto(gen, opts)
  return {
    buffer: r.buffer,
    valores,
    divergencias,
    modeloDisponivel: r.modeloDisponivel,
    avisos: r.avisos,
  }
}

export function conferirTextosFixosFolha(
  modeloBuffer: Buffer,
  geradoBuffer: Buffer,
): { ok: boolean; faltando: string[] } {
  return conferirTextosFixosFolhaGen(modeloBuffer, geradoBuffer, 'seguro-defeso')
}

export function montarHtmlPreviewFolhaRosto(
  valores: ReturnType<typeof montarValoresFolhaRosto>,
  escritorio: EntradaFolhaRosto['escritorio'],
  opts?: {
    pendenciasQuestionario?: string[]
    logoDataUrl?: string | null
    dadosParteAutora?: EntradaFolhaRosto['dados']
  },
): string {
  const m = valores.mapa
  const mark = (v: string) => {
    const esc = escapeHtml(v)
    if (v.includes('[PENDENTE:')) {
      return esc.replace(
        /\[PENDENTE: ([^\]]+)\]/g,
        '<mark style="background:#fef08a;padding:0 2px;">[PENDENTE: $1]</mark>',
      )
    }
    return esc
  }

  const nomeEscNorm = (escritorio.nome || '').trim().toLowerCase()
  const advs = escritorio.advogados
    .filter((a) => a.nome.trim())
    .filter(
      (a) => !nomeEscNorm || a.nome.trim().toLowerCase() !== nomeEscNorm,
    )
    .slice(0, 2)
    .map((a) => {
      const oab = (a.oab || '').trim()
      return `<div>${escapeHtml(a.nome)}${oab ? ` — ${escapeHtml(oab)}` : ''}</div>`
    })
    .join('')

  const logoHtml = opts?.logoDataUrl?.startsWith('data:image/')
    ? `<div style="text-align:center;margin:0 0 10px;"><img src="${escapeHtml(opts.logoDataUrl)}" alt="" style="max-height:48px;max-width:160px;object-fit:contain;"/></div>`
    : ''
  const nomeEscritorioHtml = escritorio.nome
    ? `<p style="text-align:center;margin:0 0 8px;font-size:12px;color:#334155;">${escapeHtml(escritorio.nome)}</p>`
    : ''

  const parteAutora = `${m.NOME}, ${m.NASCIMENTO} (${m.IDADE}) e CPF: ${m.CPF}`

  return `<div class="folha-rosto-preview" style="font-family:Georgia,'Times New Roman',serif;font-size:13px;line-height:1.45;color:#111;background:#fff;padding:20px 22px;border:1px solid #e5e7eb;border-radius:4px;">
  ${logoHtml}
  ${nomeEscritorioHtml}
  <h2 style="text-align:center;margin:0 0 4px;font-size:16px;">FOLHA DE ROSTO PROCESSUAL</h2>
  <p style="text-align:center;margin:0 0 14px;font-size:12px;color:#334155;">Quadro Sinóptico da Petição Inicial<br/>Concessão de Seguro-Defeso 2025/2026</p>
  <p style="margin:4px 0;">Parte autora: ${mark(parteAutora)}.</p>
  <p style="margin:4px 0;">Recurso: ${mark(m.RECURSO)}</p>
  </div>`
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export {
  nomeArquivoFolhaRosto,
  nomeArquivoPeticaoInicial,
  tituloDocumentoSeguroDefeso,
} from '@/lib/seguro-defeso/nomes'
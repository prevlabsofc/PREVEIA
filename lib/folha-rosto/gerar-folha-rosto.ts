/**
 * Gerador genérico de folha de rosto (DOCX/XML).
 */

import fs from 'fs'
import path from 'path'
import PizZip from 'pizzip'
import {
  aplicarBloco07Escritorio,
  aplicarCheckboxesProvas,
  aplicarRotulosProvasTemplate,
  aplicarSintese04OutrosTipos,
  aplicarSinteseSdPeriodos,
  aplicarTextosConfigTipo,
  removerCircunstanciaSuperveniente,
} from '@/lib/folha-rosto/aplicar-secoes'
import {
  configFolhaPorTipo,
  TEXTO_TEMPLATE_TITULO_SD,
} from '@/lib/folha-rosto/config-por-tipo'
import type {
  EntradaFolhaRostoGenerica,
  ResultadoGeracaoFolha,
} from '@/lib/folha-rosto/tipos'
import { montarValoresFolha } from '@/lib/folha-rosto/valores'
import {
  assertSemColchetesMaiusculos,
  assertSemColorPlaceholder,
  assertSemShadingPlaceholder,
  extrairSectPr,
  limparColorPlaceholderRestante,
  limparShadingAmareloMantidos,
  limparShadingsPlaceholderRestantes,
  PARTES_IMUTAVEIS_FOLHA_DOCX,
  substituirPlaceholdersNoXml,
  textoPlanoDeXml,
} from '@/lib/seguro-defeso/docx-xml'

export const CAMINHO_MODELO_FOLHA_PADRAO = path.join(
  process.cwd(),
  'templates',
  'Folha_de_Rosto_Padrao.docx',
)

/** Textos do modelo SD que permanecem para tipo seguro-defeso. */
export const TEXTOS_FIXOS_FOLHA_ESTRUTURA = [
  'FOLHA DE ROSTO PROCESSUAL',
  'Quadro Sinóptico da Petição Inicial',
  '02 — INFORMAÇÕES PARA TRAMITAÇÃO',
] as const

export function resolverCaminhoModeloFolhaRosto(): string {
  if (fs.existsSync(CAMINHO_MODELO_FOLHA_PADRAO)) return CAMINHO_MODELO_FOLHA_PADRAO
  const legado = path.join(
    process.cwd(),
    'templates',
    'Folha_de_Rosto_Matriz_Marple_Rural_V1.docx',
  )
  if (fs.existsSync(legado)) return legado
  const fallback = path.join(
    process.cwd(),
    'assets',
    'modelos',
    'folha-rosto-seguro-defeso-v1.docx',
  )
  if (fs.existsSync(fallback)) return fallback
  return CAMINHO_MODELO_FOLHA_PADRAO
}

export function modeloFolhaRostoDisponivel(caminho?: string): boolean {
  try {
    const p = caminho || resolverCaminhoModeloFolhaRosto()
    return fs.existsSync(p)
  } catch {
    return false
  }
}

export function carregarModeloFolhaRosto(caminho?: string): Buffer {
  const p = caminho || resolverCaminhoModeloFolhaRosto()
  if (!fs.existsSync(p)) {
    throw new Error(
      'Modelo oficial de folha de rosto não disponível. Sinalizar pendência; não inventar substituto.',
    )
  }
  return fs.readFileSync(p)
}

export function gerarFolhaRosto(
  entrada: EntradaFolhaRostoGenerica,
  opts?: {
    caminhoModelo?: string
    modeloBuffer?: Buffer
    logoDataUrl?: string | null
    /**
     * Download: gera mesmo com pendências (placeholders), para o botão
     * "Baixar" não ficar 503 só por campo faltante.
     */
    gerarMesmoComPendencias?: boolean
  },
): ResultadoGeracaoFolha {
  const avisos: string[] = []
  const valores = montarValoresFolha(entrada)
  const pendencias = [...valores.pendencias]
  const temPendenteNoMapa = Object.values(valores.mapa).some((v) =>
    /\[(?:PENDENTE|COMPLETAR):/i.test(String(v)),
  )
  const bloquearPorPendencia =
    (pendencias.length > 0 || temPendenteNoMapa) &&
    !opts?.gerarMesmoComPendencias
  if (bloquearPorPendencia) {
    return {
      buffer: Buffer.alloc(0),
      valores,
      divergencias: [],
      modeloDisponivel: modeloFolhaRostoDisponivel(opts?.caminhoModelo),
      avisos: [
        'Campos obrigatórios pendentes — folha não gerada.',
        ...pendencias.slice(0, 8),
      ],
      pendencias,
    }
  }
  if (
    opts?.gerarMesmoComPendencias &&
    (pendencias.length > 0 || temPendenteNoMapa)
  ) {
    avisos.push(
      'Folha gerada com pendências — revise campos marcados antes do protocolo.',
    )
  }

  let modelo: Buffer
  try {
    modelo = opts?.modeloBuffer || carregarModeloFolhaRosto(opts?.caminhoModelo)
  } catch (err) {
    return {
      buffer: Buffer.alloc(0),
      valores,
      divergencias: [],
      modeloDisponivel: false,
      avisos: [
        err instanceof Error
          ? err.message
          : 'Modelo oficial de folha de rosto não disponível',
      ],
      pendencias,
    }
  }

  const zip = new PizZip(modelo)
  const docFile = zip.file('word/document.xml')
  if (!docFile) {
    return {
      buffer: Buffer.alloc(0),
      valores,
      divergencias: [],
      modeloDisponivel: true,
      avisos: ['document.xml ausente no modelo'],
      pendencias,
    }
  }

  let docXml = docFile.asText()
  try {
    if (entrada.tipo !== 'seguro-defeso') {
      docXml = aplicarRotulosProvasTemplate(docXml, entrada.tipo)
    }
    if (entrada.tipo === 'seguro-defeso' && valores.sdSemConcessoesAnteriores) {
      docXml = aplicarSinteseSdPeriodos(docXml)
    }
    docXml = substituirPlaceholdersNoXml(docXml, valores.mapa)
    docXml = aplicarTextosConfigTipo(docXml, entrada)
    docXml = aplicarSintese04OutrosTipos(docXml, entrada, valores)
    docXml = removerCircunstanciaSuperveniente(
      docXml,
      Boolean(valores.removerCircunstanciaSuperveniente),
    )
    docXml = aplicarCheckboxesProvas(docXml, entrada.tipo, valores.provas)
    docXml = aplicarBloco07Escritorio(docXml, entrada.escritorio)
    docXml = limparShadingAmareloMantidos(docXml)
    docXml = limparShadingsPlaceholderRestantes(docXml)
    docXml = limparColorPlaceholderRestante(docXml)
    if (!opts?.gerarMesmoComPendencias) {
      assertSemColchetesMaiusculos(docXml)
      assertSemShadingPlaceholder(docXml)
      assertSemColorPlaceholder(docXml)
    } else {
      try {
        assertSemColchetesMaiusculos(docXml)
        assertSemShadingPlaceholder(docXml)
        assertSemColorPlaceholder(docXml)
      } catch (softErr) {
        avisos.push(
          softErr instanceof Error ? softErr.message : String(softErr),
        )
      }
    }
  } catch (err) {
    return {
      buffer: Buffer.alloc(0),
      valores,
      divergencias: [],
      modeloDisponivel: true,
      avisos: [err instanceof Error ? err.message : String(err)],
      pendencias,
    }
  }

  zip.file('word/document.xml', docXml)
  void opts?.logoDataUrl

  const buffer = Buffer.from(
    zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }),
  )

  const zip2 = new PizZip(buffer)
  const checkXml = zip2.file('word/document.xml')?.asText() || ''
  const plain = textoPlanoDeXml(checkXml)
  if (/\[[xX ]\]/.test(plain)) {
    avisos.push(
      'Marcadores textuais [x]/[ ] no quadro 05 (deveriam ser drawings)',
    )
  }

  return {
    buffer,
    valores,
    divergencias: [],
    modeloDisponivel: true,
    avisos,
    pendencias,
  }
}

export function textoPlanoFolhaDocx(buffer: Buffer): string {
  const zip = new PizZip(buffer)
  const doc = zip.file('word/document.xml')
  if (!doc) return ''
  return textoPlanoDeXml(doc.asText())
}

export function compararPartesImutaveisFolha(
  modelo: Buffer,
  gerado: Buffer,
): { ok: boolean; diffs: string[] } {
  const mat = new PizZip(modelo)
  const ger = new PizZip(gerado)
  const diffs: string[] = []
  for (const parte of PARTES_IMUTAVEIS_FOLHA_DOCX) {
    const a = mat.file(parte)?.asText()
    const b = ger.file(parte)?.asText()
    if (a == null && b == null) continue
    if (a !== b) diffs.push(parte)
  }
  const sectOk =
    extrairSectPr(mat.file('word/document.xml')!.asText()) ===
    extrairSectPr(ger.file('word/document.xml')!.asText())
  if (!sectOk) diffs.push('sectPr')
  return { ok: diffs.length === 0, diffs }
}

export function conferirTextosFixosFolha(
  modeloBuffer: Buffer,
  geradoBuffer: Buffer,
  tipo: EntradaFolhaRostoGenerica['tipo'] = 'seguro-defeso',
): { ok: boolean; faltando: string[] } {
  const modeloTxt = textoPlanoFolhaDocx(modeloBuffer)
  const geradoTxt = textoPlanoFolhaDocx(geradoBuffer)
  const fixos: string[] = [...TEXTOS_FIXOS_FOLHA_ESTRUTURA]
  if (tipo === 'seguro-defeso') {
    fixos.push(TEXTO_TEMPLATE_TITULO_SD)
    fixos.push(configFolhaPorTipo('seguro-defeso').linhaValorIdentificacao({}))
  }
  const faltando: string[] = []
  for (const fixo of fixos) {
    if (modeloTxt.includes(fixo) && !geradoTxt.includes(fixo)) {
      faltando.push(fixo)
    }
  }
  return { ok: faltando.length === 0, faltando }
}

/** Heurística: document.xml não deve inserir quebra de página explícita. */
export function assertUmaPaginaHeuristica(docXml: string): boolean {
  if (/<w:br\s+w:type="page"/.test(docXml)) return false
  if ((docXml.match(/<w:lastRenderedPageBreak\b/g) || []).length > 1) {
    return false
  }
  return true
}
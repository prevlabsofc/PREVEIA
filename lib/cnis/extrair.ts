/**
 * Orquestra: PDF → texto → parse código → Haiku (só se necessário).
 */

import Anthropic from '@anthropic-ai/sdk'
import { complementarComHaiku } from './haiku-apoio'
import {
  parsearTextoCnis,
  trechosDificeisParaHaiku,
} from './parsear'
import type {
  CnisExtracaoResultado,
  CnisIndicadorExtraido,
  CnisRemuneracaoExtraida,
  CnisVinculoExtraido,
} from './tipos'

function dedupVinculos(list: CnisVinculoExtraido[]): CnisVinculoExtraido[] {
  const seen = new Set<string>()
  const out: CnisVinculoExtraido[] = []
  for (const v of list) {
    const key = `${v.empregador}|${v.inicio}|${v.fim || ''}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(v)
  }
  return out
}

function dedupRem(list: CnisRemuneracaoExtraida[]): CnisRemuneracaoExtraida[] {
  const seen = new Set<string>()
  const out: CnisRemuneracaoExtraida[] = []
  for (const r of list) {
    const key = `${r.competencia}|${r.valor ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(r)
  }
  return out.sort((a, b) => a.competencia.localeCompare(b.competencia))
}

function dedupInd(list: CnisIndicadorExtraido[]): CnisIndicadorExtraido[] {
  const seen = new Set<string>()
  const out: CnisIndicadorExtraido[] = []
  for (const i of list) {
    const key = `${i.codigo}|${i.competencia || ''}|${i.empregador || ''}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(i)
  }
  return out
}

export async function extrairTextoPdfBuffer(buf: Buffer): Promise<{
  texto: string
  numPages: number | null
}> {
  const pdfParse = (await import('pdf-parse')).default
  const parsed = await pdfParse(buf)
  return {
    texto: String(parsed.text || ''),
    numPages: typeof parsed.numpages === 'number' ? parsed.numpages : null,
  }
}

export async function extrairCnisDeTexto(opts: {
  texto: string
  forcarHaiku?: boolean
  userId?: string | null
  officeId?: string | null
  anthropic?: Anthropic
}): Promise<CnisExtracaoResultado> {
  const parcial = parsearTextoCnis(opts.texto)
  const precisaHaiku =
    opts.forcarHaiku ||
    !parcial.vinculos.length ||
    (!parcial.remuneracoes.length && /remunera|contribui/i.test(opts.texto))

  if (!precisaHaiku) return parcial

  const trechos = trechosDificeisParaHaiku(opts.texto, parcial)
  if (!trechos.length) return parcial

  const haiku = await complementarComHaiku({
    trechos,
    userId: opts.userId,
    officeId: opts.officeId,
    anthropic: opts.anthropic,
  })

  if (!haiku.usado) {
    parcial.avisos.push('Haiku não conseguiu complementar o trecho difícil.')
    return parcial
  }

  return {
    nit: parcial.nit,
    cpf_segurado: parcial.cpf_segurado,
    nome_segurado: parcial.nome_segurado,
    vinculos: dedupVinculos([...parcial.vinculos, ...haiku.vinculos]),
    remuneracoes: dedupRem([...parcial.remuneracoes, ...haiku.remuneracoes]),
    indicadores: dedupInd([...parcial.indicadores, ...haiku.indicadores]),
    usouHaiku: true,
    avisos: [
      ...parcial.avisos,
      'Trechos difíceis complementados com Haiku — revise a tabela antes de usar.',
    ],
  }
}

export async function extrairCnisDePdfBuffer(opts: {
  buffer: Buffer
  forcarHaiku?: boolean
  userId?: string | null
  officeId?: string | null
  anthropic?: Anthropic
}): Promise<CnisExtracaoResultado & { textoChars: number; numPages: number | null }> {
  const { texto, numPages } = await extrairTextoPdfBuffer(opts.buffer)
  const resultado = await extrairCnisDeTexto({
    texto,
    forcarHaiku: opts.forcarHaiku,
    userId: opts.userId,
    officeId: opts.officeId,
    anthropic: opts.anthropic,
  })
  return {
    ...resultado,
    textoChars: texto.length,
    numPages,
  }
}

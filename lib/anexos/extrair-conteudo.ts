/**
 * Extração de conteúdo de anexos (Node / API routes).
 * PDF → texto; DOCX → texto; planilha → tabela TSV; TXT/CSV → texto; imagem → marcador.
 */

import * as XLSX from 'xlsx'
import { extrairTextoDocx } from '@/lib/modelos-pessoais/docx-texto'
import { kindDeArquivo, type AnexoKind } from '@/lib/anexos/types'

export type ConteudoExtraido = {
  kind: AnexoKind
  texto: string
  /** true se o conteúdo for adequado para detecção de lista de clientes */
  pareceListaClientes: boolean
  nomeArquivo: string
}

function pareceLista(texto: string): boolean {
  const t = texto.toLowerCase()
  const temCpf = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/.test(texto) || /\bcpf\b/.test(t)
  const linhas = texto.split(/\r?\n/).filter((l) => l.trim().length > 3)
  const temNomeCol =
    /\bnome\b/.test(t) ||
    /\bcliente\b/.test(t) ||
    /\btelefone\b/.test(t) ||
    /\bwhatsapp\b/.test(t)
  if (temCpf && (linhas.length >= 2 || temNomeCol)) return true
  // Lista colada: "Maria José, CPF …; João …"
  const segmentos = texto.split(/[;\n]+/).filter((s) => s.trim().length > 8)
  const comCpf = segmentos.filter((s) => /\d{3}\.?\d{3}\.?\d{3}-?\d{2}/.test(s))
  return comCpf.length >= 2
}

export async function extrairConteudoArquivo(
  file: File | { name: string; type?: string; arrayBuffer: () => Promise<ArrayBuffer> },
): Promise<ConteudoExtraido> {
  const name = file.name
  const kind = kindDeArquivo({ name, type: 'type' in file ? file.type : undefined })
  const buf = Buffer.from(await file.arrayBuffer())

  if (kind === 'txt' || kind === 'csv') {
    const texto = buf.toString('utf8')
    return {
      kind,
      texto: texto.slice(0, 120_000),
      pareceListaClientes: pareceLista(texto) || kind === 'csv',
      nomeArquivo: name,
    }
  }

  if (kind === 'xlsx' || kind === 'xls') {
    const wb = XLSX.read(buf, { type: 'buffer' })
    const sheet = wb.Sheets[wb.SheetNames[0]]
    const texto = sheet ? XLSX.utils.sheet_to_csv(sheet) : ''
    return {
      kind,
      texto: texto.slice(0, 120_000),
      pareceListaClientes: true,
      nomeArquivo: name,
    }
  }

  if (kind === 'pdf') {
    const pdfParse = (await import('pdf-parse')).default
    const parsed = await pdfParse(buf)
    const texto = String(parsed?.text || '')
    return {
      kind,
      texto: texto.slice(0, 120_000),
      pareceListaClientes: pareceLista(texto),
      nomeArquivo: name,
    }
  }

  if (kind === 'docx') {
    const texto = extrairTextoDocx(buf)
    return {
      kind,
      texto: texto.slice(0, 120_000),
      pareceListaClientes: pareceLista(texto),
      nomeArquivo: name,
    }
  }

  if (kind === 'doc') {
    const asLatin = buf.toString('utf8')
    const texts = Array.from(asLatin.matchAll(/[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9\s.,\-\/()]{8,}/g)).map(
      (m) => m[0],
    )
    const texto = texts.join('\n').slice(0, 40_000)
    return {
      kind,
      texto,
      pareceListaClientes: pareceLista(texto),
      nomeArquivo: name,
    }
  }

  if (kind === 'image') {
    return {
      kind,
      texto: `[Imagem anexada: ${name}. Análise visual disponível na API de anexos.]`,
      pareceListaClientes: false,
      nomeArquivo: name,
    }
  }

  return {
    kind,
    texto: `[Arquivo ${name}]`,
    pareceListaClientes: false,
    nomeArquivo: name,
  }
}

/** Converte planilha/CSV em matriz de linhas (primeira = cabeçalho se houver). */
export async function planilhaParaLinhas(
  file: File | { name: string; type?: string; arrayBuffer: () => Promise<ArrayBuffer> },
): Promise<string[][]> {
  const kind = kindDeArquivo({ name: file.name, type: 'type' in file ? file.type : undefined })
  const buf = Buffer.from(await file.arrayBuffer())

  if (kind === 'csv' || kind === 'txt') {
    const texto = buf.toString('utf8').replace(/^\uFEFF/, '')
    const wb = XLSX.read(texto, { type: 'string' })
    const sheet = wb.Sheets[wb.SheetNames[0]]
    return (XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as unknown[][]).map(
      (row) => row.map((c) => String(c ?? '').trim()),
    )
  }

  if (kind === 'xlsx' || kind === 'xls') {
    const wb = XLSX.read(buf, { type: 'buffer' })
    const sheet = wb.Sheets[wb.SheetNames[0]]
    return (XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as unknown[][]).map(
      (row) => row.map((c) => String(c ?? '').trim()),
    )
  }

  return []
}

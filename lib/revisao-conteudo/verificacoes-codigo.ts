/**
 * Verificações determinísticas (sem IA) antes de publicar conteúdo.
 */

import type { PontoRevisao, ResultadoRevisaoCodigo } from './tipos'

const CPF_RE = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g
const RG_RE = /\b\d{1,2}\.?\d{3}\.?\d{3}-?[\dXx]\b/g
const CAMPO_RE = /\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g
const TRACO_RE = /_{3,}|\.{3,}|\[[_\s.]{2,}\]/g
const CLAUSULA_RE =
  /(?:CLÁUSULA|CLAUSULA|Art(?:igo|\.)?|ART(?:IGO|\.)?)\s*(\d+)\s*[ªa.]?/gi
const COLADO_RE = /(\d+)\.\s*(CLÁUSULA|CLAUSULA|Art(?:igo)?)\s*\d+/gi
const RS_FALTANDO_RE = /(?<!R\$\s*)(?<![A-Za-z])(\d{1,3}(?:\.\d{3})*,\d{2})(?!\d)/g
const VALOR_EXTENSO_RE =
  /R\$\s*([\d.]+,\d{2})\s*\(([^)]+)\)/gi
const REF_JURIDICA_RE =
  /\b(?:Lei(?:\s+Complementar)?|LC|IN|Portaria|Resolução|Resolucao|Tema|Súmula|Sumula)\s*(?:n[ºo°.]?\s*)?([\d./\-]+(?:\/\d{2,4})?)/gi

function ponto(
  partial: Omit<PontoRevisao, 'id'> & { id?: string },
  idx: number,
): PontoRevisao {
  return {
    id: partial.id || `cod-${partial.categoria}-${idx}`,
    ...partial,
  }
}

/** Extrai números de cláusulas/artigos na ordem em que aparecem. */
export function extrairNumeracao(texto: string): number[] {
  const nums: number[] = []
  let m: RegExpExecArray | null
  const re = new RegExp(CLAUSULA_RE.source, 'gi')
  while ((m = re.exec(texto)) !== null) {
    const n = Number(m[1])
    if (Number.isFinite(n) && n > 0) nums.push(n)
  }
  return nums
}

export function checarNumeracao(texto: string): PontoRevisao[] {
  const pontos: PontoRevisao[] = []
  const nums = extrairNumeracao(texto)
  if (nums.length < 2) return pontos

  const seen = new Set<number>()
  for (let i = 0; i < nums.length; i++) {
    const n = nums[i]
    if (seen.has(n)) {
      pontos.push(
        ponto(
          {
            gravidade: 'erro',
            fonte: 'codigo',
            titulo: 'Numeração repetida',
            motivo: `Número ${n} aparece mais de uma vez.`,
            trecho: `… ${n} …`,
            categoria: 'numeracao',
          },
          pontos.length,
        ),
      )
    }
    seen.add(n)
  }

  const ordenados = [...nums]
  for (let i = 1; i < ordenados.length; i++) {
    const prev = ordenados[i - 1]
    const cur = ordenados[i]
    if (cur > prev + 1) {
      pontos.push(
        ponto(
          {
            gravidade: 'erro',
            fonte: 'codigo',
            titulo: 'Pulo na numeração',
            motivo: `Após ${prev} veio ${cur} (faltam intermediários).`,
            trecho: `${prev} → ${cur}`,
            categoria: 'numeracao',
          },
          pontos.length,
        ),
      )
    }
  }

  // "ª" inconsistente: mistura "1ª" e "1." / "CLÁUSULA 1" sem ordinal
  const comOrdinal = (texto.match(/\d+\s*ª/g) || []).length
  const semOrdinal = (texto.match(/CL[ÁA]USULA\s+\d+(?!\s*ª)/gi) || []).length
  if (comOrdinal > 0 && semOrdinal > 0) {
    pontos.push(
      ponto(
        {
          gravidade: 'atencao',
          fonte: 'codigo',
          titulo: 'Ordinal "ª" inconsistente',
          motivo: 'Há cláusulas com e sem "ª" no mesmo documento.',
          trecho: 'CLÁUSULA …ª',
          categoria: 'numeracao',
        },
        pontos.length,
      ),
    )
  }

  return pontos
}

export function checarParagrafosColados(texto: string): PontoRevisao[] {
  const pontos: PontoRevisao[] = []
  let m: RegExpExecArray | null
  const re = new RegExp(COLADO_RE.source, 'gi')
  while ((m = re.exec(texto)) !== null) {
    pontos.push(
      ponto(
        {
          gravidade: 'erro',
          fonte: 'codigo',
          titulo: 'Parágrafos colados',
          motivo: 'Numeração de parágrafo colada com início de cláusula/artigo.',
          trecho: m[0].slice(0, 80),
          offset: m.index,
          length: m[0].length,
          categoria: 'paragrafo',
        },
        pontos.length,
      ),
    )
  }
  return pontos
}

/** Heurística leve: valores monetários sem R$ e pares número×extenso. */
export function checarValores(texto: string): PontoRevisao[] {
  const pontos: PontoRevisao[] = []
  let m: RegExpExecArray | null

  // R$ faltando: número no formato BR sem R$ imediatamente antes
  const reRs = /(?<!R\$\s*)(?<!R\$)(\d{1,3}(?:\.\d{3})+,\d{2})/g
  while ((m = reRs.exec(texto)) !== null) {
    const before = texto.slice(Math.max(0, m.index - 4), m.index)
    if (/R\$\s*$/.test(before)) continue
    // Evita datas / artigos (ex.: 8.213/91)
    if (/\//.test(texto.slice(m.index, m.index + m[0].length + 3))) continue
    pontos.push(
      ponto(
        {
          gravidade: 'atencao',
          fonte: 'codigo',
          titulo: 'Possível valor sem R$',
          motivo: `Valor "${m[1]}" sem prefixo R$.`,
          trecho: m[0],
          offset: m.index,
          length: m[0].length,
          categoria: 'valor',
        },
        pontos.length,
      ),
    )
  }

  const reExt = new RegExp(VALOR_EXTENSO_RE.source, 'gi')
  while ((m = reExt.exec(texto)) !== null) {
    const num = m[1]
    const extenso = m[2].toLowerCase()
    // Checagem mínima: se o número tem "mil" no valor e extenso não menciona mil/milhão
    const temMil = /\.\d{3}/.test(num) || Number(num.replace(/\./g, '').replace(',', '.')) >= 1000
    const extensoTemMil = /\bmil\b|\bmilh[aã]o/.test(extenso)
    if (temMil && !extensoTemMil) {
      pontos.push(
        ponto(
          {
            gravidade: 'atencao',
            fonte: 'codigo',
            titulo: 'Número × extenso divergente',
            motivo: `Valor R$ ${num} e extenso "(${m[2]})" parecem inconsistentes.`,
            trecho: m[0].slice(0, 120),
            offset: m.index,
            length: Math.min(m[0].length, 120),
            categoria: 'valor',
          },
          pontos.length,
        ),
      )
    }
  }

  return pontos
}

export function checarCampos(
  texto: string,
  camposConhecidos?: Set<string> | string[],
): PontoRevisao[] {
  const pontos: PontoRevisao[] = []
  const conhecidos = camposConhecidos
    ? new Set(
        Array.isArray(camposConhecidos)
          ? camposConhecidos.map((c) => c.toLowerCase())
          : [...camposConhecidos].map((c) => c.toLowerCase()),
      )
    : null

  let m: RegExpExecArray | null
  const re = new RegExp(CAMPO_RE.source, 'g')
  const encontrados = new Set<string>()
  while ((m = re.exec(texto)) !== null) {
    const nome = m[1]
    encontrados.add(nome.toLowerCase())
    if (conhecidos && !conhecidos.has(nome.toLowerCase())) {
      pontos.push(
        ponto(
          {
            gravidade: 'erro',
            fonte: 'codigo',
            titulo: 'Campo desconhecido',
            motivo: `Placeholder {{${nome}}} não está no catálogo do modelo.`,
            trecho: m[0],
            offset: m.index,
            length: m[0].length,
            categoria: 'campo',
          },
          pontos.length,
        ),
      )
    }
  }

  if (conhecidos) {
    for (const c of conhecidos) {
      if (!encontrados.has(c)) {
        pontos.push(
          ponto(
            {
              gravidade: 'atencao',
              fonte: 'codigo',
              titulo: 'Campo faltando no texto',
              motivo: `Campo esperado "{{${c}}}" não aparece no documento.`,
              trecho: `{{${c}}}`,
              categoria: 'campo',
            },
            pontos.length,
          ),
        )
      }
    }
  }

  const reTraco = new RegExp(TRACO_RE.source, 'g')
  while ((m = reTraco.exec(texto)) !== null) {
    // Ignora se já é parte de {{...}}
    const around = texto.slice(Math.max(0, m.index - 2), m.index + m[0].length + 2)
    if (/\{\{|\}\}/.test(around)) continue
    pontos.push(
      ponto(
        {
          gravidade: 'atencao',
          fonte: 'codigo',
          titulo: 'Tracinhos sem campo',
          motivo: 'Trecho com lacunas (___ / …) sem placeholder {{campo}}.',
          trecho: m[0],
          offset: m.index,
          length: m[0].length,
          categoria: 'campo',
        },
        pontos.length,
      ),
    )
  }

  return pontos
}

export function checarLgpd(texto: string): PontoRevisao[] {
  const pontos: PontoRevisao[] = []
  let m: RegExpExecArray | null

  const reCpf = new RegExp(CPF_RE.source, 'g')
  while ((m = reCpf.exec(texto)) !== null) {
    // Ignora padrões claramente fictícios 000.000.000-00
    if (/^0{3}\.?0{3}\.?0{3}-?0{2}$/.test(m[0])) continue
    if (/^1{3}\.?1{3}\.?1{3}-?1{2}$/.test(m[0])) continue
    pontos.push(
      ponto(
        {
          gravidade: 'erro',
          fonte: 'codigo',
          titulo: 'Possível CPF real',
          motivo: 'Documento parece conter CPF — publicação bloqueada (LGPD).',
          trecho: m[0],
          offset: m.index,
          length: m[0].length,
          categoria: 'lgpd',
          bloqueia: true,
        },
        pontos.length,
      ),
    )
  }

  const reRg = new RegExp(RG_RE.source, 'g')
  while ((m = reRg.exec(texto)) !== null) {
    // Filtra números curtos demais / datas
    if (m[0].replace(/\D/g, '').length < 7) continue
    pontos.push(
      ponto(
        {
          gravidade: 'erro',
          fonte: 'codigo',
          titulo: 'Possível RG real',
          motivo: 'Documento parece conter RG — publicação bloqueada (LGPD).',
          trecho: m[0],
          offset: m.index,
          length: m[0].length,
          categoria: 'lgpd',
          bloqueia: true,
        },
        pontos.length,
      ),
    )
  }

  // Nome próprio heurístico: "Fulano de Tal, brasileiro,"
  const nomeRe =
    /\b([A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]+(?:\s+(?:de|da|do|das|dos|e)\s+)?(?:[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]+)+),\s*(?:brasileir[oa]|advogad[oa])/g
  while ((m = nomeRe.exec(texto)) !== null) {
    const nome = m[1]
    if (/^(CLÁUSULA|Artigo|CONTRATO|PROCURAÇÃO)/i.test(nome)) continue
    pontos.push(
      ponto(
        {
          gravidade: 'erro',
          fonte: 'codigo',
          titulo: 'Possível nome próprio real',
          motivo: `Trecho com nome "${nome}" parece dado pessoal — bloquear (LGPD).`,
          trecho: m[0].slice(0, 100),
          offset: m.index,
          length: Math.min(m[0].length, 100),
          categoria: 'lgpd',
          bloqueia: true,
        },
        pontos.length,
      ),
    )
  }

  return pontos
}

export function checarRefsJuridicas(
  texto: string,
  verificados?: Set<string>,
): PontoRevisao[] {
  const pontos: PontoRevisao[] = []
  let m: RegExpExecArray | null
  const re = new RegExp(REF_JURIDICA_RE.source, 'gi')
  const vistos = new Set<string>()
  while ((m = re.exec(texto)) !== null) {
    const raw = m[0].replace(/\s+/g, ' ').trim()
    const key = raw.toLowerCase()
    if (vistos.has(key)) continue
    vistos.add(key)
    const ok = verificados
      ? [...verificados].some((v) => key.includes(v.toLowerCase()) || v.toLowerCase().includes(m![1]))
      : false
    if (!ok) {
      pontos.push(
        ponto(
          {
            gravidade: 'atencao',
            fonte: 'codigo',
            titulo: 'Referência não verificada',
            motivo: `"${raw}" não está na base jurídica verificada.`,
            trecho: raw,
            offset: m.index,
            length: raw.length,
            categoria: 'base_juridica',
          },
          pontos.length,
        ),
      )
    }
  }
  return pontos
}

export function rodarVerificacoesCodigo(opts: {
  texto: string
  camposConhecidos?: Set<string> | string[]
  baseJuridicaVerificada?: Set<string> | string[]
}): ResultadoRevisaoCodigo {
  const texto = opts.texto || ''
  const base = opts.baseJuridicaVerificada
    ? new Set(
        Array.isArray(opts.baseJuridicaVerificada)
          ? opts.baseJuridicaVerificada
          : [...opts.baseJuridicaVerificada],
      )
    : undefined

  const pontos: PontoRevisao[] = [
    ...checarNumeracao(texto),
    ...checarParagrafosColados(texto),
    ...checarValores(texto),
    ...checarCampos(texto, opts.camposConhecidos),
    ...checarLgpd(texto),
    ...checarRefsJuridicas(texto, base),
  ]

  // Reindex ids
  const indexed = pontos.map((p, i) => ({ ...p, id: p.id || `cod-${i}` }))
  return {
    pontos: indexed,
    bloqueioLgpd: indexed.some((p) => p.bloqueia),
  }
}

// Evita unused lint em regex auxiliares exportados indiretamente
void RS_FALTANDO_RE

/**
 * Extrai campos de petição a partir de texto livre do advogado
 * (ex.: "cliente Maria, CPF 123..., nasceu em 10/05/1990").
 */

import {
  CAMPO_ATIVIDADE_SEGURADO_ESPECIAL,
  deduzirAtividadeDeTexto,
  labelAtividadeSegurado,
} from '@/lib/agentes/atividade-segurado-especial'

function mascaraCpfDigits(d: string): string {
  const n = d.replace(/\D/g, '').slice(0, 11)
  if (n.length !== 11) return n
  return n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
}

function dataBrParaIso(d: string, m: string, y: string): string {
  const day = d.padStart(2, '0')
  const month = m.padStart(2, '0')
  return `${y}-${month}-${day}`
}

/**
 * Heurística local (sem IA). Retorna apenas chaves detectadas.
 */
export function extrairDadosPeticaoDeTexto(texto: string): Record<string, string> {
  const raw = String(texto || '').trim()
  if (!raw) return {}
  const out: Record<string, string> = {}

  const cpf =
    raw.match(/\bCPF\s*[:\-]?\s*([\d.\-]{11,14})\b/i) ||
    raw.match(/\b(\d{3}\.?\d{3}\.?\d{3}-?\d{2})\b/)
  if (cpf?.[1]) {
    const digits = cpf[1].replace(/\D/g, '')
    if (digits.length === 11) out.cpf = mascaraCpfDigits(digits)
  }

  const nasc =
    raw.match(
      /nasc(?:eu|imento)?\s*(?:em|no dia|:)?\s*(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/i,
    ) ||
    raw.match(
      /data\s+de\s+nascimento\s*[:\-]?\s*(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/i,
    )
  if (nasc) {
    out.data_nascimento = dataBrParaIso(nasc[1], nasc[2], nasc[3])
  }

  const nascCrianca = raw.match(
    /(?:filho|filha|crian[cç]a)\s+[^\d,]{0,40}?nasc(?:eu|imento)?\s*(?:em|:)?\s*(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/i,
  )
  if (nascCrianca) {
    out.data_nascimento_crianca = dataBrParaIso(
      nascCrianca[1],
      nascCrianca[2],
      nascCrianca[3],
    )
  }

  // Ex.: "filho nasceu em março/2026" ou "mar/2026"
  if (!out.data_nascimento_crianca) {
    const meses: Record<string, string> = {
      janeiro: '01',
      fevereiro: '02',
      marco: '03',
      março: '03',
      abril: '04',
      maio: '05',
      junho: '06',
      julho: '07',
      agosto: '08',
      setembro: '09',
      outubro: '10',
      novembro: '11',
      dezembro: '12',
      jan: '01',
      fev: '02',
      mar: '03',
      abr: '04',
      mai: '05',
      jun: '06',
      jul: '07',
      ago: '08',
      set: '09',
      out: '10',
      nov: '11',
      dez: '12',
    }
    const mMes = raw.match(
      /(?:filho|filha|crian[cç]a)[^\d.]{0,40}?nasc(?:eu|imento)?\s*(?:em|:)?\s*([A-Za-zçÇãÃéÉ]+)[\/\-\s]+(\d{4})/i,
    )
    if (mMes) {
      const key = mMes[1]
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
      const mm = meses[key] || meses[mMes[1].toLowerCase()]
      if (mm) out.data_nascimento_crianca = `${mMes[2]}-${mm}-01`
    }
  }

  // Ex.: "nasceu em 1995" (só ano da mãe)
  if (!out.data_nascimento) {
    const soAno = raw.match(/nasc(?:eu|imento)?\s*(?:em|:)?\s*(\d{4})\b/i)
    if (soAno && Number(soAno[1]) > 1920 && Number(soAno[1]) < 2015) {
      out.data_nascimento = `${soAno[1]}-01-01`
    }
  }

  const nomeCrianca = raw.match(
    /(?:filho|filha|crian[cç]a)\s*(?:chamad[oa]|nome|:)?\s*([A-ZÁÉÍÓÚÂÊÔÃÕÀÜ][\p{L}'\-]+(?:\s+[A-ZÁÉÍÓÚÂÊÔÃÕÀÜ][\p{L}'\-]+){0,4})/u,
  )
  if (nomeCrianca?.[1] && !/nasc|cpf|data/i.test(nomeCrianca[1])) {
    out.nome_crianca = nomeCrianca[1].trim()
  }

  const nome =
    raw.match(
      /(?:cliente|autora|autor|segurad[oa]|nome)\s*[:\-]?\s*([A-ZÁÉÍÓÚÂÊÔÃÕÀÜ][\p{L}'\-]+(?:\s+(?:da|de|do|das|dos|e)\s+)?(?:[A-ZÁÉÍÓÚÂÊÔÃÕÀÜ][\p{L}'\-]+){1,5})/u,
    ) ||
    raw.match(
      /^([A-ZÁÉÍÓÚÂÊÔÃÕÀÜ][\p{L}'\-]+(?:\s+(?:da|de|do|das|dos|e)\s+)?(?:[A-ZÁÉÍÓÚÂÊÔÃÕÀÜ][\p{L}'\-]+){1,4})\s*,/u,
    )
  if (nome?.[1] && !/cpf|nasc/i.test(nome[1])) {
    out.nome = nome[1].replace(/\s+/g, ' ').trim()
  }

  const nb = raw.match(/\bNB\s*[:\-]?\s*([\d.\-]{10,14})\b/i)
  if (nb?.[1]) out.nb = nb[1]

  const motivo = raw.match(
    /(?:motivo|indefer(?:imento)?|negativa)\s*[:\-—–]\s*(.+?)(?:\.|$)/i,
  )
  if (motivo?.[1]) out.motivo_inss = motivo[1].trim().slice(0, 300)

  const municipio = raw.match(
    /(?:munic[ií]pio|cidade)\s*[:\-]?\s*([A-ZÁÉÍÓÚÂÊÔÃÕÀÜ][\p{L}\s'\-]+?)(?:\/|,|\s+UF|\s+[A-Z]{2}\b|$)/iu,
  )
  if (municipio?.[1]) out.autor_municipio = municipio[1].trim()

  // Ex.: "mora no povoado X em Lago da Pedra" / "em Lago da Pedra/MA"
  if (!out.autor_municipio) {
    const moraEm = raw.match(
      /(?:mora|reside|moradora?)\s+(?:no\s+povoado\s+[\p{L}\s'\-]+?\s+)?em\s+([A-ZÁÉÍÓÚÂÊÔÃÕÀÜ][\p{L}\s'\-]+?)(?:\/([A-Z]{2}))?(?:,|\.|$)/iu,
    )
    if (moraEm?.[1]) {
      out.autor_municipio = moraEm[1].trim()
      if (moraEm[2]) out.autor_uf = moraEm[2].toUpperCase()
    }
  }

  const povoado = raw.match(
    /(?:povoado|s[ií]tio|fazenda|comunidade)\s+(?:de\s+|do\s+|da\s+)?([A-ZÁÉÍÓÚÂÊÔÃÕÀÜ][\p{L}\s'\-]+?)(?:\s+em|\s*,|\s*\/|$)/iu,
  )
  if (povoado?.[1]) {
    out.autor_bairro = povoado[1].trim()
    out.autor_logradouro = out.autor_logradouro || `Povoado ${povoado[1].trim()}`
  }

  const uf = raw.match(/\b(?:UF|estado)\s*[:\-]?\s*([A-Z]{2})\b/i) || raw.match(/\/([A-Z]{2})\b/)
  if (uf?.[1]) out.autor_uf = uf[1].toUpperCase()

  const cep = raw.match(/\bCEP\s*[:\-]?\s*(\d{5}-?\d{3})\b/i)
  if (cep?.[1]) {
    const n = cep[1].replace(/\D/g, '')
    out.autor_cep = n.length === 8 ? `${n.slice(0, 5)}-${n.slice(5)}` : cep[1]
  }

  const periodo = raw.match(
    /per[ií]odo\s*(?:de\s+)?(?:atividade|rural|segurado)?\s*[:\-]?\s*(.+?)(?:\.|$)/i,
  )
  if (periodo?.[1]) out.periodo_segurado = periodo[1].trim().slice(0, 120)

  // Afastamento na gestação (sinônimos: afastamento, afastou)
  const afastamento = raw.match(
    /(?:afastou(?:-se)?|afastamento)\s+(?:do\s+trabalho\s+)?(?:durante\s+a\s+gesta[cç][aã]o\s+)?(?:quando\s+e\s+por\s+qu[eê]\s*)?[:\-]?\s*(.+?)(?:\.|$)/i,
  )
  if (afastamento?.[1]) {
    out.afastamento_gestacao = afastamento[1].trim().slice(0, 200)
  }

  // Trabalho fora da atividade rural (sinônimos: trabalho fora, outra atividade)
  const trabalhoFora = raw.match(
    /(?:trabalhou\s+fora(?:\s+da\s+atividade\s+rural)?|trabalho\s+fora|outra\s+atividade)\s*(?:qual\s+per[ií]odo\s+e\s+em\s+qu[eê]\s*)?[:\-]?\s*(.+?)(?:\.|$)/i,
  )
  if (trabalhoFora?.[1]) {
    out.trabalho_fora_atividade_rural = trabalhoFora[1].trim().slice(0, 200)
  }

  // Atividade SE: pescadora/agricultora/roça/pesca… (só se der para deduzir)
  const atividadeDeduzida = deduzirAtividadeDeTexto(raw)
  if (atividadeDeduzida) {
    out[CAMPO_ATIVIDADE_SEGURADO_ESPECIAL] = atividadeDeduzida
    const sexo = out.sexo_parte_autora || ''
    const label = labelAtividadeSegurado(atividadeDeduzida, sexo)
    if (label) {
      out.profession = label
      out.profissao = label
      out.atividade = label
    }
  }

  return out
}

/** Mescla prefill em formData sem sobrescrever campos já preenchidos (salvo force). */
export function mesclarPrefill(
  formData: Record<string, string>,
  prefill: Record<string, string>,
  force = false,
): Record<string, string> {
  const next = { ...formData }
  for (const [k, v] of Object.entries(prefill)) {
    if (!v?.trim()) continue
    if (force || !String(next[k] || '').trim()) next[k] = v.trim()
  }
  return next
}

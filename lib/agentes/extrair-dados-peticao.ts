/**
 * Extrai campos de petição a partir de texto livre do advogado
 * (ex.: "cliente Maria, CPF 123..., nasceu em 10/05/1990").
 */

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

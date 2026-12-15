/**
 * Varredura de PII em textos de modelos de preenchimento (não loga conteúdo).
 */

export type MarcadorLgpd =
  | '[NOME DO CLIENTE]'
  | '[CPF]'
  | '[RG]'
  | '[NB]'
  | '[DATA]'
  | '[MUNICÍPIO/UF]'
  | '[NOME DA CRIANÇA]'
  | '[PROTOCOLO]'
  | '[TELEFONE]'
  | '[E-MAIL]'
  | '[ENDEREÇO]'
  | '[COMPLETAR]'

export type AchadoLgpd = {
  campo: string
  trecho: string
  inicio: number
  fim: number
  marcador: MarcadorLgpd
}

export type ContextoLgpdScan = {
  nome?: string
  cpf?: string
  rg?: string
  nb?: string
  email?: string
  telefone?: string
  endereco?: string
  municipio?: string
  uf?: string
  nomeCrianca?: string
  protocolo?: string
  /** Sobrenomes / fragmentos do nome para busca. */
  fragmentosNome?: string[]
}

const RE_CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g
const RE_RG = /\b\d{1,2}\.?\d{3}\.?\d{3}-?[\dXx]\b/g
const RE_NB = /\b\d{8,12}[-]?\d?\b/g
const RE_DATA =
  /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/g
const RE_EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/gi
const RE_TEL = /\(?\d{2}\)?\s?\d{4,5}-?\d{4}\b/g
const RE_PROTOCOLO = /\b\d{10,25}\b/g

function escRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function pushAchado(
  out: AchadoLgpd[],
  campo: string,
  texto: string,
  match: RegExpExecArray,
  marcador: MarcadorLgpd,
) {
  const trecho = match[0]
  const inicio = match.index
  if (inicio < 0) return
  const dup = out.some(
    a => a.campo === campo && a.inicio === inicio && a.marcador === marcador,
  )
  if (dup) return
  out.push({ campo, trecho, inicio, fim: inicio + trecho.length, marcador })
}

export function varrerTextoLgpd(
  campo: string,
  texto: string,
  ctx: ContextoLgpdScan,
): AchadoLgpd[] {
  const out: AchadoLgpd[] = []
  if (!texto.trim()) return out

  const nome = (ctx.nome || '').trim()
  if (nome.length >= 4) {
    const re = new RegExp(escRegex(nome), 'gi')
    let m: RegExpExecArray | null
    while ((m = re.exec(texto)) !== null) {
      pushAchado(out, campo, texto, m, '[NOME DO CLIENTE]')
    }
  }
  for (const frag of ctx.fragmentosNome || []) {
    if (frag.length < 4) continue
    const re = new RegExp(`\\b${escRegex(frag)}\\b`, 'gi')
    let m: RegExpExecArray | null
    while ((m = re.exec(texto)) !== null) {
      pushAchado(out, campo, texto, m, '[NOME DO CLIENTE]')
    }
  }

  const nc = (ctx.nomeCrianca || '').trim()
  if (nc.length >= 3) {
    const re = new RegExp(escRegex(nc), 'gi')
    let m: RegExpExecArray | null
    while ((m = re.exec(texto)) !== null) {
      pushAchado(out, campo, texto, m, '[NOME DA CRIANÇA]')
    }
  }

  let m: RegExpExecArray | null
  const cpf = (ctx.cpf || '').replace(/\D/g, '')
  if (cpf.length === 11) {
    const re = new RegExp(escRegex(ctx.cpf || cpf), 'g')
    while ((m = re.exec(texto)) !== null) {
      pushAchado(out, campo, texto, m, '[CPF]')
    }
  }
  while ((m = RE_CPF.exec(texto)) !== null) {
    pushAchado(out, campo, texto, m, '[CPF]')
  }

  if ((ctx.rg || '').trim()) {
    const re = new RegExp(escRegex(ctx.rg!.trim()), 'g')
    while ((m = re.exec(texto)) !== null) {
      pushAchado(out, campo, texto, m, '[RG]')
    }
  }
  while ((m = RE_RG.exec(texto)) !== null) {
    pushAchado(out, campo, texto, m, '[RG]')
  }

  if ((ctx.nb || '').trim()) {
    const re = new RegExp(escRegex(ctx.nb!.trim()), 'g')
    while ((m = re.exec(texto)) !== null) {
      pushAchado(out, campo, texto, m, '[NB]')
    }
  }

  while ((m = RE_DATA.exec(texto)) !== null) {
    pushAchado(out, campo, texto, m, '[DATA]')
  }

  const munUf =
    ctx.municipio && ctx.uf
      ? `${ctx.municipio}/${ctx.uf}`
      : ctx.municipio || ''
  if (munUf.length >= 4) {
    const re = new RegExp(escRegex(munUf), 'gi')
    while ((m = re.exec(texto)) !== null) {
      pushAchado(out, campo, texto, m, '[MUNICÍPIO/UF]')
    }
  }

  if ((ctx.endereco || '').trim().length >= 8) {
    const re = new RegExp(escRegex(ctx.endereco!.trim()), 'gi')
    while ((m = re.exec(texto)) !== null) {
      pushAchado(out, campo, texto, m, '[ENDEREÇO]')
    }
  }

  while ((m = RE_EMAIL.exec(texto)) !== null) {
    pushAchado(out, campo, texto, m, '[E-MAIL]')
  }

  if ((ctx.telefone || '').trim()) {
    const re = new RegExp(escRegex(ctx.telefone!.trim()), 'g')
    while ((m = re.exec(texto)) !== null) {
      pushAchado(out, campo, texto, m, '[TELEFONE]')
    }
  }
  while ((m = RE_TEL.exec(texto)) !== null) {
    pushAchado(out, campo, texto, m, '[TELEFONE]')
  }

  const prot = (ctx.protocolo || '').trim()
  if (prot.length >= 8) {
    const re = new RegExp(escRegex(prot), 'g')
    while ((m = re.exec(texto)) !== null) {
      pushAchado(out, campo, texto, m, '[PROTOCOLO]')
    }
  }
  while ((m = RE_PROTOCOLO.exec(texto)) !== null) {
    pushAchado(out, campo, texto, m, '[PROTOCOLO]')
  }

  return out.sort((a, b) => a.inicio - b.inicio)
}

/** Substitui achados por marcadores (do fim ao início). */
export function aplicarMarcadoresLgpd(
  texto: string,
  achados: AchadoLgpd[],
): string {
  if (!achados.length) return texto
  const sorted = [...achados].sort((a, b) => b.inicio - a.inicio)
  let out = texto
  for (const a of sorted) {
    out = out.slice(0, a.inicio) + a.marcador + out.slice(a.fim)
  }
  return out
}

export function contextoLgpdDoForm(
  form: Record<string, string>,
): ContextoLgpdScan {
  const nome = form.nome || form.nome_completo || ''
  const partes = nome
    .split(/\s+/)
    .map(p => p.trim())
    .filter(p => p.length >= 4)
  return {
    nome,
    cpf: form.cpf || '',
    rg: form.rg || '',
    nb: form.nb || '',
    email: form.email || form.autor_email || '',
    telefone: form.telefone || form.autor_telefone || '',
    endereco:
      form.endereco_completo ||
      form.autor_logradouro ||
      form.endereco ||
      '',
    municipio: form.autor_municipio || form.municipio || '',
    uf: form.autor_uf || form.uf || '',
    nomeCrianca: form.nome_crianca || '',
    protocolo:
      form.protocolo ||
      form.protocolo_recurso ||
      form.numero_recurso ||
      '',
    fragmentosNome: partes,
  }
}

const MAPA_MARCADOR_CAMPO: Record<string, (f: Record<string, string>) => string> =
  {
    '[NOME DO CLIENTE]': f => f.nome || f.nome_completo || '',
    '[CPF]': f => f.cpf || '',
    '[RG]': f => f.rg || '',
    '[NB]': f => f.nb || '',
    '[NOME DA CRIANÇA]': f => f.nome_crianca || '',
    '[PROTOCOLO]': f =>
      f.protocolo || f.protocolo_recurso || f.numero_recurso || '',
    '[MUNICÍPIO/UF]': f => {
      const m = f.autor_municipio || f.municipio || ''
      const u = (f.autor_uf || f.uf || '').toUpperCase()
      return m && u ? `${m}/${u}` : m || u
    },
    '[ENDEREÇO]': f =>
      f.endereco_completo || f.autor_logradouro || f.endereco || '',
    '[TELEFONE]': f => f.telefone || f.autor_telefone || '',
    '[E-MAIL]': f => f.email || f.autor_email || '',
  }

/** Preenche marcadores com dados do cliente; vazio → [COMPLETAR]. */
export function preencherMarcadoresNoTexto(
  texto: string,
  form: Record<string, string>,
): { texto: string; pendencias: string[] } {
  const pendencias: string[] = []
  let out = texto
  const re = /\[[^\]]+\]/g
  out = out.replace(re, token => {
    if (token === '[COMPLETAR]') {
      pendencias.push(token)
      return token
    }
    const fn = MAPA_MARCADOR_CAMPO[token]
    if (token === '[DATA]') {
      pendencias.push('[DATA]')
      return '[COMPLETAR]'
    }
    if (fn) {
      const v = fn(form).trim()
      if (!v) {
        pendencias.push(token)
        return '[COMPLETAR]'
      }
      return v
    }
    return token
  })
  return { texto: out, pendencias }
}
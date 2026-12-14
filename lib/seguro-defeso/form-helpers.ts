/**
 * Helpers de UX do formulário Seguro-Defeso (concordância / rascunho).
 * Não altera o texto da matriz V3 — só prepara valores no formato que
 * `montarConteudoSeguroDefeso` já espera (ex.: solteiro/solteira).
 */

export type EstadoCivilSdKey =
  | 'solteiro'
  | 'casado'
  | 'uniao_estavel'
  | 'divorciado'
  | 'separado'
  | 'viuvo'

export const ESTADO_CIVIL_SD_OPTS: {
  key: EstadoCivilSdKey
  label: string
  m: string
  f: string
}[] = [
  { key: 'solteiro', label: 'Solteiro(a)', m: 'solteiro', f: 'solteira' },
  { key: 'casado', label: 'Casado(a)', m: 'casado', f: 'casada' },
  { key: 'uniao_estavel', label: 'União estável', m: 'união estável', f: 'união estável' },
  { key: 'divorciado', label: 'Divorciado(a)', m: 'divorciado', f: 'divorciada' },
  { key: 'separado', label: 'Separado(a)', m: 'separado', f: 'separada' },
  { key: 'viuvo', label: 'Viúvo(a)', m: 'viúvo', f: 'viúva' },
]

export const PROFISSAO_SD_SUGESTOES: {
  label: string
  m: string
  f: string
}[] = [
  { label: 'Pescador(a) artesanal', m: 'pescador artesanal', f: 'pescadora artesanal' },
  {
    label: 'Pescador(a) profissional artesanal',
    m: 'pescador profissional artesanal',
    f: 'pescadora profissional artesanal',
  },
  {
    label: 'Pescador(a) ribeirinho(a)',
    m: 'pescador ribeirinho',
    f: 'pescadora ribeirinha',
  },
  { label: 'Agricultor(a)', m: 'agricultor', f: 'agricultora' },
]

export const LIMITES_CAMPO_SD = {
  nacionalidade: 40,
  profissao: 80,
  municipio_comunidade: 80,
  municipio_uf_eleitoral: 80,
  subsecao_judiciaria: 80,
  colonia: 80,
  numero_rgp: 30,
} as const

function norm(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
}

export function nascidoAFromSexoCadastro(sexoRaw?: string | null): '' | 'nascido' | 'nascida' {
  const s = String(sexoRaw || '')
    .trim()
    .toLowerCase()
  if (s === 'masculino' || s === 'm') return 'nascido'
  if (s === 'feminino' || s === 'f') return 'nascida'
  return ''
}

export function femNascidoA(nascidoA: string): boolean {
  return String(nascidoA || '')
    .trim()
    .toLowerCase() === 'nascida'
}

export function estadoCivilKeyFromValor(valor: string): EstadoCivilSdKey | '' {
  const v = norm(valor)
  if (!v) return ''
  if (v.includes('solteir')) return 'solteiro'
  if (v.includes('casad')) return 'casado'
  if (v.includes('uniao') || v.includes('união')) return 'uniao_estavel'
  if (v.includes('divorci')) return 'divorciado'
  if (v.includes('separad')) return 'separado'
  if (v.includes('viuv')) return 'viuvo'
  return ''
}

/** Valor gravado no form / peça (solteiro, casada, união estável…). */
export function flexionarEstadoCivilSd(
  keyOrValor: string,
  nascidoA: string,
): string {
  const key = estadoCivilKeyFromValor(keyOrValor)
  const opt = ESTADO_CIVIL_SD_OPTS.find((o) => o.key === key)
  if (!opt) return String(keyOrValor || '').trim()
  return femNascidoA(nascidoA) ? opt.f : opt.m
}

export function flexionarNacionalidadeSd(
  valor: string,
  nascidoA: string,
): string {
  const raw = String(valor || '').trim()
  const v = norm(raw)
  const generico =
    !v ||
    v === 'brasileiro(a)' ||
    v === 'brasileiro' ||
    v === 'brasileira' ||
    v === 'brasileiroa'
  if (generico) {
    if (nascidoA === 'nascida') return 'brasileira'
    if (nascidoA === 'nascido') return 'brasileiro'
    return 'brasileiro(a)'
  }
  return raw.slice(0, LIMITES_CAMPO_SD.nacionalidade)
}

export function flexionarProfissaoSd(valor: string, nascidoA: string): string {
  const raw = String(valor || '').trim()
  if (!raw) return ''
  const v = norm(raw)
  const fem = femNascidoA(nascidoA)
  for (const s of PROFISSAO_SD_SUGESTOES) {
    if (norm(s.m) === v || norm(s.f) === v || norm(s.label) === v) {
      return (fem ? s.f : s.m).slice(0, LIMITES_CAMPO_SD.profissao)
    }
  }
  return raw.slice(0, LIMITES_CAMPO_SD.profissao)
}

/** ISO YYYY-MM-DD → DD/MM/AAAA. */
export function isoParaDataBr(iso: string | null | undefined): string {
  const s = String(iso || '').trim()
  if (!s) return ''
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return s
  return s
}

export function formSdTemPreenchimento(form: Record<string, string>): boolean {
  const ignoreDefaults = new Set(['perfil_compreensao', '_preenchido_cadastro', '_draft_id'])
  return Object.entries(form).some(([k, v]) => {
    if (ignoreDefaults.has(k)) return false
    const t = String(v || '').trim()
    if (!t) return false
    if (k === 'nacionalidade' && (t === 'brasileiro(a)' || t === 'brasileiro' || t === 'brasileira')) {
      return false
    }
    if (k === 'perfil_compreensao' && t === 'nao') return false
    return true
  })
}

export function novoDraftIdSd(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `sd-${Date.now().toString(36)}`
}

export function chaveRascunhoSd(agentKey: string, draftId: string): string {
  return `marple:sd-rascunho:${agentKey}:${draftId}`
}

/** Grava rascunho sem CPF em texto aberto. */
export function gravarRascunhoSd(opts: {
  agentKey: string
  draftId: string
  formData: Record<string, string>
  selectedClientId: string
}): void {
  const formSafe: Record<string, string> = { ...opts.formData }
  if (formSafe.cpf) formSafe.cpf = ''
  const payload = {
    draftId: opts.draftId,
    selectedClientId: opts.selectedClientId || '',
    formData: formSafe,
    savedAt: new Date().toISOString(),
  }
  localStorage.setItem(
    chaveRascunhoSd(opts.agentKey, opts.draftId),
    JSON.stringify(payload),
  )
  localStorage.setItem(
    `marple:sd-rascunho-ativo:${opts.agentKey}`,
    opts.draftId,
  )
}

export function lerRascunhoSdAtivo(agentKey: string): {
  draftId: string
  formData: Record<string, string>
  selectedClientId: string
} | null {
  try {
    const draftId = localStorage.getItem(`marple:sd-rascunho-ativo:${agentKey}`)
    if (!draftId) return null
    const raw = localStorage.getItem(chaveRascunhoSd(agentKey, draftId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as {
      draftId?: string
      formData?: Record<string, string>
      selectedClientId?: string
    }
    if (!parsed.formData) return null
    return {
      draftId: parsed.draftId || draftId,
      formData: parsed.formData,
      selectedClientId: parsed.selectedClientId || '',
    }
  } catch {
    return null
  }
}

export function limparRascunhoSd(agentKey: string, draftId?: string): void {
  try {
    const id =
      draftId || localStorage.getItem(`marple:sd-rascunho-ativo:${agentKey}`) || ''
    if (id) localStorage.removeItem(chaveRascunhoSd(agentKey, id))
    localStorage.removeItem(`marple:sd-rascunho-ativo:${agentKey}`)
  } catch {
    /* ignore */
  }
}

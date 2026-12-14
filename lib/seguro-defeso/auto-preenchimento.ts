/**
 * Helpers de preenchimento automático do formulário Seguro-Defeso.
 * Só UX — não altera Matriz V3 nem o texto final da petição.
 */

import { formatarEnderecoAutorPeticao, mascaraCEP } from '@/lib/formatar-endereco'
import {
  formatarSubsecaoUf,
  MAPEAMENTO_SUBSECOES,
  normalizarChaveMunicipio,
} from '@/lib/jurisdicao/subsecoes'
import { parseDataLocal } from '@/lib/validar-form-peticao'
import type { EnderecoViaCep } from '@/lib/viacep'
import { PERCENTUAL_HONORARIOS_PADRAO_V3 } from '@/lib/seguro-defeso/constantes'

/** Data → campo de ano derivado (preenche só se o ano não foi editado à mão). */
export const MAPA_DATA_PARA_ANO_SD: ReadonlyArray<{
  dataKey: string
  anoKey: string
  manualFlag: string
}> = [
  {
    dataKey: 'data_cei',
    anoKey: 'anos_cei',
    manualFlag: '_anos_cei_manual',
  },
  {
    dataKey: 'data_rgp',
    anoKey: 'anos_rgp',
    manualFlag: '_anos_rgp_manual',
  },
  {
    dataKey: 'data_domicilio_eleitoral',
    anoKey: 'anos_domicilio_eleitoral',
    manualFlag: '_anos_domicilio_eleitoral_manual',
  },
  {
    dataKey: 'data_certificado_mpa',
    anoKey: 'anos_colonia',
    manualFlag: '_anos_colonia_manual',
  },
]

/** Data preenchida → marca elemento probatório correspondente como "sim" (existe). */
export const MAPA_DATA_PARA_PROVA_SD: ReadonlyArray<{
  dataKey: string
  provaKey: string
}> = [
  { dataKey: 'data_rgp', provaKey: 'prova_rgp' },
  { dataKey: 'data_cei', provaKey: 'prova_cei' },
  { dataKey: 'data_reap', provaKey: 'prova_reap_daes' },
  { dataKey: 'data_daes', provaKey: 'prova_reap_daes' },
  { dataKey: 'data_cadunico', provaKey: 'prova_cadunico' },
  { dataKey: 'data_domicilio_eleitoral', provaKey: 'prova_eleitoral_territorial' },
]

export const PROVAS_FOLHA_KEYS_SD = [
  'prova_rgp',
  'prova_cei',
  'prova_reap_daes',
  'prova_historico_sd',
  'prova_cnis_ctps',
  'prova_cadunico',
  'prova_eleitoral_territorial',
  'prova_administrativa',
] as const

export type ProvaFolhaKeySd = (typeof PROVAS_FOLHA_KEYS_SD)[number]

/** Campos gravados em "Fixar para os próximos" (nunca CPF/RG/nome). */
export const CAMPOS_FIXOS_PREFS_SD = [
  'procuracao',
  'contrato',
  'situacao_economica',
  'colonia',
  'subsecao_judiciaria',
] as const

export type CampoFixoPrefsSd = (typeof CAMPOS_FIXOS_PREFS_SD)[number]

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '')
}

/**
 * Normaliza colagem/digitação para DD/MM/AAAA.
 * Aceita: 12032006, 12/03/06, 12-03-2006, 12.03.2006, ISO YYYY-MM-DD.
 */
export function normalizarDataColada(raw: string): string {
  const s = String(raw || '').trim()
  if (!s) return ''

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`

  const sep = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/.exec(s)
  if (sep) {
    const d = sep[1].padStart(2, '0')
    const m = sep[2].padStart(2, '0')
    let y = sep[3]
    if (y.length === 2) {
      const n = Number(y)
      y = String(n >= 30 ? 1900 + n : 2000 + n)
    }
    return `${d}/${m}/${y}`
  }

  const digits = s.replace(/\D/g, '')
  if (digits.length === 8) {
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
  }
  if (digits.length === 6) {
    const d = digits.slice(0, 2)
    const m = digits.slice(2, 4)
    const yy = Number(digits.slice(4))
    const y = String(yy >= 30 ? 1900 + yy : 2000 + yy)
    return `${d}/${m}/${y}`
  }

  return s
}

/** Extrai AAAA de DD/MM/AAAA (ou ISO) se a data for válida. */
export function extrairAnoDeDataBr(data: string): string {
  const dt = parseDataLocal(normalizarDataColada(data))
  if (!dt) return ''
  return String(dt.getFullYear())
}

/** Sugere município/comunidade a partir de comunidade + cidade do endereço. */
export function sugerirMunicipioComunidade(opts: {
  comunidade?: string
  cidade?: string
  uf?: string
  atual?: string
}): string {
  const atual = String(opts.atual || '').trim()
  if (atual) return atual
  const comunidade = String(opts.comunidade || '').trim()
  const cidade = String(opts.cidade || '').trim()
  const uf = String(opts.uf || '')
    .trim()
    .toUpperCase()
  if (comunidade && cidade) {
    return uf ? `${comunidade} – ${cidade}/${uf}` : `${comunidade} – ${cidade}`
  }
  if (comunidade) return comunidade
  if (cidade) return uf ? `${cidade}/${uf}` : cidade
  return ''
}

/** Lista distinta de subseções "Cidade/UF" (catálogo TRF1 + extras). */
export function listarTodasSubsecoesSd(): string[] {
  const set = new Set<string>()
  for (const m of MAPEAMENTO_SUBSECOES) {
    set.add(formatarSubsecaoUf(m.subsecao, m.uf))
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

/** Busca subseção por cidade ou UF (ex.: "pinheiro" → "Pinheiro/MA"). */
export function filtrarSubsecoesSd(query: string, limite = 20): string[] {
  const q = stripAccents(String(query || '').trim().toLowerCase())
  const todas = listarTodasSubsecoesSd()
  if (!q) return todas.slice(0, limite)
  return todas
    .filter((s) => stripAccents(s.toLowerCase()).includes(q))
    .slice(0, limite)
}

/** Monta endereço completo a partir do ViaCEP (+ número se houver). */
export function montarEnderecoDeViaCep(
  end: EnderecoViaCep,
  opts?: { numero?: string },
): {
  autor_cep: string
  autor_logradouro: string
  autor_bairro: string
  autor_municipio: string
  autor_uf: string
  endereco_completo: string
} {
  const cep = mascaraCEP(end.cep)
  const patch = {
    autor_cep: cep,
    autor_logradouro: end.logradouro,
    autor_numero: String(opts?.numero || '').trim(),
    autor_bairro: end.bairro,
    autor_municipio: end.cidade,
    autor_uf: end.uf,
  }
  return {
    autor_cep: cep,
    autor_logradouro: end.logradouro,
    autor_bairro: end.bairro,
    autor_municipio: end.cidade,
    autor_uf: end.uf,
    endereco_completo: formatarEnderecoAutorPeticao(patch) || '',
  }
}

/**
 * Aceita "30", "30%", "30,5%" → número; vazio → null (padrão V3 na peça).
 * Inválido → { ok: false }.
 */
export function parsePercentualHonorariosSd(
  raw: string,
): { ok: true; value: number | null } | { ok: false } {
  const s = String(raw || '')
    .trim()
    .replace(/%/g, '')
    .replace(/\s+/g, '')
    .replace(',', '.')
  if (!s) return { ok: true, value: null }
  const n = Number(s)
  if (!Number.isFinite(n) || n <= 0 || n > 100) return { ok: false }
  return { ok: true, value: n }
}

export function percentualHonorariosParaForm(raw: string): string {
  const parsed = parsePercentualHonorariosSd(raw)
  if (!parsed.ok) return String(raw || '').trim()
  if (parsed.value == null) return ''
  return String(parsed.value).replace('.', ',')
}

export function percentualHonorariosPadraoV3(): number {
  return PERCENTUAL_HONORARIOS_PADRAO_V3
}

/** Máscara R$ com vírgula decimal (digitação). */
export function mascaraMoedaBr(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '')
  if (!digits) return ''
  const cents = digits.slice(0, 15)
  const n = Number(cents) / 100
  return n.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export function parseMoedaBr(raw: string): number | null {
  const s = String(raw || '')
    .trim()
    .replace(/R\$\s?/gi, '')
    .replace(/\./g, '')
    .replace(',', '.')
  if (!s) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

export function formatarMoedaBr(n: number): string {
  return n.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

/** Valor total = parcelas × unitário (string formatada pt-BR). */
export function calcularValorTotalCicloAnterior(
  parcelasRaw: string,
  unitarioRaw: string,
): string | null {
  const parcelas = Number(
    String(parcelasRaw || '')
      .trim()
      .replace(/\D/g, ''),
  )
  const unitario = parseMoedaBr(unitarioRaw)
  if (!Number.isFinite(parcelas) || parcelas <= 0 || unitario == null) return null
  return formatarMoedaBr(parcelas * unitario)
}

export function chavePrefsFixasSd(userId: string): string {
  return `marple:sd-prefs-fixas:${userId || 'anon'}`
}

export function gravarPrefsFixasSd(
  userId: string,
  form: Record<string, string>,
): void {
  const data: Record<string, string> = {}
  for (const k of CAMPOS_FIXOS_PREFS_SD) {
    const v = String(form[k] || '').trim()
    if (v) data[k] = v
  }
  localStorage.setItem(chavePrefsFixasSd(userId), JSON.stringify(data))
}

export function lerPrefsFixasSd(userId: string): Partial<Record<CampoFixoPrefsSd, string>> {
  try {
    const raw = localStorage.getItem(chavePrefsFixasSd(userId))
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const out: Partial<Record<CampoFixoPrefsSd, string>> = {}
    for (const k of CAMPOS_FIXOS_PREFS_SD) {
      const v = String(parsed[k] || '').trim()
      if (v) out[k] = v
    }
    return out
  } catch {
    return {}
  }
}

/** Payload seguro para UPDATE em clients (só colunas existentes). */
export function payloadClienteDoFormSd(form: Record<string, string>): {
  name: string
  cpf: string
  rg: string | null
  birth_date: string | null
  estado_civil: string | null
  profession: string | null
  sexo: string | null
  cep: string | null
  rua: string | null
  numero: string | null
  bairro: string | null
  city: string | null
  state: string | null
  address: string | null
} {
  const nasc = normalizarDataColada(form.nascimento || '')
  let birthIso: string | null = null
  const dt = parseDataLocal(nasc)
  if (dt) {
    const y = dt.getFullYear()
    const m = String(dt.getMonth() + 1).padStart(2, '0')
    const d = String(dt.getDate()).padStart(2, '0')
    birthIso = `${y}-${m}-${d}`
  }
  const nascido = String(form.nascido_a || '')
    .trim()
    .toLowerCase()
  const sexo =
    nascido === 'nascido' ? 'masculino' : nascido === 'nascida' ? 'feminino' : null

  return {
    name: String(form.nome || '').trim(),
    cpf: String(form.cpf || '').trim(),
    rg: String(form.rg || '').trim() || null,
    birth_date: birthIso,
    estado_civil: String(form.estado_civil || '').trim() || null,
    profession: String(form.profissao || '').trim() || null,
    sexo,
    cep: String(form.autor_cep || form.cep || '').trim() || null,
    rua: String(form.autor_logradouro || '').trim() || null,
    numero: String(form.autor_numero || '').trim() || null,
    bairro: String(form.autor_bairro || '').trim() || null,
    city: String(form.autor_municipio || '').trim() || null,
    state: String(form.autor_uf || '')
      .trim()
      .toUpperCase() || null,
    address: String(form.endereco_completo || '').trim() || null,
  }
}

/** Conta campos preenchidos no merge do PDF (para resumo pós-importação). */
export function resumirCamposImportadosSd(
  before: Record<string, string>,
  after: Record<string, string>,
): { preenchidos: string[]; conferir: string[] } {
  const preenchidos: string[] = []
  const conferir: string[] = []
  const ignore = new Set(['_draft_id', '_preenchido_cadastro', 'clienteId'])
  for (const [k, v] of Object.entries(after)) {
    if (ignore.has(k)) continue
    const next = String(v || '').trim()
    if (!next) continue
    const prev = String(before[k] || '').trim()
    if (next === prev) continue
    if (/^\[PENDENTE/i.test(next) || /\?{2,}/.test(next) || next === '...') {
      conferir.push(k)
    } else {
      preenchidos.push(k)
    }
  }
  return { preenchidos, conferir }
}

/** Sugere subseção a partir de município/UF do endereço. */
export function sugerirSubsecaoDoEndereco(
  municipio: string,
  uf: string,
): string | null {
  const munKey = normalizarChaveMunicipio(municipio)
  const ufKey = String(uf || '')
    .trim()
    .toUpperCase()
  if (!munKey || !ufKey) return null
  const hit = MAPEAMENTO_SUBSECOES.find(
    (m) =>
      m.uf.toUpperCase() === ufKey &&
      normalizarChaveMunicipio(m.municipio) === munKey,
  )
  if (!hit) return null
  return formatarSubsecaoUf(hit.subsecao, hit.uf)
}

export function mascaraProtocoloSd(raw: string): string {
  return String(raw || '').replace(/\s+/g, '')
}

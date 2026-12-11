import * as XLSX from 'xlsx'
import { mapearCabecalhos } from '@/lib/clientes-import/mapping'
import type {
  CampoClienteImport,
  LinhaImportCliente,
  MapeamentoColunas,
} from '@/lib/clientes-import/tipos'
import { cpfDigitos } from '@/lib/clientes-cpf'

function uid(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `r-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function linhaVazia(): LinhaImportCliente {
  return {
    localId: uid(),
    raw: {},
    name: '',
    cpf: '',
    birth_date: '',
    phone: '',
    whatsapp: '',
    email: '',
    address: '',
    cep: '',
    city: '',
    state: '',
    zone: '',
    profession: '',
    nb: '',
    notes: '',
    rua: '',
    numero: '',
    bairro: '',
    rg: '',
    sexo: '',
    erros: [],
    avisos: [],
    valido: false,
    acaoDuplicado: 'pular',
  }
}

function normalizarZona(v: string): 'rural' | 'urban' | '' {
  const t = v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
  if (!t) return ''
  if (/rural|roca|roça|campo|agric/.test(t)) return 'rural'
  if (/urban|cidade|metropol/.test(t)) return 'urban'
  return ''
}

function normalizarData(v: string): string {
  const s = v.trim()
  if (!s) return ''
  // AAAA-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  // DD/MM/AAAA
  const br = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/)
  if (br) {
    const d = br[1].padStart(2, '0')
    const m = br[2].padStart(2, '0')
    return `${br[3]}-${m}-${d}`
  }
  // Excel serial aproximado (número)
  if (/^\d{4,5}$/.test(s)) {
    const n = parseInt(s, 10)
    if (n > 20000 && n < 60000) {
      const epoch = new Date(Date.UTC(1899, 11, 30))
      epoch.setUTCDate(epoch.getUTCDate() + n)
      return epoch.toISOString().slice(0, 10)
    }
  }
  return s
}

function aplicarCampo(linha: LinhaImportCliente, campo: CampoClienteImport, valor: string) {
  const v = valor.trim()
  if (!v || campo === 'ignorar') return
  switch (campo) {
    case 'name':
      linha.name = v
      break
    case 'cpf':
      linha.cpf = cpfDigitos(v)
      break
    case 'birth_date':
      linha.birth_date = normalizarData(v)
      break
    case 'phone':
      linha.phone = v
      break
    case 'whatsapp':
      linha.whatsapp = v
      break
    case 'email':
      linha.email = v
      break
    case 'address':
      linha.address = v
      break
    case 'cep':
      linha.cep = v.replace(/\D/g, '').slice(0, 8)
      break
    case 'city':
      linha.city = v
      break
    case 'state':
      linha.state = v.toUpperCase().slice(0, 2)
      break
    case 'zone':
      linha.zone = normalizarZona(v)
      break
    case 'profession':
      linha.profession = v
      break
    case 'nb':
      linha.nb = v
      break
    case 'notes':
      linha.notes = v
      break
    case 'rua':
      linha.rua = v
      break
    case 'numero':
      linha.numero = v
      break
    case 'bairro':
      linha.bairro = v
      break
    case 'rg':
      linha.rg = v
      break
    case 'sexo': {
      const s = v.toLowerCase()
      if (/^m|masc/.test(s)) linha.sexo = 'masculino'
      else if (/^f|fem/.test(s)) linha.sexo = 'feminino'
      else linha.sexo = v
      break
    }
  }
}

export function aplicarMapeamento(
  headers: string[],
  rows: string[][],
  mapping: MapeamentoColunas,
): LinhaImportCliente[] {
  const out: LinhaImportCliente[] = []
  for (const cols of rows) {
    if (!cols.some((c) => String(c || '').trim())) continue
    const linha = linhaVazia()
    headers.forEach((h, i) => {
      const val = String(cols[i] ?? '').trim()
      linha.raw[h] = val
      aplicarCampo(linha, mapping[h] || 'ignorar', val)
    })
    if (!linha.whatsapp && linha.phone) linha.whatsapp = linha.phone
    if (!linha.phone && linha.whatsapp) linha.phone = linha.whatsapp
    if (!linha.address && (linha.rua || linha.bairro)) {
      linha.address = [linha.rua, linha.numero, linha.bairro].filter(Boolean).join(', ')
    }
    if (linha.nb) {
      linha.notes = linha.notes ? `${linha.notes}\nNB: ${linha.nb}` : `NB: ${linha.nb}`
    }
    out.push(linha)
  }
  return out
}

export function parsePlanilhaTexto(texto: string): {
  headers: string[]
  rows: string[][]
  mapping: MapeamentoColunas
} {
  const limpo = texto.replace(/^\uFEFF/, '')
  const wb = XLSX.read(limpo, { type: 'string' })
  const sheet = wb.Sheets[wb.SheetNames[0]]
  const matrix = (XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as unknown[][]).map(
    (row) => row.map((c) => String(c ?? '').trim()),
  )
  return deMatrix(matrix)
}

export function parsePlanilhaBuffer(buf: ArrayBuffer): {
  headers: string[]
  rows: string[][]
  mapping: MapeamentoColunas
} {
  const wb = XLSX.read(Buffer.from(buf), { type: 'buffer' })
  const sheet = wb.Sheets[wb.SheetNames[0]]
  const matrix = (XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as unknown[][]).map(
    (row) => row.map((c) => String(c ?? '').trim()),
  )
  return deMatrix(matrix)
}

function deMatrix(matrix: string[][]): {
  headers: string[]
  rows: string[][]
  mapping: MapeamentoColunas
} {
  if (!matrix.length) return { headers: [], rows: [], mapping: {} }
  const first = matrix[0]
  const pareceHeader = first.some((c) =>
    /nome|cpf|telefone|whats|email|cidade|cep|uf|endereco/i.test(c),
  )
  const headers = pareceHeader
    ? first.map((h, i) => h || `col_${i + 1}`)
    : first.map((_, i) => `col_${i + 1}`)
  const rows = pareceHeader ? matrix.slice(1) : matrix
  return { headers, rows, mapping: mapearCabecalhos(headers) }
}

/**
 * Detecta lista colada em texto livre:
 * "Maria José, CPF 123.456.789-00, Lago da Pedra/MA; João …"
 */
export function parseListaTextoLivre(texto: string): LinhaImportCliente[] {
  const partes = texto
    .split(/[\n;]+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 5)

  const linhas: LinhaImportCliente[] = []
  for (const parte of partes) {
    const cpfMatch = parte.match(/\b(\d{3}\.?\d{3}\.?\d{3}-?\d{2})\b/)
    if (!cpfMatch && !/cpf/i.test(parte)) continue
    const linha = linhaVazia()
    linha.cpf = cpfDigitos(cpfMatch?.[1] || '')
    const semCpf = parte
      .replace(/\bCPF\s*[:\-]?\s*\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/i, '')
      .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/, '')
    const cidadeUf = semCpf.match(/([A-Za-zÀ-ÿ\s]+)\s*\/\s*([A-Z]{2})\b/)
    if (cidadeUf) {
      linha.city = cidadeUf[1].replace(/[,]/g, '').trim()
      linha.state = cidadeUf[2]
    }
    const tel = semCpf.match(/(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?\d{4,5}[-\s]?\d{4}/)
    if (tel) {
      linha.phone = tel[0].trim()
      linha.whatsapp = linha.phone
    }
    let nome = semCpf
      .replace(cidadeUf?.[0] || '', '')
      .replace(tel?.[0] || '', '')
      .replace(/[,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    // Remove rótulos residuais
    nome = nome.replace(/\b(cpf|telefone|whatsapp|cidade|uf)\b/gi, '').trim()
    linha.name = nome
    linhas.push(linha)
  }
  return linhas
}

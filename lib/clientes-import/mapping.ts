import type { CampoClienteImport, MapeamentoColunas } from '@/lib/clientes-import/tipos'

const ALIASES: Record<CampoClienteImport, string[]> = {
  name: ['nome', 'name', 'cliente', 'nome completo', 'nome_completo', 'razao social'],
  cpf: ['cpf', 'documento', 'doc', 'cpf/cnpj'],
  birth_date: [
    'nascimento',
    'data nascimento',
    'data_nascimento',
    'dt nasc',
    'dt_nasc',
    'birth',
    'birth_date',
    'data de nascimento',
  ],
  phone: ['telefone', 'fone', 'phone', 'tel', 'celular'],
  whatsapp: ['whatsapp', 'whats', 'zap', 'wpp', 'wa'],
  email: ['email', 'e-mail', 'mail'],
  address: ['endereco', 'endereço', 'address', 'logradouro completo'],
  cep: ['cep', 'codigo postal', 'código postal'],
  city: ['cidade', 'city', 'municipio', 'município', 'localidade'],
  state: ['uf', 'estado', 'state', 'sg_uf'],
  zone: ['zona', 'zone', 'rural', 'urbana', 'area', 'área'],
  profession: ['profissao', 'profissão', 'profession', 'ocupacao', 'ocupação'],
  nb: ['nb', 'numero beneficio', 'número benefício', 'nº benefício', 'beneficio'],
  notes: ['obs', 'observacoes', 'observações', 'notas', 'notes', 'historico', 'histórico'],
  rua: ['rua', 'logradouro', 'street'],
  numero: ['numero', 'número', 'nº', 'num', 'number'],
  bairro: ['bairro', 'district'],
  rg: ['rg', 'identidade'],
  sexo: ['sexo', 'genero', 'gênero', 'sex'],
  ignorar: [],
}

function normalizarCabecalho(h: string): string {
  return h
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_./\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function sugerirCampo(cabecalho: string): CampoClienteImport {
  const n = normalizarCabecalho(cabecalho)
  if (!n) return 'ignorar'
  for (const [campo, aliases] of Object.entries(ALIASES) as [CampoClienteImport, string[]][]) {
    if (campo === 'ignorar') continue
    if (aliases.some((a) => n === a || n.includes(a))) return campo
  }
  // Heurística: coluna "fone" → whatsapp se só houver um contato
  if (/\bfone\b|\btel\b/.test(n)) return 'whatsapp'
  return 'ignorar'
}

export function mapearCabecalhos(headers: string[]): MapeamentoColunas {
  const map: MapeamentoColunas = {}
  const usados = new Set<CampoClienteImport>()
  for (const h of headers) {
    let campo = sugerirCampo(h)
    if (campo !== 'ignorar' && usados.has(campo)) {
      // Evita mapear duas colunas para o mesmo campo obrigatório
      if (campo === 'phone' && !usados.has('whatsapp')) campo = 'whatsapp'
      else if (campo === 'whatsapp' && !usados.has('phone')) campo = 'phone'
      else campo = 'ignorar'
    }
    if (campo !== 'ignorar') usados.add(campo)
    map[h] = campo
  }
  // Se há "Fone" mapeado para phone e não há whatsapp, espelhar sugestão na UI
  return map
}

export function rotuloSugestao(header: string, campo: CampoClienteImport): string {
  if (campo === 'ignorar') return `Coluna "${header}" → Ignorar`
  const label =
    ({
      name: 'Nome',
      cpf: 'CPF',
      birth_date: 'Data nasc.',
      phone: 'Telefone',
      whatsapp: 'WhatsApp',
      email: 'E-mail',
      address: 'Endereço',
      cep: 'CEP',
      city: 'Cidade',
      state: 'UF',
      zone: 'Zona',
      profession: 'Profissão',
      nb: 'NB',
      notes: 'Observações',
      rua: 'Rua',
      numero: 'Número',
      bairro: 'Bairro',
      rg: 'RG',
      sexo: 'Sexo',
      ignorar: 'Ignorar',
    } as Record<CampoClienteImport, string>)[campo]
  return `Coluna "${header}" → ${label}`
}

export type CampoClienteImport =
  | 'name'
  | 'cpf'
  | 'birth_date'
  | 'phone'
  | 'whatsapp'
  | 'email'
  | 'address'
  | 'cep'
  | 'city'
  | 'state'
  | 'zone'
  | 'profession'
  | 'nb'
  | 'notes'
  | 'rua'
  | 'numero'
  | 'bairro'
  | 'rg'
  | 'sexo'
  | 'ignorar'

export const CAMPOS_IMPORT_LABELS: Record<CampoClienteImport, string> = {
  name: 'Nome',
  cpf: 'CPF',
  birth_date: 'Data de nascimento',
  phone: 'Telefone',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  address: 'Endereço',
  cep: 'CEP',
  city: 'Cidade',
  state: 'UF',
  zone: 'Zona (rural/urbana)',
  profession: 'Profissão',
  nb: 'NB',
  notes: 'Observações',
  rua: 'Rua/Logradouro',
  numero: 'Número',
  bairro: 'Bairro',
  rg: 'RG',
  sexo: 'Sexo',
  ignorar: 'Ignorar',
}

export type AcaoDuplicado = 'pular' | 'atualizar' | 'mesclar'

export type LinhaImportCliente = {
  localId: string
  raw: Record<string, string>
  name: string
  cpf: string
  birth_date: string
  phone: string
  whatsapp: string
  email: string
  address: string
  cep: string
  city: string
  state: string
  zone: 'rural' | 'urban' | ''
  profession: string
  nb: string
  notes: string
  rua: string
  numero: string
  bairro: string
  rg: string
  sexo: string
  erros: string[]
  avisos: string[]
  valido: boolean
  duplicadoId?: string | null
  duplicadoNome?: string | null
  acaoDuplicado: AcaoDuplicado
}

export type MapeamentoColunas = Record<string, CampoClienteImport>

export type ResultadoImportacao = {
  importId: string
  created: number
  updated: number
  skipped: number
  errors: number
  clientIds: string[]
  mensagem: string
}

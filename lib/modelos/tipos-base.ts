import type { ChaveModelo, FamiliaModelo, HonorarioKey } from '@/lib/modelos/constantes'

export type SocioDocumento = {
  nome: string
  nacionalidade?: string
  estado_civil?: string
  oabs: Array<{ numero: string; uf: string }>
  fundador?: boolean
}

export type SedeDocumento = {
  logradouro: string
  numero?: string
  complemento?: string
  bairro?: string
  cidade: string
  uf: string
  cep?: string
  principal?: boolean
}

export type TestemunhaDocumento = {
  nome: string
  cpf: string
}

export type HonorariosDocumento = Partial<Record<HonorarioKey, number | string>>

/** Conteúdo de offices.dados_documentos */
export type DadosDocumentosEscritorio = {
  razao_social?: string
  registro_sociedade?: string
  seccional_oab?: string
  cnpj?: string
  socios?: SocioDocumento[]
  sedes?: SedeDocumento[]
  foro?: string
  rodape?: string
  tabela_oab_referencia?: string
  nome_assinatura?: string
  honorarios?: HonorariosDocumento
  testemunha1?: TestemunhaDocumento
  testemunha2?: TestemunhaDocumento
  qualificacao_contratada?: string
  qualificacao_outorgados?: string
}

export type DadosPreenchimentoModelo = {
  cliente: {
    nome: string
    estado_civil: string
    profissao: string
    cpf: string
    rg: string
    data_nascimento: string
    idade: string
    endereco_completo: string
    contato: string
  }
  representante: {
    nome: string
    estado_civil: string
    cpf: string
    rg: string
    profissao: string
    qualidade: string
  }
  rogado: {
    nome: string
    cpf: string
    rg: string
  }
  testemunha1: { nome: string; cpf: string }
  testemunha2: { nome: string; cpf: string }
  contrato: { beneficio: string }
  procuracao: { objeto: string }
  assinatura: {
    cidade: string
    uf: string
    dia: string
    mes: string
    ano: string
  }
  escritorio: {
    razao_social: string
    qualificacao_contratada: string
    qualificacao_outorgados: string
    seccional_oab: string
    tabela_oab_referencia: string
    foro: string
    nome_assinatura: string
    rodape: string
  }
  honorarios: Record<HonorarioKey, string>
}

export type TipoProcuracao =
  | 'procuracao-adulto'
  | 'procuracao-a-rogo'
  | 'procuracao-menor-incapaz'

export type EscolhaProcuracao =
  | { ok: true; chave: TipoProcuracao; motivo: string; assistido?: boolean }
  | {
      ok: false
      ambiguo: true
      opcoes: TipoProcuracao[]
      motivos: string[]
      mensagem: string
    }
  | { ok: false; ambiguo: false; mensagem: string }

export type MetaModeloPronto = {
  familia?: FamiliaModelo
  chave_modelo?: ChaveModelo
  slug?: string
}

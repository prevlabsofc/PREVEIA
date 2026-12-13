/**
 * Validação e pré-preenchimento do cliente ao ir de Clientes → área de petição.
 * Não altera prompts/IA — só dados cadastrais e estado de erro amigável.
 */

import { trfPorUf } from '@/lib/jurisdicao/trf'
import {
  formatarCepDocumento,
  formatarCpfDocumento,
  formatarTelefoneDocumento,
} from '@/lib/mascaras-documento'

export type ClientePeticaoCampos = {
  id?: string | null
  name?: string | null
  nome?: string | null
  cpf?: string | null
  rg?: string | null
  data_nascimento?: string | null
  birth_date?: string | null
  cep?: string | null
  rua?: string | null
  address?: string | null
  numero?: string | null
  bairro?: string | null
  city?: string | null
  state?: string | null
  notes?: string | null
}

export type ValidacaoClientePeticao = {
  /** false = bloqueia seleção (id inválido / sem nome ou CPF). */
  ok: boolean
  faltando: string[]
  mensagem: string | null
  /** Avisos não bloqueantes (ex.: endereço incompleto). */
  avisos: string[]
}

const ROTULOS: Record<string, string> = {
  nome: 'nome completo',
  cpf: 'CPF',
  data_nascimento: 'data de nascimento',
  endereco: 'endereço (rua/cidade)',
  notes: 'benefício pleiteado / motivo do indeferimento (Sobre o caso)',
}

/**
 * Nome + CPF são obrigatórios para abrir o fluxo.
 * Demais campos geram aviso amigável sem bloquear.
 */
export function validarClienteParaPeticao(
  cli: ClientePeticaoCampos | null | undefined,
): ValidacaoClientePeticao {
  if (!cli || !String(cli.id || '').trim()) {
    return {
      ok: false,
      faltando: ['cliente'],
      avisos: [],
      mensagem:
        'Cliente não encontrado ou sem permissão de acesso. Volte para Clientes e escolha outro cadastro.',
    }
  }

  const nome = String(cli.name || cli.nome || '').trim()
  const cpf = String(cli.cpf || '').replace(/\D/g, '')
  const nasc = String(cli.data_nascimento || cli.birth_date || '')
    .trim()
    .slice(0, 10)
  const rua = String(cli.rua || cli.address || '').trim()
  const cidade = String(cli.city || '').trim()
  const notes = String(cli.notes || '').trim()

  const faltandoBloqueio: string[] = []
  if (!nome) faltandoBloqueio.push('nome')
  if (cpf.length < 11) faltandoBloqueio.push('cpf')

  if (faltandoBloqueio.length > 0) {
    const lista = faltandoBloqueio.map((k) => ROTULOS[k] || k).join(', ')
    return {
      ok: false,
      faltando: faltandoBloqueio,
      avisos: [],
      mensagem: `Cadastro incompleto: falta ${lista}. Complete a ficha do cliente e tente novamente.`,
    }
  }

  const avisos: string[] = []
  if (!nasc) avisos.push(ROTULOS.data_nascimento)
  if (!rua && !cidade) avisos.push(ROTULOS.endereco)
  if (!notes) avisos.push(ROTULOS.notes)

  return {
    ok: true,
    faltando: [],
    avisos,
    mensagem:
      avisos.length > 0
        ? `Cliente selecionado. Complete na ficha se puder: ${avisos.join('; ')}.`
        : null,
  }
}

/** Extrai benefício/motivo livres a partir de notes para pré-preencher o form. */
export function extrairContextoDoCaso(notes: string | null | undefined): {
  contexto: string
  motivo_inss: string
} {
  const texto = String(notes || '').trim()
  if (!texto) return { contexto: '', motivo_inss: '' }
  const motivoMatch = texto.match(
    /(?:motivo|indefer(?:imento)?|negativa)[:\s—–-]+(.+)/i,
  )
  return {
    contexto: texto,
    motivo_inss: motivoMatch?.[1]?.trim().slice(0, 500) || '',
  }
}

export type ClienteParaFormPeticao = ClientePeticaoCampos & {
  phone?: string | null
  email?: string | null
  sexo?: string | null
  genero?: string | null
  estado_civil?: string | null
  cpf_crianca?: string | null
  profession?: string | null
  zone?: string | null
  numero?: string | null
  bairro?: string | null
}

export type MapaClienteFormPeticao = {
  formPatch: Record<string, string>
  contextoExtra: string
  motivo_inss: string
  zona: 'rural' | 'urbana'
  subsecao?: string
  trf?: string
}

/**
 * Mapeia ficha do cliente → chaves do formulário de petição
 * (mesmo contrato do modal em /agentes).
 */
export function mapearClienteParaFormPeticao(
  cli: ClienteParaFormPeticao,
  opts?: {
    flexionarAtividade?: (profissao: string, sexo: string) => string
    buscarSubsecao?: (mun: string, uf: string) => string | null
    formatarEndereco?: (patch: Record<string, string>) => string
    formatarEnderecoQualificacao?: (cli: ClienteParaFormPeticao) => string
  },
): MapaClienteFormPeticao {
  const sexoCli = String(cli.sexo || cli.genero || '')
  const zonaCli: 'rural' | 'urbana' =
    cli.zone === 'urban' || cli.zone === 'urbano' || cli.zone === 'Urbano'
      ? 'urbana'
      : 'rural'
  const mun = String(cli.city || '').trim()
  const uf = String(cli.state || '').trim().toUpperCase()
  const subMap = opts?.buscarSubsecao?.(mun, uf) || ''
  const trfAuto = trfPorUf(uf) || ''
  const caso = extrairContextoDoCaso(cli.notes)
  const flex = opts?.flexionarAtividade
  const nascCli = String(cli.data_nascimento || cli.birth_date || '')
    .trim()
    .slice(0, 10)

  const enderecoPatch = {
    autor_logradouro: String(cli.rua || cli.address || ''),
    autor_numero: String(cli.numero || ''),
    autor_bairro: String(cli.bairro || ''),
    autor_municipio: mun,
    autor_uf: uf,
    autor_cep: String(cli.cep || ''),
    autor_zona: zonaCli,
  }

  const endereco =
    opts?.formatarEndereco?.(enderecoPatch) ||
    opts?.formatarEnderecoQualificacao?.(cli) ||
    ''

  const profRaw = String(cli.profession || '')
  const prof = flex ? flex(profRaw, sexoCli) : profRaw

  const formPatch: Record<string, string> = {
    nome: String(cli.name || cli.nome || ''),
    cpf: formatarCpfDocumento(String(cli.cpf || '')),
    rg: String(cli.rg || ''),
    data_nascimento: nascCli,
    estado_civil: String(cli.estado_civil || ''),
    cpf_crianca: formatarCpfDocumento(String(cli.cpf_crianca || '')),
    telefone: formatarTelefoneDocumento(String(cli.phone || '')),
    email: String(cli.email || ''),
    autor_cep: formatarCepDocumento(enderecoPatch.autor_cep),
    autor_logradouro: enderecoPatch.autor_logradouro,
    autor_numero: enderecoPatch.autor_numero,
    autor_bairro: enderecoPatch.autor_bairro,
    autor_municipio: mun,
    autor_uf: uf,
    autor_zona: zonaCli,
    subsecao_judiciaria: subMap,
    trf: trfAuto,
    endereco,
    sexo_parte_autora: sexoCli,
    profession: prof,
    atividade: prof,
    profissao: prof,
    motivo_inss: caso.motivo_inss,
    clienteId: String(cli.id || ''),
  }

  return {
    formPatch,
    contextoExtra: caso.contexto,
    motivo_inss: caso.motivo_inss,
    zona: zonaCli,
    subsecao: subMap || undefined,
    trf: trfAuto || undefined,
  }
}

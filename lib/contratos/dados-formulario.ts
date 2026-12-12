/**
 * Monta `DadosGeracaoContrato` a partir do formulário de /contratos ou /agentes.
 */

import type { DadosGeracaoContrato } from '@/lib/contratos/gerar-modelo'

function ler(fd: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    const v = fd[k]
    if (v != null && String(v).trim()) return String(v).trim()
  }
  return ''
}

function tipoHonorarioDeAgent(
  agentType: string | undefined,
  fd: Record<string, unknown>,
): string {
  const expl = ler(fd, 'tipoHonorario', 'tipo_honorario', 'honorario_tipo')
  if (expl) return expl
  if (agentType?.includes('fixo')) return 'fixo'
  if (agentType?.includes('misto') || agentType?.includes('mesclado')) return 'mesclado'
  return 'percentual'
}

export type OrigemDadosContrato = {
  form: Record<string, unknown>
  lawyer?: Record<string, unknown> | null
  office?: Record<string, unknown> | null
  oabNumero?: string
  oabUf?: string
  enderecoEscritorio?: string
  agentType?: string
}

function enderecoEscritorioDeOrigem(o: OrigemDadosContrato): string {
  if (o.enderecoEscritorio?.trim()) return o.enderecoEscritorio.trim()
  const office = o.office
  if (office) {
    const partes = [
      [office.logradouro, office.numero].filter(Boolean).join(', '),
      office.bairro,
      [office.cidade, office.uf].filter(Boolean).join('/'),
      office.cep ? `CEP ${office.cep}` : '',
    ].filter((p) => String(p || '').trim())
    if (partes.length) return partes.join(' — ')
  }
  const l = o.lawyer
  if (!l) return ''
  return [
    l.endereco_logradouro,
    l.endereco_numero,
    l.endereco_bairro,
    [l.endereco_cidade || l.city || l.cidade, l.endereco_uf || l.state || l.estado]
      .filter(Boolean)
      .join('/'),
    l.endereco_cep,
  ]
    .filter((p) => String(p || '').trim())
    .join(' — ')
}

export function dadosGeracaoContratoFromOrigem(
  o: OrigemDadosContrato,
): DadosGeracaoContrato {
  const fd = o.form
  const lawyer = o.lawyer
  const office = o.office
  const ufCliente = ler(fd, 'estado', 'uf', 'uf_cliente', 'autor_uf', 'state').toUpperCase()
  const cidadeCliente = ler(fd, 'cidade', 'city', 'cidade_cliente', 'autor_municipio', 'municipio')
  const poderes = fd.poderes_especiais ?? fd.poderesIds ?? fd.poderes_ids
  const poderesIds = Array.isArray(poderes)
    ? poderes.map((p) => String(p)).filter(Boolean)
    : undefined

  const nomeEscritorio =
    String(office?.nome || lawyer?.office_name || lawyer?.name || '').trim() ||
    'Escritório'

  return {
    nomeCliente:
      ler(fd, 'clienteNome', 'nome', 'nome_cliente', 'client_name') || 'Cliente',
    cpfCliente: ler(fd, 'clienteCPF', 'cpf', 'cpf_cliente'),
    estadoCivil: ler(fd, 'estadoCivil', 'estado_civil'),
    profissao: ler(fd, 'profissao', 'profession', 'profissao_cliente'),
    enderecoCliente: ler(
      fd,
      'endereco',
      'endereco_cliente',
      'address',
      'autor_logradouro',
      'logradouro',
    ),
    cidadeCliente,
    ufCliente,
    cepCliente: ler(fd, 'cep', 'cep_cliente'),
    nomeAdvogado: String(lawyer?.name || lawyer?.nome_completo || 'Advogado(a)'),
    cpfAdvogado: ler(fd, 'cpf_advogado') || String(lawyer?.cpf || ''),
    oabNumero:
      o.oabNumero ||
      ler(fd, 'oab_number', 'oab_numero') ||
      String(lawyer?.oab_number || ''),
    oabUf:
      (o.oabUf || ler(fd, 'oab_uf') || String(lawyer?.oab_uf || ufCliente || '')).toUpperCase(),
    nomeEscritorio,
    enderecoEscritorio: enderecoEscritorioDeOrigem(o),
    cidadeEscritorio:
      String(office?.cidade || lawyer?.endereco_cidade || lawyer?.city || cidadeCliente || ''),
    ufEscritorio:
      String(office?.uf || lawyer?.endereco_uf || lawyer?.state || ufCliente || o.oabUf || ''),
    tipoAcao:
      ler(fd, 'tipoAcao', 'tipo_acao', 'beneficio', 'objeto') ||
      'Causa previdenciária',
    descricaoServicos: ler(fd, 'descricaoServico', 'descricao_servicos', 'descricao_servico'),
    tipoHonorario: tipoHonorarioDeAgent(o.agentType, fd),
    percentual: ler(fd, 'percentual', 'honorarios_percentual', 'percentual_honorarios'),
    valorFixo: ler(fd, 'valorFixo', 'valor_fixo', 'honorarios_fixo'),
    prazo: ler(fd, 'prazo') || '12',
    comarca: ler(fd, 'comarca', 'foro'),
    poderesIds,
  }
}
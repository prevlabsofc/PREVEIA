/** Rótulos amigáveis dos campos faltantes para o chat. */

const ROTULOS: Record<string, string> = {
  'cliente.nome': 'nome do cliente',
  'cliente.cpf': 'CPF',
  'cliente.rg': 'RG',
  'cliente.estado_civil': 'estado civil',
  'cliente.profissao': 'profissão',
  'cliente.endereco_completo': 'endereço completo',
  'cliente.data_nascimento': 'data de nascimento',
  'cliente.contato': 'telefone/e-mail',
  'rogado.nome': 'nome do rogado',
  'rogado.cpf': 'CPF do rogado',
  'rogado.rg': 'RG do rogado',
  'representante.nome': 'nome do representante legal',
  'representante.cpf': 'CPF do representante',
  'representante.qualidade': 'qualidade do representante (pai/mãe/tutor/curador)',
  'testemunha1.nome': 'testemunha 1',
  'testemunha2.nome': 'testemunha 2',
  'contrato.beneficio': 'benefício/objeto do contrato',
  'escritorio.razao_social': 'razão social do escritório',
  'escritorio.qualificacao_contratada': 'qualificação da contratada (Institucional)',
}

export function rotulosCamposFaltantes(campos: string[]): string[] {
  return campos.map((c) => ROTULOS[c] || c)
}

export function mensagemCamposFaltantes(campos: string[]): string {
  if (!campos.length) return ''
  const rotulos = rotulosCamposFaltantes(campos)
  const lista =
    rotulos.length === 1
      ? rotulos[0]
      : `${rotulos.slice(0, -1).join(', ')} e ${rotulos[rotulos.length - 1]}`
  return `Faltam ${lista}. Quer preencher agora ou gerar com espaço em branco?`
}

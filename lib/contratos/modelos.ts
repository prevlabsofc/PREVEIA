/**
 * Textos-base de Procuração e Contrato de Honorários (variáveis {{snake_case}}).
 * Geração padrão = substituição local, SEM IA.
 * IA só se o usuário preencher "Instruções para a IA" ou clicar em Personalizar com IA.
 */

// REVISÃO JURÍDICA: Fernando
// Procuração PARTICULAR ad judicia et extra — nunca instrumento público.
export const MODELO_PROCURACAO = `
PROCURAÇÃO PARTICULAR AD JUDICIA ET EXTRA

OUTORGANTE: {{nome_cliente}}, {{estado_civil}}, {{profissao}}, portador(a) do CPF nº {{cpf_cliente}}, residente e domiciliado(a) em {{endereco_cliente}}, {{cidade_cliente}}/{{uf_cliente}}, CEP {{cep_cliente}}.

OUTORGADO(A): {{nome_advogado}}, advogado(a), inscrito(a) na OAB/{{oab_uf}} sob o nº {{oab_numero}}, com endereço profissional em {{endereco_escritorio}}, integrante de {{nome_escritorio}}.

Pelo presente instrumento PARTICULAR, o(a) Outorgante nomeia e constitui seu(sua) bastante procurador(a) o(a) Outorgado(a) acima qualificado(a), a quem confere amplos poderes para o foro em geral, com a cláusula ad judicia et extra, podendo propor contra quem de direito as ações competentes e defendê-lo(a) nas contrárias, seguindo umas e outras até final decisão, usando os recursos legais e acompanhando-os, conferindo-lhe, ainda, poderes especiais para:

{{poderes_lista}}

Podendo ainda assinar termos, requerimentos e petições, praticar todos os atos necessários ao bom e fiel cumprimento deste mandato junto ao Instituto Nacional do Seguro Social — INSS e à Justiça Federal, inclusive Juizados Especiais Federais.

O presente mandato refere-se a: {{tipo_acao}}.

{{cidade_escritorio}}/{{uf_escritorio}}, {{data_extenso}}.


_________________________________          _________________________________
{{nome_outorgante_assinatura}}             {{nome_advogado}}
Outorgante                                 OAB/{{oab_uf}} {{oab_numero}}
`.trim()

// REVISÃO JURÍDICA: Fernando
// Honorários de sucumbência pertencem ao advogado (art. 23 EAOAB) e NÃO
// entram na base de cálculo cobrada do cliente.
export const MODELO_CONTRATO_HONORARIOS = `
CONTRATO DE HONORÁRIOS ADVOCATÍCIOS

Pelo presente instrumento particular, de um lado:

CONTRATADO(A): {{nome_advogado}}, advogado(a), inscrito(a) na OAB/{{oab_uf}} sob o nº {{oab_numero}}, CPF nº {{cpf_advogado}}, com endereço profissional em {{endereco_escritorio}}, atuando junto a {{nome_escritorio}}, doravante denominado(a) simplesmente ADVOGADO(A);

e de outro lado:

CONTRATANTE: {{nome_cliente}}, {{estado_civil}}, {{profissao}}, portador(a) do CPF nº {{cpf_cliente}}, residente e domiciliado(a) em {{endereco_cliente}}, {{cidade_cliente}}/{{uf_cliente}}, CEP {{cep_cliente}}, doravante denominado(a) simplesmente CLIENTE;

têm entre si justo e contratado o seguinte:

CLÁUSULA 1ª — DO OBJETO

O(A) Cliente contrata os serviços advocatícios do(a) Advogado(a) para patrocinar a seguinte causa: {{tipo_acao}}.

Descrição dos serviços: {{descricao_servicos}}

CLÁUSULA 2ª — DOS HONORÁRIOS ADVOCATÍCIOS

{{clausula_honorarios}}

CLÁUSULA 2ª-A — DA BASE LEGAL DOS HONORÁRIOS

{{clausula_base_legal_oab}}

CLÁUSULA 3ª — DO PRAZO

{{clausula_prazo}}

CLÁUSULA 4ª — DAS OBRIGAÇÕES DO(A) ADVOGADO(A)

O(A) Advogado(a) prestará os serviços com zelo, ética e diligência, mantendo o(a) Cliente informado(a) sobre o andamento da causa, nos termos do Código de Ética e Disciplina da OAB.

CLÁUSULA 5ª — DAS OBRIGAÇÕES DO(A) CLIENTE

O(A) Cliente fornecerá documentação e informações necessárias, manterá seus dados de contato atualizados e cumprirá as obrigações pecuniárias avençadas.

CLÁUSULA 6ª — DA RESCISÃO

Em caso de rescisão antecipada, serão devidos honorários proporcionais aos serviços efetivamente prestados até a data da comunicação, sem prejuízo de outras verbas legalmente cabíveis.

CLÁUSULA 7ª — DO FORO

Fica eleito o foro de {{comarca}} para dirimir dúvidas oriundas deste contrato.

{{cidade_escritorio}}/{{uf_escritorio}}, {{data_extenso}}.


_________________________________          _________________________________
{{nome_advogado}}                          {{nome_cliente}}
OAB/{{oab_uf}} {{oab_numero}}              CPF {{cpf_cliente}}
`.trim()

export type VariaveisContratoModelo = Record<string, string>

/** Campos do advogado que nunca devem virar `[marcador]` na prévia/documento. */
const VARS_ADV_CRITICAS = new Set(['oab_numero', 'oab_uf', 'cpf_advogado'])

export function preencherModelo(
  template: string,
  vars: VariaveisContratoModelo,
): string {
  return template.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, key: string) => {
    const v = vars[key]
    if (v != null && String(v).trim() !== '') return String(v)
    // Sem dado: string vazia (nunca colchetes crus no documento).
    if (VARS_ADV_CRITICAS.has(key)) return ''
    return `[${key}]`
  })
}

/** True se faltam CPF/OAB do advogado para gerar contrato/procuração. */
export function faltamDadosAdvogadoContrato(vars: {
  cpf_advogado?: string
  oab_numero?: string
  oab_uf?: string
}): string[] {
  const faltando: string[] = []
  if (!String(vars.cpf_advogado || '').replace(/\D/g, '')) faltando.push('CPF')
  if (!String(vars.oab_numero || '').trim()) faltando.push('OAB')
  if (!String(vars.oab_uf || '').trim()) faltando.push('UF da OAB')
  return faltando
}

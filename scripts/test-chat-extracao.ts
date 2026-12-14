/**
 * Extração Seguro-Defeso a partir da mensagem do chat (João Teste 3).
 * Uso: npx tsx scripts/test-chat-extracao.ts
 *
 * Garante: mensagem sobrescreve rascunho/cadastro; campos listados preenchidos;
 * nenhum dado do teste anterior (2024/2025 / quatro parcelas) vaza.
 */

import {
  extrairCamposColadosSeguroDefeso,
  mesclarPrioridadeMensagemSeguroDefeso,
  normalizarBeneficiosAnteriores,
} from '../lib/seguro-defeso/normalizar-campos-chat'
import { prepararGeracaoSeguroDefesoChat } from '../lib/seguro-defeso/preparar-chat'
import { periodosAnterioresInformativos } from '../lib/folha-rosto/valores'

/** Fixture João Teste 3 — mensagem colada no chat. */
export const FIXTURE_JOAO_TESTE_3 = `
Nome: João Teste 3
Gênero: masculino
CPF: 529.982.247-25
RG: 1234567 SSP/PA
Nascimento: 01/01/1980
Estado civil: solteiro
Profissão: pescador artesanal
Endereço completo: Comunidade Ribeirinha Teste, zona rural, Santarém/PA, CEP 68000-000
Subseção judiciária: SANTARÉM – PA
Protocolo: 2025.888888.88
DER: 20/11/2025
Data do indeferimento: 05/01/2026
Data extrato portal: 01/12/2026
Escolaridade: ensino fundamental incompleto
Limitação de leitura: sim
Benefícios anteriores: nenhum
Recurso: não
Notificação orçamentária: não
Território: A mora e vota
Vínculos: nenhum
Provas juntadas: RGP, CEI, REAP 2025, DAEs, CadÚnico, documentação eleitoral
Poderes procuração: com cláusula ad judicia et extra
Destaque honorários: Sim – 30% (art. 22, § 4º, EOAB)
Colônia: Z-20
Ano colônia: 2008
Ano CEI: 2010
Ano RGP: 2012
Ano domicílio eleitoral: 2005
Data certificado MPA: 15/10/2025
Data CadÚnico: 01/03/2015
Data CEI: 10/03/2010
Data RGP: 20/05/2012
Nº RGP: PA-123456
Município / comunidade: Santarém/PA, Comunidade Teste
Data domicílio eleitoral: 01/01/2005
Variante 3.3: A
Variante 3.4: A
Questionário: auxílio de terceiros: sim — esposa ajudou a responder; celular próprio: não; economia familiar; atividades complementares: macaxeira
Auxílio de terceiros: A esposa auxiliou na leitura e no preenchimento das respostas da entrevista.
Respostas desfavoráveis: Administração apontou incompatibilidade sem individualizar o quesito.
Síntese das respostas favoráveis: Respostas afirmativas quanto a contribuições e captura direta.
Teses individualizadas: As respostas, lidas com REAP e DAEs, confirmam a habitualidade da pesca artesanal.

Entrevista:
Pergunta: Qual sua atividade principal?
Resposta: Pesca artesanal desembarcada.
Pergunta: Comercializa o pescado?
Resposta: Sim, o excedente por intermediários.
Pergunta: Mora na comunidade?
Resposta: Sim, há mais de vinte anos.
Pergunta: Recebeu seguro-defeso antes?
Resposta: Não, este é o primeiro pedido.
`.trim()

/** Dados “sujos” do teste anterior que NÃO podem aparecer. */
const RASCUNHO_TESTE_ANTERIOR: Record<string, string> = {
  nome: 'João Teste',
  periodos_beneficios_anteriores: '2022/2023, 2023/2024 e 2024/2025',
  numero_parcelas_ciclo_anterior: '4',
  valor_unitario_ciclo_anterior: 'R$ 1.412,00',
  valor_total_ciclo_anterior: 'R$ 5.648,00',
  entrevista_integral:
    'Pergunta 1: Qual sua atividade?\nResposta: Pesca artesanal.\n\nPergunta 2: Comercializa o pescado?\nResposta: Sim, o excedente.',
  sintese_respostas_favoraveis:
    'Respostas afirmativas quanto a contribuições previdenciárias e captura direta convergem com DAEs e REAP 2025.',
}

const CADASTRO_ANTIGO: Record<string, string> = {
  nome: 'Cliente Cadastro Antigo',
  cpf: '111.111.111-11',
  nascido_a: 'nascida',
  periodos_beneficios_anteriores: '2024/2025',
}

let falhas = 0
function caso(nome: string, fn: () => void) {
  try {
    fn()
    console.log(`✓ ${nome}`)
  } catch (e) {
    falhas += 1
    console.error(`✗ ${nome}`)
    console.error(e instanceof Error ? e.message : e)
  }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

console.log('=== Chat extração Seguro-Defeso — João Teste 3 ===\n')

caso('normalizarBeneficiosAnteriores: nenhum / primeiro pedido', () => {
  assert(normalizarBeneficiosAnteriores('nenhum') === 'nenhum', 'nenhum')
  assert(
    normalizarBeneficiosAnteriores('primeiro pedido') === 'nenhum',
    'primeiro pedido',
  )
  assert(normalizarBeneficiosAnteriores('[]') === 'nenhum', 'array vazio')
  assert(!periodosAnterioresInformativos('nenhum'), 'não informativo')
})

caso('extrai todos os campos da mensagem João Teste 3', () => {
  const x = extrairCamposColadosSeguroDefeso(FIXTURE_JOAO_TESTE_3)
  assert(x.nome === 'João Teste 3', `nome=${x.nome}`)
  assert(x.nascido_a === 'nascido', `genero→nascido_a=${x.nascido_a}`)
  assert(
    x.perfil_escolaridade === 'ensino fundamental incompleto',
    `escolaridade=${x.perfil_escolaridade}`,
  )
  assert(x.periodos_beneficios_anteriores === 'nenhum', 'beneficios→nenhum')
  assert(x.houve_recurso === 'nao', `recurso=${x.houve_recurso}`)
  assert(
    x.tem_notificacao_orcamentaria === 'nao',
    `notif=${x.tem_notificacao_orcamentaria}`,
  )
  assert(x.variante_33 === 'A', `territorio→33=${x.variante_33}`)
  assert(x.variante_34 === 'A', `vinculos→34=${x.variante_34}`)
  assert(x.prova_reap_daes === 'sim', 'prova REAP/DAEs')
  assert(x.prova_rgp === 'sim', 'prova RGP')
  assert(x.prova_cei === 'sim', 'prova CEI')
  assert(
    /ad judicia/i.test(x.poderes_procuracao || ''),
    `poderes=${x.poderes_procuracao}`,
  )
  assert(/30%/.test(x.destaque_contrato || ''), 'destaque honorários')
  assert(x.perfil_compreensao === 'sim', 'limitação→6.3')
  assert(
    /esposa auxiliou/i.test(x.auxilio_terceiros_entrevista || ''),
    'IA4 auxílio',
  )
  assert(
    /Qual sua atividade principal/i.test(x.entrevista_integral || ''),
    'entrevista Q1',
  )
  assert(
    /primeiro pedido/i.test(x.entrevista_integral || ''),
    'entrevista Q4 literal',
  )
  assert(
    (x.entrevista_integral || '').split(/Pergunta:/i).length - 1 >= 4,
    '4 perguntas',
  )
  assert(
    Boolean(x.respostas_desfavoraveis || x.teses_individualizadas),
    'respostas desfavoráveis / IA2',
  )
})

caso('mensagem sobrescreve rascunho e cadastro (sem vazamento 2024/2025)', () => {
  const merged = mesclarPrioridadeMensagemSeguroDefeso({
    mensagem: FIXTURE_JOAO_TESTE_3,
    rascunho: RASCUNHO_TESTE_ANTERIOR,
    cadastro: CADASTRO_ANTIGO,
    form_data: {},
  })
  assert(merged.nome === 'João Teste 3', `nome=${merged.nome}`)
  assert(merged.nascido_a === 'nascido', 'gênero da mensagem')
  assert(merged.periodos_beneficios_anteriores === 'nenhum', 'benefícios')
  assert(!merged.numero_parcelas_ciclo_anterior, 'sem 4 parcelas do rascunho')
  assert(
    !/2024\/2025/.test(JSON.stringify(merged)),
    'não vazou 2024/2025',
  )
  assert(
    !/quatro parcelas|4 parcelas|R\$ 1\.412/i.test(JSON.stringify(merged)),
    'não vazou ciclo anterior',
  )
  assert(
    /Qual sua atividade principal/i.test(merged.entrevista_integral || ''),
    'entrevista da mensagem, não do rascunho',
  )
  assert(
    !/Pergunta 1: Qual sua atividade\?/.test(merged.entrevista_integral || ''),
    'não reaproveitou entrevista antiga',
  )
})

caso('prepararGeracao: benefícios nenhum + faltantes folha se vazios', () => {
  const prep = prepararGeracaoSeguroDefesoChat({
    mensagem: FIXTURE_JOAO_TESTE_3,
    rascunho: RASCUNHO_TESTE_ANTERIOR,
  })
  // Pode faltar sintese/teses se a extração linha-a-linha não pegou tudo —
  // mas benefícios e entrevista devem estar corretos no rascunho/form.
  const form =
    prep.status === 'pronto'
      ? prep.form
      : prep.status === 'parada' || prep.status === 'bloqueio_obrigatorios'
        ? prep.rascunho
        : {}
  assert(form.periodos_beneficios_anteriores === 'nenhum', 'periodos=nenhum')
  assert(form.nome === 'João Teste 3', 'nome JT3')
  assert(!/2024\/2025/.test(JSON.stringify(form)), 'sem vazamento')
  assert(form.prova_reap_daes === 'sim', 'REAP/DAEs marcado')
  assert(form.perfil_escolaridade?.includes('fundamental'), 'escolaridade')
  assert(/ad judicia/i.test(form.poderes_procuracao || ''), 'poderes')
})

caso('campo só no cadastro preenche quando mensagem omite', () => {
  const msg = 'Nome: Novo Cliente\nBenefícios anteriores: nenhum\nDER: 01/01/2025'
  const merged = mesclarPrioridadeMensagemSeguroDefeso({
    mensagem: msg,
    cadastro: { cpf: '529.982.247-25', rg: '999' },
    rascunho: {},
  })
  assert(merged.nome === 'Novo Cliente', 'nome da msg')
  assert(merged.cpf === '529.982.247-25', 'cpf do cadastro')
  assert(merged.periodos_beneficios_anteriores === 'nenhum', 'benefícios msg')
})

if (falhas) {
  console.error(`\n${falhas} falha(s)`)
  process.exit(1)
}
console.log('\nOK — extração chat João Teste 3')

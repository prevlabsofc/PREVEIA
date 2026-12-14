/**
 * Teste rápido: schema tool SD + faltantes.
 * Uso: npx tsx scripts/test-sd-schema-chat.ts
 */
import {
  mensagemClienteValidacaoSd,
  normalizarRecordFormDataToolSd,
  problemasValidacaoSeguroDefeso,
  schemaGerarPeticaoSeguroDefeso,
} from '../lib/seguro-defeso/schema-chat'
import { prepararGeracaoSeguroDefesoChat } from '../lib/seguro-defeso/preparar-chat'
import {
  extrairCamposColadosSeguroDefeso,
  mesclarCamposSeguroDefeso,
  mesclarPrioridadeMensagemSeguroDefeso,
} from '../lib/seguro-defeso/normalizar-campos-chat'

let falhas = 0
function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    falhas += 1
    console.error('✗', msg)
  } else {
    console.log('✓', msg)
  }
}

const ent = [
  { pergunta: 'Q1?', resposta: 'R1' },
  { pergunta: 'Q2?', resposta: 'R2' },
]
const norm = normalizarRecordFormDataToolSd({
  entrevista_integral: ent,
  nome: 'Joao',
})
assert(norm, 'norm não nulo')
assert(
  String(norm!.entrevista_integral).startsWith('Pergunta:'),
  'entrevista lista → texto',
)

const parsed = schemaGerarPeticaoSeguroDefeso.safeParse({
  form_data: {
    entrevista_integral: ent,
    nome: 'Joao',
    perfil_escolaridade: 'ensino fundamental incompleto',
    poderes_procuracao: 'ad judicia',
  },
})
assert(parsed.success, 'zod aceita entrevista em lista')

const prep = prepararGeracaoSeguroDefesoChat({
  form_data: {
    nome: 'Joao',
    cpf: '123.456.789-00',
    nacionalidade: 'brasileiro',
    estado_civil: 'solteiro',
    profissao: 'pescador',
    nascimento: '01/01/1980',
    rg: '123',
    endereco_completo: 'Rua 1',
    subsecao_judiciaria: 'Manaus/AM',
    protocolo: '1',
    der: '01/11/2025',
    data_indeferimento: '10/11/2025',
    data_extrato_portal: '10/11/2025',
    periodos_beneficios_anteriores: 'nenhum',
    colonia: 'Z-1',
    numero_rgp: '1',
    municipio_comunidade: 'Manaus',
    variante_33: 'A',
    variante_34: 'A',
    houve_recurso: 'nao',
    tem_notificacao_orcamentaria: 'nao',
    entrevista_integral: 'P: a\nR: b',
    percentual_honorarios: '30',
  },
})
assert(
  prep.status === 'parada' || prep.status === 'bloqueio_obrigatorios',
  `faltam dados → parada (veio ${prep.status})`,
)
if (prep.status === 'parada' || prep.status === 'bloqueio_obrigatorios') {
  assert(
    prep.faltantes.some((f) => f.campo === 'perfil_escolaridade'),
    'Escolaridade na lista',
  )
  assert(
    prep.faltantes.some((f) => f.campo === 'poderes_procuracao'),
    'Poderes na lista',
  )
  assert(
    prep.faltantes.some((f) => f.label === 'Escolaridade'),
    'rótulo Escolaridade',
  )
  assert(
    prep.faltantes.some((f) => f.label === 'Poderes da procuração'),
    'rótulo Poderes',
  )
  assert(
    prep.faltantes.some((f) => (f.opcoes?.length || 0) > 0),
    'opções do esquema',
  )
  assert(
    prep.mensagem.includes('Responda com esses dados'),
    'frase Responda com esses dados',
  )
}

const problemas = problemasValidacaoSeguroDefeso([
  {
    path: ['form_data', 'entrevista_integral'],
    message: 'Invalid input',
  },
])
const msg = mensagemClienteValidacaoSd(problemas)
assert(!/Invalid input/i.test(msg), 'sem Invalid input')
assert(/Entrevista/i.test(msg), 'rótulo Entrevista na mensagem')
console.log('mensagem validação:', msg)

/** Regressão: endereço NÃO engole perfil/poderes/juízo colados sem linha em branco. */
const BLOCO_JOAO_ENDERECO_CONTAMINADO = `
Nome: João Teste
Profissão: pescador artesanal
Endereço completo: Rua das Palmeiras, 100, Povoado Ribeira, Pinheiro/MA, CEP 65200-000
Perfil de escolaridade (folha de rosto): ensino fundamental incompleto
Poderes conforme procuração (folha de rosto): poderes gerais para o foro em geral
2) JUÍZO E PROCESSO
Subseção judiciária: Pinheiro/MA
`.trim()

const ENDERECO_ESPERADO =
  'Rua das Palmeiras, 100, Povoado Ribeira, Pinheiro/MA, CEP 65200-000'

{
  const x = extrairCamposColadosSeguroDefeso(BLOCO_JOAO_ENDERECO_CONTAMINADO)
  assert(
    x.endereco_completo === ENDERECO_ESPERADO,
    `endereço extraído exatamente (veio: ${JSON.stringify(x.endereco_completo)})`,
  )
  assert(
    x.perfil_escolaridade === 'ensino fundamental incompleto',
    `perfil_escolaridade só na folha (veio: ${JSON.stringify(x.perfil_escolaridade)})`,
  )
  assert(
    /poderes gerais/i.test(x.poderes_procuracao || ''),
    `poderes_procuracao só na folha (veio: ${JSON.stringify(x.poderes_procuracao)})`,
  )
  assert(
    !/perfil de escolaridade|poderes conforme|ju[ií]zo e processo/i.test(
      x.endereco_completo || '',
    ),
    'endereço sem rótulos vizinhos',
  )
}

{
  const sujo = mesclarCamposSeguroDefeso(
    {},
    {
      endereco_completo:
        'Rua das Palmeiras, 100, Povoado Ribeira, Pinheiro/MA, CEP 65200-000\nPerfil de escolaridade (folha de rosto): ensino fundamental incompleto Poderes conforme procuração (folha de rosto): poderes gerais 2) JUÍZO E PROCESSO',
      perfil_escolaridade: 'ensino fundamental incompleto',
      poderes_procuracao: 'poderes gerais',
    },
  )
  assert(
    sujo.endereco_completo === ENDERECO_ESPERADO,
    `mesclar limpa endereço contaminado (veio: ${JSON.stringify(sujo.endereco_completo)})`,
  )
}

{
  const merged = mesclarPrioridadeMensagemSeguroDefeso({
    mensagem: BLOCO_JOAO_ENDERECO_CONTAMINADO,
    form_data: {
      endereco_completo:
        'Rua das Palmeiras, 100, Povoado Ribeira, Pinheiro/MA, CEP 65200-000 Perfil de escolaridade (folha de rosto): ensino fundamental incompleto',
    },
  })
  assert(
    merged.endereco_completo === ENDERECO_ESPERADO,
    `prioridade mensagem endereço limpo (veio: ${JSON.stringify(merged.endereco_completo)})`,
  )
  assert(
    merged.perfil_escolaridade === 'ensino fundamental incompleto',
    'perfil não vai para qualificação/domicílio',
  )
}

if (falhas) {
  console.error(`\n${falhas} falha(s)`)
  process.exit(1)
}
console.log('\nOK')

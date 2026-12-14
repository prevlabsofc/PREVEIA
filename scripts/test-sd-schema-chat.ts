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

if (falhas) {
  console.error(`\n${falhas} falha(s)`)
  process.exit(1)
}
console.log('\nOK')

/**
 * Testes de consistência factual da peça (dados fictícios).
 * Rodar: npx tsx lib/validacao/consistenciaPeca.test.ts
 */

import { alertasConsistenciaPeca } from '@/lib/validacao/consistenciaPeca'

const NOME = 'João Teste'
/** CPF fictício inválido (sequência repetida) — só para teste. */
const CPF_INVALIDO = '000.000.000-00'
/** CPF fictício com dígitos verificadores válidos. */
const CPF_OK = '529.982.247-25'

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

function temId(
  alertas: ReturnType<typeof alertasConsistenciaPeca>,
  id: string,
): boolean {
  return alertas.some((a) => a.id === id)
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

console.log('=== Consistência peça — unitário ===\n')

caso('1) data de nascimento no futuro', () => {
  const alertas = alertasConsistenciaPeca({
    nome: NOME,
    cpf: CPF_OK,
    data_nascimento: '2099-01-15',
  })
  assert(temId(alertas, 'nascimento-futuro'), 'deveria alertar nascimento futuro')
})

caso('2) DER anterior ao nascimento', () => {
  const alertas = alertasConsistenciaPeca({
    nome: NOME,
    cpf: CPF_OK,
    data_nascimento: '1990-05-10',
    data_requerimento: '1985-01-01',
  })
  assert(temId(alertas, 'der-antes-nascimento'), 'deveria alertar DER antes do nascimento')
})

caso('3) fim de período anterior ao início', () => {
  const alertas = alertasConsistenciaPeca({
    nome: NOME,
    cpf: CPF_OK,
    data_nascimento: '1990-05-10',
    periodo_inicio: '2020-01-01',
    periodo_fim: '2018-06-01',
  })
  assert(
    temId(alertas, 'periodo-fim-antes-inicio'),
    'deveria alertar fim antes do início',
  )
})

caso('4) CPF inválido (000.000.000-00)', () => {
  const alertas = alertasConsistenciaPeca({
    nome: NOME,
    cpf: CPF_INVALIDO,
    data_nascimento: '1990-05-10',
  })
  assert(temId(alertas, 'cpf-invalido'), 'deveria alertar CPF inválido')
})

caso('5) campos obrigatórios vazios', () => {
  const alertas = alertasConsistenciaPeca({
    nome: '',
    cpf: '',
    data_nascimento: '',
  })
  assert(temId(alertas, 'obrigatorio-nome'), 'deveria alertar nome vazio')
  assert(temId(alertas, 'obrigatorio-cpf'), 'deveria alertar CPF vazio')
  assert(
    temId(alertas, 'obrigatorio-data_nascimento'),
    'deveria alertar nascimento vazio',
  )
})

caso('6) datas fora de ordem (indeferimento antes da DER)', () => {
  const alertas = alertasConsistenciaPeca({
    nome: NOME,
    cpf: CPF_OK,
    data_nascimento: '1990-05-10',
    data_requerimento: '2024-06-01',
    data_indeferimento: '2024-01-15',
  })
  assert(
    temId(alertas, 'indeferimento-antes-requerimento'),
    'deveria alertar indeferimento antes do requerimento',
  )
})

if (falhas > 0) {
  console.error(`\n${falhas} caso(s) falharam`)
  process.exit(1)
}
console.log('\nTodos os 6 casos passaram.')

/**
 * Testes unitários do motor de regras (passa / barra por regra).
 * Dados fictícios: Maria Teste, João Teste, CPF válidos de teste.
 *
 * Rodar: npx tsx lib/peticoes/regras-elegibilidade.test.ts
 */

import {
  MSG_BLOQUEIO_SEXO_MASCULINO_SM,
  MSG_SEXO_VAZIO_SM,
} from '@/lib/agentes/salario-maternidade-sexo'
import {
  avaliarRegrasElegibilidade,
  podeGerarComRegras,
  REGRAS_ELEGIBILIDADE,
} from '@/lib/peticoes/regras-elegibilidade'

/** CPF com dígitos verificadores válidos (não repetido). */
const CPF_OK = '529.982.247-25'
const CPF_REPETIDO = '111.111.111-11'

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

function temId(
  resultado: ReturnType<typeof avaliarRegrasElegibilidade>,
  id: string,
): boolean {
  return (
    resultado.bloqueios.some((b) => b.id === id) ||
    resultado.avisos.some((a) => a.id === id)
  )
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

console.log('=== Regras elegibilidade — unitário ===\n')
console.log(`Total de regras cadastradas: ${REGRAS_ELEGIBILIDADE.length}\n`)

caso('sm-sexo: passa com feminino', () => {
  const r = avaliarRegrasElegibilidade(
    'salario-maternidade-rural',
    {
      sexo_parte_autora: 'feminino',
      cpf: CPF_OK,
      data_nascimento_crianca: '2024-01-10',
      data_requerimento: '2024-02-01',
      data_indeferimento: '2024-03-01',
      periodo_segurado: 'Desde os 12 anos de idade na roça',
      nome_crianca: 'Maria Teste',
    },
    { sexo: 'feminino', cpf: CPF_OK },
  )
  assert(!temId(r, 'sm-sexo-beneficiaria-feminina'), 'não deveria barrar feminino')
})

caso('sm-sexo: barra masculino', () => {
  const r = avaliarRegrasElegibilidade(
    'salario-maternidade-ci',
    {
      sexo_parte_autora: 'masculino',
      cpf: CPF_OK,
      data_nascimento_crianca: '2024-01-10',
      nome_crianca: 'João Teste',
    },
    { sexo: 'masculino' },
  )
  assert(temId(r, 'sm-sexo-beneficiaria-feminina'), 'deveria barrar masculino')
  assert(
    r.bloqueios.some((b) => b.mensagem === MSG_BLOQUEIO_SEXO_MASCULINO_SM),
    'mensagem SEXO-SM',
  )
  assert(!podeGerarComRegras(r), 'impede gerar')
})

caso('sm-sexo: barra sexo vazio', () => {
  const r = avaliarRegrasElegibilidade(
    'salario-maternidade-clt',
    {
      cpf: CPF_OK,
      data_nascimento_crianca: '2024-06-01',
    },
    null,
  )
  assert(temId(r, 'sm-sexo-beneficiaria-feminina'), 'sexo vazio')
  assert(
    r.bloqueios.some((b) => b.mensagem === MSG_SEXO_VAZIO_SM),
    'msg sexo vazio',
  )
})

caso('cpf-invalido: passa CPF ok', () => {
  const r = avaliarRegrasElegibilidade(
    'apos-idade-urbana',
    { cpf: CPF_OK, nome: 'Maria Teste' },
    null,
  )
  assert(!temId(r, 'cpf-invalido'), 'CPF válido')
})

caso('cpf-invalido: barra repetido', () => {
  const r = avaliarRegrasElegibilidade(
    'apos-idade-urbana',
    { cpf: CPF_REPETIDO, nome: 'João Teste' },
    null,
  )
  assert(temId(r, 'cpf-invalido'), 'CPF repetido')
  assert(r.bloqueios.some((b) => b.id === 'cpf-invalido'), 'é bloqueio')
})

caso('der-futura: barra', () => {
  const futuro = '2099-12-31'
  const r = avaliarRegrasElegibilidade(
    'bpc-idoso',
    { data_requerimento: futuro, cpf: CPF_OK },
    null,
  )
  assert(temId(r, 'der-futura'), 'DER futura')
})

caso('der-futura: passa hoje/passado', () => {
  const r = avaliarRegrasElegibilidade(
    'bpc-idoso',
    { data_requerimento: '2020-01-15', cpf: CPF_OK },
    null,
  )
  assert(!temId(r, 'der-futura'), 'DER passada ok')
})

caso('periodo-fim-antes-inicio: barra', () => {
  const r = avaliarRegrasElegibilidade(
    'apos-idade-rural-mulher',
    {
      periodo_inicio: '2020-01-01',
      periodo_fim: '2019-01-01',
      cpf: CPF_OK,
    },
    null,
  )
  assert(temId(r, 'periodo-fim-antes-inicio'), 'fim < início')
})

caso('periodo-fim-antes-inicio: passa', () => {
  const r = avaliarRegrasElegibilidade(
    'apos-idade-rural-mulher',
    {
      periodo_inicio: '2010-01-01',
      periodo_fim: '2020-01-01',
      cpf: CPF_OK,
    },
    null,
  )
  assert(!temId(r, 'periodo-fim-antes-inicio'), 'período ok')
})

caso('pensao-obito: barra sem data', () => {
  const r = avaliarRegrasElegibilidade(
    'pensao-morte-urbano',
    { nome: 'Maria Teste', cpf: CPF_OK },
    null,
  )
  assert(temId(r, 'pensao-obito-obrigatorio'), 'exige óbito')
})

caso('pensao-obito: passa com data', () => {
  const r = avaliarRegrasElegibilidade(
    'pensao-morte-urbano',
    {
      nome: 'Maria Teste',
      cpf: CPF_OK,
      data_obito: '2023-05-10',
      vinculo_dependente: 'cônjuge',
    },
    null,
  )
  assert(!temId(r, 'pensao-obito-obrigatorio'), 'óbito ok')
})

caso('incapacidade-dii: barra sem DII', () => {
  const r = avaliarRegrasElegibilidade(
    'auxilio-incapacidade',
    { nome: 'João Teste', cpf: CPF_OK },
    null,
  )
  assert(temId(r, 'incapacidade-dii-obrigatoria'), 'exige DII')
})

caso('incapacidade-dii: passa com DII', () => {
  const r = avaliarRegrasElegibilidade(
    'auxilio-incapacidade',
    { nome: 'João Teste', cpf: CPF_OK, dii: '2022-08-01' },
    null,
  )
  assert(!temId(r, 'incapacidade-dii-obrigatoria'), 'DII ok')
})

caso('aviso-idade-bpc-idoso: avisa < 65 (não bloqueia; pede ciência)', () => {
  const r = avaliarRegrasElegibilidade(
    'bpc-idoso',
    {
      cpf: CPF_OK,
      data_nascimento: '1990-01-01',
      data_requerimento: '2024-01-01',
    },
    null,
  )
  assert(temId(r, 'aviso-idade-bpc-idoso'), 'aviso idade')
  assert(
    r.avisos.some((a) => a.id === 'aviso-idade-bpc-idoso'),
    'é aviso',
  )
  assert(
    !r.bloqueios.some((b) => b.id === 'aviso-idade-bpc-idoso'),
    'não é bloqueio',
  )
  assert(!podeGerarComRegras(r, { ignorarAvisos: false }), 'pede ciência')
  assert(podeGerarComRegras(r, { ignorarAvisos: true }), 'gerar mesmo assim')
})

caso('aviso-idade-apos-rural-mulher: passa ≥55', () => {
  const r = avaliarRegrasElegibilidade(
    'apos-idade-rural-mulher',
    {
      cpf: CPF_OK,
      data_nascimento: '1960-01-01',
      data_requerimento: '2024-01-01',
      sexo_parte_autora: 'feminino',
    },
    null,
  )
  assert(!temId(r, 'aviso-idade-apos-rural-mulher'), 'idade ok')
})

caso('email-invalido: barra', () => {
  const r = avaliarRegrasElegibilidade(
    'requerimento-inss',
    { email: 'nao-e-email', cpf: CPF_OK },
    null,
  )
  assert(temId(r, 'email-invalido'), 'email inválido')
})

caso('email-invalido: passa vazio ou válido', () => {
  const vazio = avaliarRegrasElegibilidade('requerimento-inss', { cpf: CPF_OK }, null)
  assert(!temId(vazio, 'email-invalido'), 'vazio ok')
  const ok = avaliarRegrasElegibilidade(
    'requerimento-inss',
    { email: 'maria.teste@exemplo.com', cpf: CPF_OK },
    null,
  )
  assert(!temId(ok, 'email-invalido'), 'válido ok')
})

if (falhas > 0) {
  console.error(`\n${falhas} falha(s)`)
  process.exit(1)
}
console.log('\nTodos os casos passaram.')
process.exit(0)

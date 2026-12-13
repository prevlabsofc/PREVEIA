/**
 * Validação do bloqueio de sexo masculino em salário-maternidade (parto).
 * Rodar: npx tsx lib/agentes/salario-maternidade-sexo.test.ts
 */

import {
  MSG_BLOQUEIO_SEXO_MASCULINO_SM,
  MSG_SEXO_VAZIO_SM,
  SM_PERMITE_MASCULINO_CASOS,
  geracaoSmBloqueadaPorSexo,
  validarSexoBeneficiariaSmParto,
} from '@/lib/agentes/salario-maternidade-sexo'

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

assert(SM_PERMITE_MASCULINO_CASOS.length === 0, 'exceção deve iniciar vazia')

assert(
  validarSexoBeneficiariaSmParto({
    agentType: 'salario-maternidade-rural',
    sexoRaw: 'masculino',
  }) === MSG_BLOQUEIO_SEXO_MASCULINO_SM,
  'masculino bloqueado rural',
)

assert(
  validarSexoBeneficiariaSmParto({
    agentType: 'salario-maternidade-clt',
    sexoRaw: 'm',
  }) === MSG_BLOQUEIO_SEXO_MASCULINO_SM,
  'masculino bloqueado CLT',
)

assert(
  validarSexoBeneficiariaSmParto({
    agentType: 'salario-maternidade-rural',
    sexoRaw: '',
  }) === MSG_SEXO_VAZIO_SM,
  'vazio pede feminino',
)

assert(
  validarSexoBeneficiariaSmParto({
    agentType: 'salario-maternidade-rural',
    sexoRaw: 'feminino',
  }) === null,
  'feminino ok',
)

assert(
  validarSexoBeneficiariaSmParto({
    agentType: 'aposentadoria-rural',
    sexoRaw: 'masculino',
  }) === null,
  'outros agentes ignorados',
)

assert(
  geracaoSmBloqueadaPorSexo({
    agentType: 'salario-maternidade-rural',
    sexoForm: 'feminino',
  }) === false,
  'geração liberada feminino',
)

assert(
  geracaoSmBloqueadaPorSexo({
    agentType: 'salario-maternidade-rural',
    sexoClienteCadastro: 'masculino',
  }),
  'cadastro masculino bloqueia',
)

console.log('salario-maternidade-sexo.test.ts: OK')
/**
 * Teste local das variantes A/B do Seguro-Defeso (sem DB).
 * Uso: npx tsx scripts/test-seguro-defeso-fixtures.ts
 */

import {
  assertCidadeAssinaturaSubsecao,
  assertPedidosHonorariosV3,
  fixtureSeguroDefeso,
  rodarFixturesSeguroDefeso,
} from '../lib/seguro-defeso/fixture-teste'
import { calcularValorCausaDefeso } from '../lib/seguro-defeso/valor-causa'
import { SALARIO_MINIMO_DEFESO_2026 } from '../lib/seguro-defeso/constantes'
import { montarConteudoSeguroDefeso } from '../lib/seguro-defeso/montar-conteudo'

const r = rodarFixturesSeguroDefeso()
const vc = calcularValorCausaDefeso()
console.log('SM constante', SALARIO_MINIMO_DEFESO_2026)
console.log('Valor causa', vc.saldoFmt, vc.saldoExtenso)
console.log('Fixtures ok?', r.ok)
for (const c of r.casos) {
  console.log(
    `- ${c.nome}: vazou=${c.vazouMarcador} capX=${c.temCapX} 6.3=${c.tem63} salto=${c.salto63} refs=${c.refsOk} semRecurso=${c.semRecursoOk} avisos=${c.avisos} vi=[${c.subsVi.join(' | ')}]`,
  )
}

let extrasOk = true

// Pedido p) com percentual vazio → 30% (V3); pontuação n)/o)
const semPct = fixtureSeguroDefeso({})
semPct.percentualHonorariosContratuais = null
const pVazio = assertPedidosHonorariosV3(semPct)
console.log('Pedido p) com % vazio (30% V3)?', pVazio.ok, pVazio.detalhe || '')
if (!pVazio.ok) extrasOk = false

const comPct = fixtureSeguroDefeso({})
comPct.percentualHonorariosContratuais = 25
const pCustom = assertPedidosHonorariosV3(comPct)
console.log('Pedido p) com 25%?', pCustom.ok, pCustom.detalhe || '')
if (!pCustom.ok) extrasOk = false

// Cidade da assinatura = subseção (não escritório)
const cidade = fixtureSeguroDefeso({})
cidade.localEscritorio = 'São Paulo'
cidade.subsecaoJudiciariaUf = 'Santarém/PA'
const cidadeOk = assertCidadeAssinaturaSubsecao(cidade)
console.log('Cidade assinatura = subseção?', cidadeOk.ok, cidadeOk.detalhe || '')
if (!cidadeOk.ok) extrasOk = false

// Data inválida não vaza cru na peça
const dataRuim = fixtureSeguroDefeso({})
dataRuim.nascimento = '15031975'
dataRuim.der = '20/11/202520112025'
const conteudoRuim = montarConteudoSeguroDefeso(dataRuim)
const vazouCru =
  conteudoRuim.qualificacao.includes('15031975') ||
  JSON.stringify(conteudoRuim).includes('202520112025')
const temPendenteNasc = conteudoRuim.qualificacao.includes('[PENDENTE: nascimento]')
const temPendenteDer = conteudoRuim.demonstrativo.meta.some(
  (m) => m.campo === 'DER' && m.valor.includes('[PENDENTE: DER]'),
)
console.log(
  'Data inválida → PENDENTE (sem texto cru)?',
  !vazouCru && temPendenteNasc && temPendenteDer,
)
if (vazouCru || !temPendenteNasc || !temPendenteDer) extrasOk = false

if (!r.ok || !extrasOk) process.exit(1)
console.log('Todos os asserts ok.')

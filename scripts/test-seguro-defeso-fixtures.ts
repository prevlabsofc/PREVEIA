/**
 * Teste local das variantes A/B do Seguro-Defeso (sem DB).
 * Uso: npx tsx scripts/test-seguro-defeso-fixtures.ts
 */

import { rodarFixturesSeguroDefeso } from '../lib/seguro-defeso/fixture-teste'
import { calcularValorCausaDefeso } from '../lib/seguro-defeso/valor-causa'
import { SALARIO_MINIMO_DEFESO_2026 } from '../lib/seguro-defeso/constantes'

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
if (!r.ok) process.exit(1)

/**
 * Regressão local (estrutura) — sem chamar a IA.
 * Valida fixtures + comparador. Para run completo com geração, use /admin → A/B & Regressão.
 *
 * Uso: npx tsx scripts/rodar-regressao-peticao.ts
 */

import {
  CASOS_REGRESSAO_LOCAL,
  casosRegressaoProntosParaRodar,
} from '@/lib/fixtures/regressao-casos'
import {
  compararComEsperado,
  resumirRun,
  TAXA_MINIMA_REGRESSAO,
  type ResultadoCasoRegressao,
} from '@/lib/admin/regressao'
import { FIXTURE_SM_CARENCIA_COM_DOCS } from '@/lib/fixtures/sm-casos-teste'

console.log('=== Regressão petição — checagem estrutural (sem IA) ===\n')
console.log(`Taxa mínima: ${(TAXA_MINIMA_REGRESSAO * 100).toFixed(0)}%`)
console.log(`Casos locais: ${CASOS_REGRESSAO_LOCAL.length}`)

const prontos = casosRegressaoProntosParaRodar(CASOS_REGRESSAO_LOCAL)
console.log(`Prontos para rodar (com entrada+esperado): ${prontos.length}\n`)

const resultados: ResultadoCasoRegressao[] = []

for (const caso of prontos) {
  // Usa fixture estruturada só para REG-SM-001 (carência) como smoke do comparador
  const texto =
    caso.codigo === 'REG-SM-001'
      ? FIXTURE_SM_CARENCIA_COM_DOCS
      : JSON.stringify(caso.entrada) // smoke fraco — espera-se falha parcial até validar Fernando

  const cmp = compararComEsperado(texto, caso.esperado)
  const r: ResultadoCasoRegressao = {
    codigo: caso.codigo,
    titulo: caso.titulo,
    ok: cmp.ok,
    checks: cmp.checks,
    acertos: cmp.acertos,
    total: cmp.total,
    taxa: cmp.taxa,
  }
  resultados.push(r)
  console.log(
    `${r.ok ? '✓' : '✗'} ${r.codigo} — ${r.acertos}/${r.total} (${(r.taxa * 100).toFixed(0)}%)` +
      (caso.validado_por_fernando ? '' : ' [a validar pelo Fernando]'),
  )
  for (const c of cmp.checks.filter((x) => !x.ok)) {
    console.log(`    · falta ${c.tipo}: ${c.esperado}`)
  }
}

const resumo = resumirRun(resultados)
console.log(`\n${resumo.mensagem}`)
console.log(
  `(Este script não gera petição via IA. Rode no /admin para regressão completa.)`,
)

process.exit(resumo.passou ? 0 : 1)

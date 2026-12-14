/**
 * Simula importação do CSV de homologação (sem gravar).
 * Uso:
 *   npx --yes tsx scripts/test-importar-base-juridica-simular.ts [caminho.csv]
 * Esperado (Marple_Carga_Homologacao.csv): 180 lidas, 0 recusadas por tipo, 0 colunas descartadas.
 */

import fs from 'node:fs'
import path from 'node:path'
import { simularImportacao } from '../lib/base-juridica/importar-csv'

const DEFAULTS = [
  path.resolve(
    'C:/Users/User/AppData/Local/Packages/5319275A.51895FA4EA97F_cv1g1gvanyjgm/LocalState/sessions/AE56CF17B6640C25D3CF86115FF4B56B55972C2C/transfers/2026-50/Marple_Carga_Homologacao.csv',
  ),
  path.resolve(process.cwd(), 'data/Marple_Carga_Homologacao.csv'),
  path.resolve(process.cwd(), 'Marple_Carga_Homologacao.csv'),
]

const arg = process.argv[2]
const csvPath =
  arg ||
  DEFAULTS.find((p) => {
    try {
      return fs.existsSync(p)
    } catch {
      return false
    }
  })

if (!csvPath || !fs.existsSync(csvPath)) {
  console.error('CSV não encontrado. Passe o caminho como argumento.')
  process.exit(1)
}

const text = fs.readFileSync(csvPath, 'utf8')
const r = simularImportacao(text)

console.log(
  JSON.stringify(
    {
      arquivo: csvPath,
      linhasLidas: r.linhasLidas,
      importadas: r.importadas,
      recusadas: r.recusadas,
      recusadasPorTipo: r.recusadasPorTipo,
      colunasDescartadas: r.colunasDescartadas,
      porTipo: r.porTipo,
      porStatus: r.porStatus,
    },
    null,
    2,
  ),
)

const ok =
  r.linhasLidas === 180 &&
  r.recusadasPorTipo === 0 &&
  r.colunasDescartadas.length === 0

if (!ok) {
  console.error(
    'FALHA: esperado 180 linhas, 0 recusadas por tipo, 0 colunas descartadas.',
  )
  if (r.recusadas > 0) {
    console.error(
      'Recusas:',
      r.linhas
        .filter((l) => l.resultado === 'recusada')
        .slice(0, 10),
    )
  }
  process.exit(1)
}

console.log('OK: 180 lidas, 0 recusadas por tipo, 0 colunas descartadas.')

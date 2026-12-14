/**
 * Regressão da busca de modelos (/gerar-peca → Fluxos).
 * Uso: npx --yes tsx scripts/test-busca-modelos.ts
 */

import {
  agruparHitsPorGrupo,
  filtrarAgentesCatalogo,
} from '../lib/agentes/busca-catalogo'
import {
  contemTodasPalavras,
  keysPorSinonimoBusca,
  normalizarTextoBusca,
  palavrasBusca,
} from '../lib/busca-texto'

type Caso = {
  query: string
  deveIncluirKey: string | string[]
  nota?: string
}

const CASOS: Caso[] = [
  {
    query: 'seguro defeso',
    deveIncluirKey: 'seguro-defeso-pescador-ribeirinho',
  },
  {
    query: 'seguro-defeso',
    deveIncluirKey: 'seguro-defeso-pescador-ribeirinho',
  },
  {
    query: 'SEGURO DEFESO',
    deveIncluirKey: 'seguro-defeso-pescador-ribeirinho',
  },
  {
    query: 'defeso',
    deveIncluirKey: [
      'seguro-defeso-pescador-ribeirinho',
      'apos-rural-pescador',
    ],
    nota: 'sinônimo defeso',
  },
  {
    query: 'pescador',
    deveIncluirKey: 'seguro-defeso-pescador-ribeirinho',
  },
  {
    query: 'Seguro Desemprego Pescador',
    deveIncluirKey: [
      'seguro-defeso-pescador-ribeirinho',
      'apos-rural-pescador',
    ],
    nota: 'sinônimo seguro desemprego pescador',
  },
  {
    query: 'salario maternidade',
    deveIncluirKey: 'salario-maternidade-rural',
  },
  {
    query: 'licenca maternidade',
    deveIncluirKey: 'salario-maternidade-rural',
    nota: 'sinônimo licença maternidade',
  },
  {
    query: 'aposentadoria rural',
    deveIncluirKey: 'apos-idade-rural-mulher',
  },
]

function assertNorm() {
  const n = normalizarTextoBusca('Seguro-Defeso — Pescador Ribeirinho Rural')
  if (n !== 'seguro defeso pescador ribeirinho rural') {
    throw new Error(`normalizarTextoBusca falhou: "${n}"`)
  }
  const p = palavrasBusca('  seguro   DEFESO ')
  if (p.join('|') !== 'seguro|defeso') {
    throw new Error(`palavrasBusca falhou: ${JSON.stringify(p)}`)
  }
  if (
    !contemTodasPalavras(
      ['Seguro-Defeso — Pescador Ribeirinho Rural'],
      'defeso seguro',
    )
  ) {
    throw new Error('contemTodasPalavras ordem livre falhou')
  }
}

let falhas = 0

try {
  assertNorm()
  console.log('ok: normalizador')
} catch (e) {
  falhas += 1
  console.error(String(e))
}

for (const c of CASOS) {
  const hits = filtrarAgentesCatalogo(c.query)
  const keys = new Set(hits.map((h) => h.agente.key))
  const esperadas = Array.isArray(c.deveIncluirKey)
    ? c.deveIncluirKey
    : [c.deveIncluirKey]
  const ok = esperadas.every((k) => keys.has(k))
  const primeiro = hits[0]?.agente.key
  if (!ok) {
    falhas += 1
    console.error(
      `FALHA: "${c.query}" → keys=[${[...keys].join(', ')}] ` +
        `(esperado incluir ${esperadas.join(', ')})${c.nota ? ` [${c.nota}]` : ''}`,
    )
  } else {
    console.log(
      `ok: "${c.query}" → ${hits.length} hit(s), 1º=${primeiro}` +
        (c.nota ? ` (${c.nota})` : ''),
    )
  }
}

// Ranking: "seguro defeso" deve priorizar o título Seguro-Defeso
{
  const hits = filtrarAgentesCatalogo('seguro defeso')
  const top = hits[0]?.agente.key
  if (top !== 'seguro-defeso-pescador-ribeirinho') {
    falhas += 1
    console.error(`FALHA ranking: 1º="${top}" (esperado seguro-defeso-pescador-ribeirinho)`)
  } else {
    console.log('ok: ranking seguro defeso')
  }
}

// Sinônimos explícitos
{
  const keys = keysPorSinonimoBusca('licenca maternidade')
  if (!keys.includes('salario-maternidade-rural')) {
    falhas += 1
    console.error('FALHA sinônimo licenca maternidade')
  } else {
    console.log('ok: keysPorSinonimoBusca licenca maternidade')
  }
}

// Agrupamento preserva hits
{
  const hits = filtrarAgentesCatalogo('bpc')
  const grupos = agruparHitsPorGrupo(hits)
  const total = grupos.reduce((n, g) => n + g.agentes.length, 0)
  if (total !== hits.length || hits.length < 2) {
    falhas += 1
    console.error(`FALHA agrupar/bpc: hits=${hits.length} agrupados=${total}`)
  } else {
    console.log(`ok: bpc/loas → ${hits.length} fluxos`)
  }
}

if (falhas) {
  console.error(`\n${falhas} falha(s)`)
  process.exit(1)
}
console.log(`\n${CASOS.length} casos + checks ok`)

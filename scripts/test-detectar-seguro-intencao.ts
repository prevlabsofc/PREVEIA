/**
 * Frases de regressão: desambiguação vs. tool-calling Seguro-Defeso.
 * Uso: npx tsx scripts/test-detectar-seguro-intencao.ts
 */

import {
  deveAbrirCardSeguro,
  detectarIntencaoSeguro,
  ehPerguntaExplicativaSeguro,
  pedidoPeticaoIncompleto,
} from '../lib/ia/detectar-seguro'

type Caso = {
  frase: string
  card: boolean
  incompleto?: boolean
  nota?: string
}

const CASOS: Caso[] = [
  {
    frase: 'gerar petição de seguro-defeso',
    card: false,
    nota: 'tool-calling',
  },
  {
    frase: 'preparar petição seguro defeso',
    card: false,
    nota: 'tool-calling',
  },
  {
    frase: 'montar formulário de seguro-defeso',
    card: false,
    nota: 'tool-calling',
  },
  { frase: 'seguro desemprego', card: true, nota: 'solto → desambiguação' },
  {
    frase: 'seguro-defeso',
    card: false,
    nota: 'solto → API / tool',
  },
  {
    frase: 'seguro do pescador para João Teste CPF 000.000.000-00',
    card: false,
    nota: 'tool-calling',
  },
  { frase: 'explique o que é o seguro-defeso', card: false },
  { frase: 'o que é o seguro-defeso?', card: false },
  { frase: 'como funciona o seguro defeso', card: false },
  { frase: 'quais os requisitos do seguro-defeso', card: false },
  { frase: 'prazo do seguro-defeso', card: false },
  { frase: 'me explica o defeso do pescador', card: false },
  { frase: 'qual a decadência do seguro-defeso', card: false },
  { frase: 'prescrição no seguro-defeso', card: false },
  { frase: 'diferença entre seguro-defeso e seguro-desemprego', card: false },
  {
    frase: 'Gere uma petição de',
    card: false,
    incompleto: true,
    nota: 'pedido cortado',
  },
]

let falhas = 0
for (const c of CASOS) {
  const card = deveAbrirCardSeguro(c.frase)
  const incompleto = pedidoPeticaoIncompleto(c.frase)
  const okCard = card === c.card
  const okInc =
    c.incompleto == null ? true : incompleto === Boolean(c.incompleto)
  const ok = okCard && okInc
  const intencao = detectarIntencaoSeguro(c.frase)
  const expl = ehPerguntaExplicativaSeguro(c.frase)
  if (!ok) {
    falhas += 1
    console.error(
      `FALHA: "${c.frase}" → card=${card} (esp ${c.card}) incompleto=${incompleto} (esp ${c.incompleto ?? '—'}) intencao=${intencao.tipo} explicativa=${expl}${c.nota ? ` [${c.nota}]` : ''}`,
    )
  } else {
    console.log(
      `ok: "${c.frase}" → card=${card} incompleto=${incompleto} (${intencao.tipo}${expl ? ', explicativa' : ''})`,
    )
  }
}

if (falhas) {
  console.error(`\n${falhas} falha(s)`)
  process.exit(1)
}
console.log(`\n${CASOS.length} casos ok`)

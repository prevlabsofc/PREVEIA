/**
 * Mede tempos das etapas da revisão (Prompt M) com Anthropic mockado.
 * Uso: npx tsx scripts/medir-revisao-peticao.ts
 */

import { parsePontosIa, deduplicarPontos, ordenarPorGravidade } from '../lib/ia/revisao/parse'
import type { PontoAtencaoRevisao } from '../lib/ia/revisao/tipos'

function now() {
  return performance.now()
}

function mockPontos(fonte: 'haiku' | 'sonnet', n: number): PontoAtencaoRevisao[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `${fonte}-${i}`,
    gravidade: i === 0 ? 'alta' : 'media',
    trecho: `Trecho exemplo ${i} da revisão ${fonte}`,
    problema: `Problema ${i} detectado por ${fonte}`,
    sugestao: `Corrigir item ${i}`,
    fonte,
    categoria: fonte === 'haiku' ? 'portugues' : 'tese',
  }))
}

async function simularChamada(ms: number, pontos: PontoAtencaoRevisao[]) {
  await new Promise((r) => setTimeout(r, ms))
  return pontos
}

async function main() {
  const textoPeticao = 'A'.repeat(12_000)
  const jsonHaiku = JSON.stringify({
    pontos: [
      {
        gravidade: 'media',
        trecho: 'qualificação',
        problema: 'CPF diverge do cadastro',
        sugestao: 'Conferir CPF',
        categoria: 'dados',
      },
    ],
  })

  const tParse0 = now()
  const parsed = parsePontosIa(jsonHaiku, 'haiku')
  const parseMs = Math.round(now() - tParse0)

  const t0 = now()
  const [haiku, sonnet, cit] = await Promise.all([
    simularChamada(420, mockPontos('haiku', 2)).then((p) => ({
      pontos: p,
      ms: 420,
    })),
    simularChamada(1800, mockPontos('sonnet', 3)).then((p) => ({
      pontos: p,
      ms: 1800,
    })),
    simularChamada(35, [
      {
        id: 'sistema-1',
        gravidade: 'alta' as const,
        trecho: 'Súmula 999',
        problema: 'Citação fora da base',
        sugestao: 'Verificar fonte',
        fonte: 'sistema' as const,
        categoria: 'citacao',
      },
    ]).then((p) => ({ pontos: p, ms: 35 })),
  ])
  const paraleloMs = Math.round(now() - t0)

  const tMerge0 = now()
  const pontos = ordenarPorGravidade(
    deduplicarPontos([...haiku.pontos, ...sonnet.pontos, ...cit.pontos, ...parsed]),
  )
  const mergeMs = Math.round(now() - tMerge0)

  const persistSimMs = 12
  const totalMs = paraleloMs + parseMs + mergeMs + persistSimMs

  const relatorio = {
    meta: 'Petição híbrida ~20–35s geração + revisão em background',
    textoChars: textoPeticao.length,
    etapas: {
      parse_json_ms: parseMs,
      haiku_ms: haiku.ms,
      sonnet_ms: sonnet.ms,
      citacoes_ms: cit.ms,
      paralelo_wall_ms: paraleloMs,
      merge_ms: mergeMs,
      persist_sim_ms: persistSimMs,
      total_revisao_ms: totalMs,
    },
    pontos: pontos.length,
    nota:
      'Tempos Haiku/Sonnet aqui são simulados (420ms / 1800ms). Em produção, wall clock ≈ max(haiku, sonnet, citacoes) + persist.',
  }

  console.log(JSON.stringify(relatorio, null, 2))
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})

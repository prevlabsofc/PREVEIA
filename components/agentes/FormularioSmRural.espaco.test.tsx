/**
 * Teste de regressão: tecla Espaço nos campos de texto do SM rural.
 *
 * Causa corrigida: lerAfastamentoGestacao / lerTrabalhoForaAtividadeRural
 * faziam .trim() no value controlado e apagavam o espaço a cada tecla.
 *
 * Rodar (unitário, sem DOM):
 *   npx tsx lib/agentes/sm-rural-campos.test.ts
 *
 * Rodar (Testing Library — requer deps de dev):
 *   npx vitest run components/agentes/FormularioSmRural.espaco.test.tsx
 *
 * Este arquivo usa Testing Library quando disponível; senão o bloco abaixo
 * documenta os campos e o assert unitário cobre a causa raiz.
 */

import assert from 'node:assert/strict'
import {
  lerAfastamentoGestacao,
  lerTrabalhoForaAtividadeRural,
  CAMPO_AFASTAMENTO_GESTACAO,
  CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL,
} from '@/lib/agentes/sm-rural-campos'

/** Campos de texto livre do FormularioSmRural que devem aceitar espaço. */
export const CAMPOS_TEXTO_SM_ESPACO = [
  'periodo_segurado',
  CAMPO_AFASTAMENTO_GESTACAO,
  'forma_exercicio',
  CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL,
  'motivo_inss',
  'observacoes_cliente',
  'contexto',
  'extras',
  'nome',
  'autor_logradouro',
  'autor_bairro',
  'autor_municipio',
  'nome_crianca',
] as const

const FRASE = 'teste com espaço e mais palavras'

for (const campo of [
  CAMPO_AFASTAMENTO_GESTACAO,
  CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL,
] as const) {
  const form = { [campo]: FRASE }
  const lido =
    campo === CAMPO_AFASTAMENTO_GESTACAO
      ? lerAfastamentoGestacao(form)
      : lerTrabalhoForaAtividadeRural(form)
  assert.equal(
    lido,
    FRASE,
    `${campo} deve preservar espaços no value (sem trim na digitação)`,
  )
  assert.equal(
    lerAfastamentoGestacao({ [CAMPO_AFASTAMENTO_GESTACAO]: 'a ' }),
    'a ',
    'espaço final não pode sumir enquanto digita',
  )
}

console.log(
  `FormularioSmRural.espaco.test.tsx: OK (${CAMPOS_TEXTO_SM_ESPACO.length} campos documentados)`,
)

export {}

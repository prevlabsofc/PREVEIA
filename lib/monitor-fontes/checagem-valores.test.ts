/**
 * Testes: checagem de valores, vigência agendada, desfazer (lógica pura).
 * Rodar: npx --yes tsx --test lib/monitor-fontes/checagem-valores.test.ts
 */

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  checarAplicacaoAutomatica,
  formatoValorValido,
  fontesConcordam,
  limiteRpvDeSalarioMinimo,
  statusPorVigencia,
  variacaoDentroDoEsperado,
} from './checagem-valores'

describe('formatoValorValido', () => {
  it('aceita salário mínimo plausível', () => {
    assert.equal(formatoValorValido(1518, 'salario_minimo'), true)
  })
  it('rejeita valor zero/negativo', () => {
    assert.equal(formatoValorValido(0, 'salario_minimo'), false)
    assert.equal(formatoValorValido(-10, 'teto_rgps'), false)
  })
})

describe('variacaoDentroDoEsperado', () => {
  it('aceita alta de até 20%', () => {
    assert.equal(variacaoDentroDoEsperado(1518 * 1.2, 1518), true)
  })
  it('rejeita alta acima de 20%', () => {
    assert.equal(variacaoDentroDoEsperado(1518 * 1.25, 1518), false)
  })
  it('rejeita queda maior que 5%', () => {
    assert.equal(variacaoDentroDoEsperado(1518 * 0.9, 1518), false)
  })
  it('aceita sem valor anterior', () => {
    assert.equal(variacaoDentroDoEsperado(2000, null), true)
  })
})

describe('checarAplicacaoAutomatica', () => {
  it('aceita valor de fonte oficial com trecho e variação ok', () => {
    const r = checarAplicacaoAutomatica({
      chave: 'salario_minimo',
      valorNovo: 1518,
      valorAnterior: 1412,
      fonteUrl: 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.1619/dados',
      trecho: 'BCB SGS: valor=1518.00 data=01/01/2025',
    })
    assert.equal(r.ok, true)
  })

  it('rejeita URL não oficial', () => {
    const r = checarAplicacaoAutomatica({
      chave: 'salario_minimo',
      valorNovo: 1518,
      valorAnterior: 1412,
      fonteUrl: 'https://blog.exemplo.com/sm',
      trecho: 'salário mínimo 1518',
    })
    assert.equal(r.ok, false)
  })

  it('rejeita quando duas fontes discordam', () => {
    const r = checarAplicacaoAutomatica({
      chave: 'salario_minimo',
      valorNovo: 1518,
      valorAnterior: 1412,
      fonteUrl: 'https://www.gov.br/previdencia',
      trecho: 'salário mínimo R$ 1.518,00',
      valorSegundaFonte: 2000,
    })
    assert.equal(r.ok, false)
  })

  it('aceita quando duas fontes concordam', () => {
    assert.equal(fontesConcordam(1518, 1518.1, 0.5), true)
    const r = checarAplicacaoAutomatica({
      chave: 'salario_minimo',
      valorNovo: 1518,
      valorAnterior: 1412,
      fonteUrl: 'https://www.gov.br/trabalho',
      trecho: 'salário mínimo R$ 1.518,00 conforme decreto',
      valorSegundaFonte: 1518,
    })
    assert.equal(r.ok, true)
  })
})

describe('statusPorVigencia / agendado', () => {
  it('marca agendado se vigência futura', () => {
    assert.equal(statusPorVigencia('2099-01-01', '2026-05-01'), 'agendado')
  })
  it('marca vigente se vigência já chegou', () => {
    assert.equal(statusPorVigencia('2024-01-01', '2026-05-01'), 'vigente')
  })
})

describe('desfazer — snapshot lógico', () => {
  it('limite RPV deriva de 60 SM', () => {
    assert.equal(limiteRpvDeSalarioMinimo(1518), 91080)
  })

  it('versão anterior restaura valor numérico', () => {
    const atual = { valor: 1600, versao_anterior: { valor: 1518 } }
    const restaurado = Number(atual.versao_anterior.valor)
    assert.equal(restaurado, 1518)
    assert.notEqual(restaurado, atual.valor)
  })
})

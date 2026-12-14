/**
 * Testes unitários dos cálculos previdenciários.
 * Rodar: npx --yes tsx --test lib/calculos-previdenciarios/calculos.test.ts
 */

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { idadeCompleta, parseDataLocal, diasEntre } from './datas'
import { calcularTempoContribuicao, calcularCarencia } from './vinculos'
import { idadeNaDer, dibAPartirDaDer } from './idade'
import { contarPrazo } from './prazos'
import { mapaDeParametros } from './fonte-regras'

describe('parseDataLocal', () => {
  it('parseia ISO sem deslocar o dia', () => {
    const d = parseDataLocal('2024-03-15')
    assert.ok(d)
    assert.equal(d.getFullYear(), 2024)
    assert.equal(d.getMonth(), 2)
    assert.equal(d.getDate(), 15)
  })

  it('parseia BR', () => {
    const d = parseDataLocal('15/03/2024')
    assert.ok(d)
    assert.equal(d?.getDate(), 15)
  })
})

describe('diasEntre / idade', () => {
  it('conta dias inclusivos', () => {
    const a = parseDataLocal('2024-01-01')!
    const b = parseDataLocal('2024-01-31')!
    assert.equal(diasEntre(a, b, { inclusivo: true }), 31)
  })

  it('idade completa na DER', () => {
    const id = idadeCompleta(
      parseDataLocal('1960-06-10')!,
      parseDataLocal('2025-06-10')!,
    )
    assert.equal(id.anos, 65)
    assert.equal(id.meses, 0)
  })
})

describe('tempo de contribuição e carência', () => {
  it('soma vínculos até a DER', () => {
    const r = calcularTempoContribuicao(
      [
        { inicio: '2020-01-01', fim: '2020-12-31', rotulo: 'A' },
        { inicio: '2021-01-01', fim: '2021-06-30', rotulo: 'B' },
      ],
      '2021-06-30',
    )
    assert.ok(r.dias > 500)
    assert.ok(r.mesesCompletos >= 17)
    assert.equal(r.detalhePorVinculo.length, 2)
  })

  it('corta vínculo aberto na DER', () => {
    const r = calcularTempoContribuicao(
      [{ inicio: '2024-01-01', fim: null }],
      '2024-01-31',
    )
    assert.equal(r.dias, 31)
  })

  it('carência usa meses e exigência da base', () => {
    const c = calcularCarencia(
      [{ inicio: '2020-01-01', fim: '2021-06-30' }],
      '2021-06-30',
      180,
    )
    assert.equal(c.exigida, 180)
    assert.equal(c.suficiente, false)
    assert.ok(c.meses > 0)
  })
})

describe('idadeNaDer / DIB / prazos', () => {
  it('idadeNaDer', () => {
    const id = idadeNaDer('1955-01-01', '2020-01-01')
    assert.ok(id)
    assert.equal(id.anos, 65)
  })

  it('dibAPartirDaDer', () => {
    assert.equal(dibAPartirDaDer('2024-05-20'), '2024-05-20')
  })

  it('contarPrazo marca vencido', () => {
    const p = contarPrazo({
      inicio: '2024-01-01',
      referencia: '2024-02-01',
      prazoDias: 30,
    })
    assert.ok(p)
    assert.equal(p.vencido, true)
  })
})

describe('mapaDeParametros (base_juridica_parametros)', () => {
  it('usa valor_numerico estruturado na vigência e sexo', () => {
    const mapa = mapaDeParametros(
      [
        {
          chave: 'regra.idade.aposentadoria_homem',
          sexo: 'M',
          valor_numerico: 65,
          vigencia_inicio: '2019-11-13',
          vigencia_fim: null,
          status: 'vigente',
        },
        {
          chave: 'regra.idade.aposentadoria_mulher',
          sexo: 'F',
          valor_numerico: 62,
          vigencia_inicio: '2019-11-13',
          vigencia_fim: null,
          status: 'vigente',
        },
        {
          chave: 'regra.carencia.aposentadoria_idade',
          sexo: null,
          valor_numerico: 180,
          vigencia_inicio: '1991-07-25',
          vigencia_fim: null,
          status: 'vigente',
        },
      ],
      { dataCaso: '2024-06-01', sexo: 'M' },
    )
    assert.equal(mapa['regra.idade.aposentadoria_homem'], 65)
    assert.equal(mapa['regra.carencia.aposentadoria_idade'], 180)
    assert.equal(mapa['regra.idade.aposentadoria_mulher'], undefined)
  })
})

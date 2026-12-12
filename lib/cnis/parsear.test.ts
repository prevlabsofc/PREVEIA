/**
 * Testes do parser CNIS (código).
 * Rodar: npx --yes tsx --test lib/cnis/parsear.test.ts
 */

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parsearTextoCnis } from './parsear'
import { cnisParaVinculosCalculo, competenciasComContribuicao } from './para-vinculos'

const SAMPLE = `
CNIS - Cadastro Nacional de Informações Sociais
Nome: MARIA DA SILVA
CPF: 123.456.789-00
NIT: 123.45678.90-1

EMPREGADOR XYZ LTDA 01/01/2015 a 31/12/2018
COMPANHIA ABC S.A. 01/03/2019 a 30/06/2022

Remunerações:
01/2015 1.500,00
02/2015 1.500,00 PEXT
03/2015 800,00 PREC-MENOR-MIN
01/2020 2.200,00
`

describe('parsearTextoCnis', () => {
  it('extrai vínculos e remunerações', () => {
    const r = parsearTextoCnis(SAMPLE)
    assert.ok(r.vinculos.length >= 1)
    assert.ok(r.remuneracoes.length >= 2)
    assert.ok(r.indicadores.some((i) => i.codigo === 'PEXT' || i.codigo === 'PREC-MENOR-MIN'))
  })

  it('converte para VinculoCnis', () => {
    const r = parsearTextoCnis(SAMPLE)
    const vs = cnisParaVinculosCalculo(r.vinculos)
    assert.ok(vs.every((v) => v.inicio))
  })

  it('conta competências distintas', () => {
    const r = parsearTextoCnis(SAMPLE)
    const comps = competenciasComContribuicao(r.remuneracoes)
    assert.ok(comps.length >= 2)
  })
})

/**
 * Testes do seletor de atividade + mapeamento campos → teses.
 * Rodar: npx --yes tsx --test lib/agentes/atividade-segurado-especial.test.ts
 */

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  deduzirAtividadeDeTexto,
  labelAtividadeSegurado,
  migrarModeloLegadoSmRural,
  motivoIndeferimentoEhFaltaDeProva,
  normalizarFormAtividadeSeguradoEspecial,
  resolverCenarioTeseSeguradoEspecial,
  trabalhoForaIndicaVinculoUrbano,
} from '@/lib/agentes/atividade-segurado-especial'
import { motivoIndeferimentoEhCarencia } from '@/lib/peticoes/referencias-legais-sm'

describe('deduzirAtividadeDeTexto', () => {
  it('detecta pesca', () => {
    assert.equal(deduzirAtividadeDeTexto('pescadora artesanal do rio'), 'pescador')
    assert.equal(deduzirAtividadeDeTexto('trabalha na pesca'), 'pescador')
  })
  it('detecta lavoura', () => {
    assert.equal(deduzirAtividadeDeTexto('agricultora na roça'), 'agricultor')
    assert.equal(deduzirAtividadeDeTexto('lavradora'), 'agricultor')
  })
})

describe('labelAtividadeSegurado', () => {
  it('flexiona pelo sexo', () => {
    assert.equal(
      labelAtividadeSegurado('pescador', 'feminino'),
      'Pescadora artesanal',
    )
    assert.equal(labelAtividadeSegurado('agricultor', 'masculino'), 'Agricultor')
  })
})

describe('cenario teses', () => {
  it('carência + agricultor', () => {
    assert.ok(motivoIndeferimentoEhCarencia('falta de carência'))
    const c = resolverCenarioTeseSeguradoEspecial({
      atividade_segurado_especial: 'agricultor',
      motivo_inss: 'Falta de carência',
      trabalho_fora_atividade_rural: 'Não',
    })
    assert.ok(c.blocos.includes('tese_carencia'))
    assert.ok(c.blocos.includes('lavoura'))
    assert.ok(!c.blocos.includes('pesca'))
  })

  it('falta de prova + pescador + vínculo', () => {
    assert.ok(motivoIndeferimentoEhFaltaDeProva('falta de prova material'))
    assert.ok(
      trabalhoForaIndicaVinculoUrbano(
        'Sim, de 2015 a 2018 como auxiliar de loja',
      ),
    )
    const c = resolverCenarioTeseSeguradoEspecial({
      atividade_segurado_especial: 'pescador',
      motivo_inss: 'Insuficiência de prova',
      trabalho_fora_atividade_rural: 'Sim, vínculo urbano antigo',
    })
    assert.ok(c.blocos.includes('tese_falta_prova'))
    assert.ok(c.blocos.includes('vinculo_urbano'))
    assert.ok(c.blocos.includes('pesca'))
  })
})

describe('migracao modelo legado', () => {
  it('pescadora → pescador', () => {
    const m = migrarModeloLegadoSmRural({ _modelo_id: 'sm-pescadora' })
    assert.equal(m?.atividade, 'pescador')
  })
  it('carencia → agricultor + motivo', () => {
    const form = normalizarFormAtividadeSeguradoEspecial({
      _modelo_id: 'sm-rural-carencia',
      sexo_parte_autora: 'feminino',
    })
    assert.equal(form.atividade_segurado_especial, 'agricultor')
    assert.equal(form.profissao, 'Agricultora')
    assert.match(form.motivo_inss || '', /carência/i)
    assert.equal(form._modelo_id, '')
  })
})

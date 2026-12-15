/**
 * Rodar: npx tsx lib/agentes/sm-rural-campos.test.ts
 */
import assert from 'node:assert/strict'
import {
  lerAfastamentoGestacao,
  lerPeriodoAtividadeRural,
  lerTrabalhoForaAtividadeRural,
  normalizarCamposSmRuralLegados,
  resolverHouveRecursoSm,
  temColchetesPendentes,
  validarAfastamentoGestacao,
  validarTrabalhoForaAtividadeRural,
  valoresIniciaisSugestoesSmRural,
} from '@/lib/agentes/sm-rural-campos'
import { formSmTemErros, validarFormularioSm } from '@/lib/validar-form-peticao'

assert.equal(lerAfastamentoGestacao({}), '')
assert.equal(
  lerAfastamentoGestacao({ tempo_trabalho_parto: '  3 anos  ' }),
  '  3 anos  ',
)
assert.equal(
  lerAfastamentoGestacao({ afastamento_gestacao: 'teste com espaço' }),
  'teste com espaço',
)
assert.equal(
  lerAfastamentoGestacao({ afastamento_gestacao: 'teste ' }),
  'teste ',
)
assert.equal(
  lerAfastamentoGestacao({
    afastamento_gestacao: 'a partir de 05/2025',
    tempo_trabalho_parto: 'legado',
  }),
  'a partir de 05/2025',
)
assert.equal(
  lerAfastamentoGestacao({
    afastamento_gestacao: '',
    tempo_trabalho_parto: 'legado',
  }),
  '',
)

assert.equal(
  lerTrabalhoForaAtividadeRural({ local_atividade: 'sítio X' }),
  'sítio X',
)
assert.equal(
  lerTrabalhoForaAtividadeRural({
    trabalho_fora_atividade_rural: 'teste com espaço',
  }),
  'teste com espaço',
)
assert.equal(
  lerTrabalhoForaAtividadeRural({
    trabalho_fora_atividade_rural: 'não',
    local_atividade: 'sítio X',
  }),
  'não',
)

assert.ok(validarAfastamentoGestacao(''))
assert.equal(validarAfastamentoGestacao('sim, maio/2025'), null)
assert.ok(validarTrabalhoForaAtividadeRural(''))
assert.equal(validarTrabalhoForaAtividadeRural('não'), null)

const norm = normalizarCamposSmRuralLegados({
  tempo_trabalho_parto: 'legado A',
  local_atividade: 'legado B',
})
assert.equal(String(norm.afastamento_gestacao), 'legado A')
assert.equal(String(norm.trabalho_fora_atividade_rural), 'legado B')
assert.equal(String(norm.tempo_trabalho_parto), 'legado A')
assert.equal(String(norm.local_atividade), 'legado B')

const baseRural = {
  nome: 'Maria Silva',
  cpf: '529.982.247-25',
  data_nascimento: '1990-01-15',
  estado_civil: 'solteira',
  profession: 'Agricultora',
  sexo_parte_autora: 'feminino',
  autor_logradouro: 'Rua A',
  autor_municipio: 'Bacabal',
  autor_uf: 'MA',
  subsecao_judiciaria: 'Bacabal/MA',
  periodo_segurado: '01/2018 até atualmente',
  nome_crianca: 'João Silva',
  data_nascimento_crianca: '2025-01-10',
  data_requerimento: '2025-02-20',
  data_indeferimento: '2025-03-15',
}

const semNovos = validarFormularioSm(baseRural, {
  rural: true,
  agentType: 'salario-maternidade-rural',
})
assert.ok(semNovos.afastamento_gestacao, 'exige afastamento')
assert.ok(semNovos.trabalho_fora_atividade_rural, 'exige trabalho fora')
assert.ok(formSmTemErros(semNovos))

const comLegado = validarFormularioSm(
  {
    ...baseRural,
    tempo_trabalho_parto: '3 anos',
    local_atividade: 'sítio',
  },
  { rural: true, agentType: 'salario-maternidade-rural' },
)
assert.equal(comLegado.afastamento_gestacao, undefined)
assert.equal(comLegado.trabalho_fora_atividade_rural, undefined)

const comNovos = validarFormularioSm(
  {
    ...baseRural,
    afastamento_gestacao: 'a partir de 05/2025, por orientação médica',
    trabalho_fora_atividade_rural: 'não',
  },
  { rural: true, agentType: 'salario-maternidade-rural' },
)
assert.equal(comNovos.afastamento_gestacao, undefined)
assert.equal(comNovos.trabalho_fora_atividade_rural, undefined)

// Migração periodo_segurado_especial → periodo_segurado
assert.equal(
  lerPeriodoAtividadeRural({ periodo_segurado_especial: '2018 até atualmente' }),
  '2018 até atualmente',
)
const migPeriodo = normalizarCamposSmRuralLegados({
  periodo_segurado_especial: '2018 até atualmente',
})
assert.equal(String(migPeriodo.periodo_segurado), '2018 até atualmente')

const iniciais = valoresIniciaisSugestoesSmRural()
assert.ok(iniciais.periodo_segurado.includes('['))
assert.ok(temColchetesPendentes(iniciais.periodo_segurado))
assert.equal(iniciais['_sugestao_estado:periodo_segurado'], 'intacta')

// Espaço preservado (frase completa do adendo)
assert.equal(
  lerAfastamentoGestacao({
    afastamento_gestacao: 'teste com espaço e mais palavras',
  }),
  'teste com espaço e mais palavras',
)

assert.equal(resolverHouveRecursoSm({}), null)
assert.equal(resolverHouveRecursoSm({ houve_recurso: 'nao' }), false)
assert.equal(resolverHouveRecursoSm({ houve_recurso: 'sim' }), true)
assert.equal(
  resolverHouveRecursoSm({ protocolo_recurso: '12345' }),
  true,
  'protocolo sozinho implica recurso',
)
assert.equal(
  resolverHouveRecursoSm({ data_recurso: '2025-01-10' }),
  true,
  'data do recurso sozinha implica recurso',
)

console.log('sm-rural-campos.test.ts: OK')

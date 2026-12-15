/**
 * Testes de helpers de acesso Marple IA.
 * Rodar: npx --yes tsx --test lib/ia/conversa-acesso.test.ts
 */

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  fatiarMensagens,
  isMissingRelationError,
  isMissingRpcError,
  podeEnviarMensagem,
  podeGerenciarAcessos,
  podeLerConversa,
} from '@/lib/ia/conversa-acesso'

describe('isMissingRelationError', () => {
  it('detecta tabela ausente', () => {
    assert.equal(isMissingRelationError({ code: '42P01', message: 'x' }), true)
    assert.equal(isMissingRelationError({ code: 'PGRST205', message: 'x' }), true)
    assert.equal(
      isMissingRelationError({ message: 'Could not find the table in the schema cache' }),
      true,
    )
  })
  it('não marca erro genérico', () => {
    assert.equal(isMissingRelationError({ code: '42501', message: 'permission' }), false)
    assert.equal(isMissingRelationError(null), false)
  })
})

describe('isMissingRpcError', () => {
  it('detecta função ausente', () => {
    assert.equal(isMissingRpcError({ code: 'PGRST202', message: 'x' }), true)
    assert.equal(
      isMissingRpcError({ message: 'Could not find the function ia_conversa_meu_papel' }),
      true,
    )
  })
})

describe('papeis', () => {
  it('dono e editor enviam; visualizador só lê', () => {
    assert.equal(podeLerConversa('visualizador'), true)
    assert.equal(podeEnviarMensagem('visualizador'), false)
    assert.equal(podeEnviarMensagem('editor'), true)
    assert.equal(podeGerenciarAcessos('dono'), true)
    assert.equal(podeGerenciarAcessos('editor'), false)
  })
})

describe('fatiarMensagens', () => {
  it('últimas N e hasMore', () => {
    const msgs = [1, 2, 3, 4, 5]
    const page = fatiarMensagens(msgs, { limit: 2 })
    assert.deepEqual(page.messages, [4, 5])
    assert.equal(page.startIndex, 3)
    assert.equal(page.hasMore, true)
    assert.equal(page.total, 5)
  })
  it('beforeIndex carrega anteriores', () => {
    const msgs = ['a', 'b', 'c', 'd']
    const page = fatiarMensagens(msgs, { limit: 2, beforeIndex: 2 })
    assert.deepEqual(page.messages, ['a', 'b'])
    assert.equal(page.startIndex, 0)
    assert.equal(page.hasMore, false)
  })
})

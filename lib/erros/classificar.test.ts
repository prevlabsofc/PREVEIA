/**
 * Classificação de erros Marple.
 * Rodar: npx tsx lib/erros/classificar.test.ts
 */

import assert from 'node:assert/strict'
import {
  classificarErroHttp,
  classificarErroRede,
  classificarErroSupabase,
  classificarErroTela,
  classificarTipoErro,
} from '@/lib/erros/classificar'
import { isCodigoErroMarple } from '@/lib/erros/codigo'

const r500 = classificarErroHttp(500, { mensagem: 'boom', rotaApi: '/api/x' })
assert.equal(isCodigoErroMarple(r500.codigo), true)
assert.equal(r500.tipo, 'SRV')
assert.equal(r500.titulo, 'Tivemos um problema no servidor.')

const r401 = classificarErroHttp(401)
assert.equal(r401.tipo, 'AUT')
assert.ok(r401.titulo.includes('sessão'))

const rls = classificarErroSupabase({
  message: 'new row violates row-level security policy',
})
assert.equal(rls.tipo, 'PER')
assert.equal(rls.titulo, 'Você não tem permissão para fazer isso.')

const tmo = classificarErroRede({ mensagem: 'timeout', timeout: true })
assert.equal(tmo.tipo, 'TMO')
assert.equal(tmo.registroAutomatico, true)

const tel = classificarErroTela(new Error('render fail'))
assert.equal(tel.tipo, 'TEL')
assert.equal(tel.titulo, 'Algo deu errado nesta tela.')

assert.equal(
  classificarTipoErro({ mensagem: 'Failed to fetch', offline: true }),
  'NET',
)

console.log('ok — classificar erros Marple')

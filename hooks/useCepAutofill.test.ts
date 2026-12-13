/**
 * Testes do lookup de CEP (ViaCEP → BrasilAPI) e da política de sobrescrita.
 * Rodar: npx --yes tsx --test hooks/useCepAutofill.test.ts
 */

import assert from 'node:assert/strict'
import { afterEach, describe, it, mock } from 'node:test'
import {
  buscarEnderecoPorCep,
  normalizarCepDigitos,
} from '../lib/viacep'

const VIA_A = {
  cep: '01310-100',
  logradouro: 'Avenida Paulista',
  bairro: 'Bela Vista',
  localidade: 'São Paulo',
  uf: 'SP',
}

const VIA_B = {
  cep: '20040-020',
  logradouro: 'Rua da Assembleia',
  bairro: 'Centro',
  localidade: 'Rio de Janeiro',
  uf: 'RJ',
}

const VIA_C = {
  cep: '30130-010',
  logradouro: 'Avenida Afonso Pena',
  bairro: 'Centro',
  localidade: 'Belo Horizonte',
  uf: 'MG',
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response
}

describe('normalizarCepDigitos', () => {
  it('aceita com e sem hífen e cola', () => {
    assert.equal(normalizarCepDigitos('01310-100'), '01310100')
    assert.equal(normalizarCepDigitos('01310100'), '01310100')
    assert.equal(normalizarCepDigitos('01310-100abc'), '01310100')
  })
})

describe('buscarEnderecoPorCep', () => {
  afterEach(() => {
    mock.restoreAll()
  })

  it('preenche via ViaCEP', async () => {
    mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
      const url = String(input)
      assert.match(url, /viacep/)
      return jsonResponse(VIA_A)
    })
    const r = await buscarEnderecoPorCep('01310-100')
    assert.equal(r.ok, true)
    if (!r.ok) return
    assert.equal(r.data.cidade, 'São Paulo')
    assert.equal(r.data.uf, 'SP')
    assert.equal(r.data.logradouro, 'Avenida Paulista')
  })

  it('trata { erro: true } e cai no BrasilAPI', async () => {
    mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('viacep')) return jsonResponse({ erro: true })
      if (url.includes('brasilapi')) {
        return jsonResponse({
          cep: '20040020',
          state: 'RJ',
          city: 'Rio de Janeiro',
          neighborhood: 'Centro',
          street: 'Rua da Assembleia',
        })
      }
      return jsonResponse({}, 404)
    })
    const r = await buscarEnderecoPorCep('20040-020')
    assert.equal(r.ok, true)
    if (!r.ok) return
    assert.equal(r.data.cidade, 'Rio de Janeiro')
    assert.equal(r.data.uf, 'RJ')
  })

  it('CEP inválido / não encontrado sem travar', async () => {
    mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('viacep')) return jsonResponse({ erro: true })
      return jsonResponse({ message: 'CEP not found' }, 404)
    })
    const r = await buscarEnderecoPorCep('00000-000')
    assert.equal(r.ok, false)
    if (r.ok) return
    assert.equal(r.reason, 'not_found')
  })

  it('cancela e ignora resposta atrasada (AbortController)', async () => {
    const ac = new AbortController()
    mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, 200)
        init?.signal?.addEventListener('abort', () => {
          clearTimeout(t)
          reject(new DOMException('Aborted', 'AbortError'))
        })
      })
      return jsonResponse(VIA_A)
    })
    const pending = buscarEnderecoPorCep('01310-100', { signal: ac.signal })
    ac.abort()
    const r = await pending
    assert.equal(r.ok, false)
    if (r.ok) return
    assert.equal(r.reason, 'aborted')
  })
})

describe('política A→B→C (último CEP vence)', () => {
  afterEach(() => {
    mock.restoreAll()
  })

  it('troca rápida A→B→C fica com C', async () => {
    const delays: Record<string, number> = {
      '01310100': 80,
      '20040020': 40,
      '30130010': 10,
    }
    const bodies: Record<string, unknown> = {
      '01310100': VIA_A,
      '20040020': VIA_B,
      '30130010': VIA_C,
    }

    mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const m = url.match(/(\d{8})/)
      const digits = m?.[1] || ''
      const ms = delays[digits] ?? 20
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, ms)
        init?.signal?.addEventListener('abort', () => {
          clearTimeout(t)
          reject(new DOMException('Aborted', 'AbortError'))
        })
      })
      return jsonResponse(bodies[digits] || { erro: true })
    })

    // Simula o hook: cancela anterior, só aplica se requestCep === atual
    let applied: string | null = null
    let requestCep: string | null = null
    const controllers: AbortController[] = []

    async function disparar(cep: string) {
      controllers.forEach((c) => c.abort())
      const ac = new AbortController()
      controllers.push(ac)
      const digits = normalizarCepDigitos(cep)
      requestCep = digits
      const result = await buscarEnderecoPorCep(digits, { signal: ac.signal })
      if (ac.signal.aborted) return
      if (requestCep !== digits) return
      if (result.ok) applied = result.data.cidade
    }

    void disparar('01310-100')
    void disparar('20040-020')
    await disparar('30130-010')

    // Aguarda eventuais atrasados
    await new Promise((r) => setTimeout(r, 120))
    assert.equal(applied, 'Belo Horizonte')
  })

  it('A preenche; B sobrescreve; volta A sobrescreve de novo', async () => {
    mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('01310100')) return jsonResponse(VIA_A)
      if (url.includes('20040020')) return jsonResponse(VIA_B)
      return jsonResponse({ erro: true })
    })

    let lastSuccess: string | null = null
    let cidade = ''

    async function applyIfNew(cep: string) {
      const digits = normalizarCepDigitos(cep)
      if (digits.length !== 8) {
        lastSuccess = null
        return
      }
      if (digits === lastSuccess) return
      const r = await buscarEnderecoPorCep(digits)
      if (!r.ok) return
      lastSuccess = digits
      cidade = r.data.cidade
    }

    await applyIfNew('01310-100')
    assert.equal(cidade, 'São Paulo')
    await applyIfNew('20040-020')
    assert.equal(cidade, 'Rio de Janeiro')
    // incompleto libera
    await applyIfNew('01310')
    await applyIfNew('01310-100')
    assert.equal(cidade, 'São Paulo')
  })

  it('form_data da petição (João Teste) segue o CEP novo no campo endereco', async () => {
    const { formatarEnderecoAutorPeticao } = await import('../lib/formatar-endereco')
    mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('01310100')) return jsonResponse(VIA_A)
      if (url.includes('20040020')) return jsonResponse(VIA_B)
      return jsonResponse({ erro: true })
    })

    let formData: Record<string, string> = {
      nome: 'João Teste',
      cpf: '000.000.000-00',
      autor_numero: '100',
    }

    async function aplicarCep(cep: string) {
      const r = await buscarEnderecoPorCep(cep)
      assert.equal(r.ok, true)
      if (!r.ok) return
      formData = {
        ...formData,
        autor_cep: r.data.cep,
        autor_logradouro: r.data.logradouro,
        autor_bairro: r.data.bairro,
        autor_municipio: r.data.cidade,
        autor_uf: r.data.uf,
      }
      formData.endereco = formatarEnderecoAutorPeticao(formData)
    }

    await aplicarCep('01310-100')
    assert.match(formData.endereco, /São Paulo/i)
    await aplicarCep('20040-020')
    assert.match(formData.endereco, /Rio de Janeiro/i)
    assert.doesNotMatch(formData.endereco, /São Paulo/i)
    assert.equal(formData.autor_cep, '20040-020')
    assert.equal(formData.nome, 'João Teste')
    assert.equal(formData.autor_numero, '100')
  })
})

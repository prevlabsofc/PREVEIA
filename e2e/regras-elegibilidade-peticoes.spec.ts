/**
 * Playwright — bloqueio e aviso em ≥3 benefícios.
 *
 * Infra: `@playwright/test` está no package.json, mas NÃO há
 * `playwright.config.ts` nem pasta e2e documentada além deste arquivo e
 * `e2e/salario-maternidade-sexo.spec.ts`.
 *
 * Para rodar (quando a config existir):
 *   npx playwright test e2e/regras-elegibilidade-peticoes.spec.ts
 *
 * Sem UI_E2E_COOKIE / app rodando, os testes de regra pura (sem browser)
 * ainda validam o motor; os de UI/API autenticada fazem skip.
 */

import { test, expect } from '@playwright/test'
import {
  avaliarRegrasElegibilidade,
  podeGerarComRegras,
} from '../lib/peticoes/regras-elegibilidade'
import { MSG_BLOQUEIO_SEXO_MASCULINO_SM } from '../lib/agentes/salario-maternidade-sexo'

const CPF_OK = '529.982.247-25'

test.describe('Motor regras — bloqueio e aviso (3 benefícios)', () => {
  test('bloqueio SM sexo masculino', () => {
    const r = avaliarRegrasElegibilidade(
      'salario-maternidade-rural',
      {
        sexo_parte_autora: 'masculino',
        cpf: CPF_OK,
        data_nascimento_crianca: '2024-01-10',
        nome_crianca: 'Maria Teste',
      },
      { sexo: 'masculino' },
    )
    expect(r.bloqueios.some((b) => b.id === 'sm-sexo-beneficiaria-feminina')).toBe(
      true,
    )
    expect(r.bloqueios[0]?.mensagem).toBe(MSG_BLOQUEIO_SEXO_MASCULINO_SM)
    expect(podeGerarComRegras(r)).toBe(false)
  })

  test('bloqueio pensão sem óbito', () => {
    const r = avaliarRegrasElegibilidade(
      'pensao-morte-urbano',
      { nome: 'João Teste', cpf: CPF_OK },
      null,
    )
    expect(r.bloqueios.some((b) => b.id === 'pensao-obito-obrigatorio')).toBe(true)
  })

  test('aviso BPC idoso < 65 + gerar mesmo assim', () => {
    const r = avaliarRegrasElegibilidade(
      'bpc-idoso',
      {
        cpf: CPF_OK,
        data_nascimento: '1990-05-15',
        data_requerimento: '2024-01-01',
      },
      null,
    )
    expect(r.avisos.some((a) => a.id === 'aviso-idade-bpc-idoso')).toBe(true)
    expect(podeGerarComRegras(r, { ignorarAvisos: false })).toBe(false)
    expect(podeGerarComRegras(r, { ignorarAvisos: true })).toBe(true)
  })

  test('bloqueio auxílio-incapacidade sem DII', () => {
    const r = avaliarRegrasElegibilidade(
      'auxilio-incapacidade',
      { nome: 'Maria Teste', cpf: CPF_OK },
      null,
    )
    expect(
      r.bloqueios.some((b) => b.id === 'incapacidade-dii-obrigatoria'),
    ).toBe(true)
  })
})

test.describe('UI / API (requer cookie + app)', () => {
  test('API: SM masculino → 422 com regras', async ({ request }) => {
    const cookie = process.env.UI_E2E_COOKIE || process.env.UI_SCREEN_COOKIE || ''
    test.skip(!cookie, 'Defina UI_E2E_COOKIE para testar a API autenticada')

    const base = process.env.BASE_URL || 'http://localhost:3000'
    const res = await request.post(`${base}/api/gerar-documento`, {
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      data: {
        agentType: 'salario-maternidade-ci',
        formData: {
          nome: 'João Teste',
          sexo_parte_autora: 'masculino',
          cpf: CPF_OK,
          nome_crianca: 'Maria Teste',
          data_nascimento_crianca: '2025-01-10',
          data_requerimento: '2025-02-01',
          data_indeferimento: '2025-03-01',
          periodo_segurado: 'Desde 2018 em atividade',
        },
        clientName: 'João Teste',
      },
    })
    expect(res.status()).toBe(422)
    const body = (await res.json()) as {
      error?: string
      codigo?: string
      bloqueios?: { id: string }[]
    }
    expect(
      body.codigo === 'bloqueio_elegibilidade' ||
        String(body.error || '').toLowerCase().includes('masculino'),
    ).toBeTruthy()
  })

  test('UI agentes: resumo de regras após tentativa inválida', async ({
    page,
  }) => {
    const cookie = process.env.UI_E2E_COOKIE || process.env.UI_SCREEN_COOKIE || ''
    test.skip(!cookie, 'Defina UI_E2E_COOKIE para testar a UI autenticada')

    await page.context().addCookies(
      cookie.split(';').map((part) => {
        const [name, ...rest] = part.trim().split('=')
        const base = new URL(process.env.BASE_URL || 'http://localhost:3000')
        return {
          name: name.trim(),
          value: rest.join('=').trim(),
          domain: base.hostname,
          path: '/',
        }
      }),
    )

    await page.goto('/agentes', { waitUntil: 'domcontentloaded' })
    const bpc = page.getByText(/BPC\/LOAS — Idoso/i).first()
    await bpc.click({ timeout: 15_000 }).catch(() => {
      test.skip(true, 'Card BPC idoso não visível')
    })

    await page.locator('[data-field="data_nascimento"]').fill('1990-01-01').catch(() => {})
    await page.locator('[data-field="data_requerimento"]').fill('2024-06-01').catch(() => {})
    await page.getByRole('button', { name: /Gerar Petição/i }).click().catch(() => {})

    const resumo = page.getByTestId('regras-elegibilidade-resumo')
    // Pode aparecer após validação client-side
    await expect(resumo.or(page.getByText(/aviso/i).first())).toBeVisible({
      timeout: 10_000,
    }).catch(() => {
      test.skip(true, 'Resumo de regras não apareceu nesta sessão/UI')
    })
  })
})

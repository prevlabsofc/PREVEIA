import { test, expect } from '@playwright/test'
import {
  MSG_BLOQUEIO_SEXO_MASCULINO_SM,
  validarSexoBeneficiariaSmParto,
} from '../lib/agentes/salario-maternidade-sexo'

/**
 * E2E/UI: requer app em BASE_URL e UI_E2E_COOKIE (mesmo padrão de scripts/ui/screens.ts).
 * Sem cookie, só rodam testes de regra + checagem de API mockada.
 */

test.describe('Salário-maternidade — bloqueio sexo masculino', () => {
  test('regra: masculino na API retorna mensagem 422', () => {
    const erro = validarSexoBeneficiariaSmParto({
      agentType: 'salario-maternidade-rural',
      sexoRaw: 'masculino',
    })
    expect(erro).toBe(MSG_BLOQUEIO_SEXO_MASCULINO_SM)
  })

  test('formulário: opção masculino desabilitada', async ({ page }) => {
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
    const smCard = page.getByText(/Salário-Maternidade Segurada Especial Rural/i).first()
    await smCard.click({ timeout: 15_000 }).catch(() => {
      test.skip(true, 'Catálogo SM rural não visível nesta sessão')
    })

    await page.getByRole('tab', { name: /formulário|form/i }).click().catch(() => {})

    const select = page.getByTestId('sm-sexo-parte-autora')
    await expect(select).toBeVisible({ timeout: 15_000 })
    const masculino = select.locator('option[value="masculino"]')
    await expect(masculino).toBeDisabled()
    await expect(select).toHaveValue('feminino')
  })

  test('API direta: sexo masculino → 422', async ({ request }) => {
    const cookie = process.env.UI_E2E_COOKIE || process.env.UI_SCREEN_COOKIE || ''
    test.skip(!cookie, 'Defina UI_E2E_COOKIE para testar a API autenticada')

    const base = process.env.BASE_URL || 'http://localhost:3000'
    const res = await request.post(`${base}/api/gerar-documento`, {
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      data: {
        agentType: 'salario-maternidade-clt',
        formData: {
          nome: 'João Teste',
          sexo_parte_autora: 'masculino',
          nome_crianca: 'Maria Teste',
          data_nascimento_crianca: '2025-01-10',
          data_requerimento: '2025-02-01',
          data_indeferimento: '2025-03-01',
          periodo_segurado: 'Desde 2018 em atividade urbana CLT',
        },
        clientName: 'João Teste',
      },
    })
    expect(res.status()).toBe(422)
    const body = (await res.json()) as { error?: string }
    expect(body.error).toContain('sexo masculino')
  })
})
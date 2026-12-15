/**
 * E2E: digita "teste com espaço" nos campos de texto do formulário SM.
 * Complementa o assert unitário de lib/agentes/sm-rural-campos.test.ts.
 *
 * Rodar: npx playwright test e2e/sm-formulario-espacos.spec.ts
 * (requer app em http://localhost:3000 e login — skip se sem auth).
 */
import { test, expect } from '@playwright/test'

const FRASE = 'teste com espaço e mais palavras'

const CAMPOS = [
  { label: /Período de atividade rural/i, frase: FRASE },
  { label: /Afastou do trabalho/i, frase: FRASE },
  { label: /Forma de trabalho/i, frase: FRASE },
  { label: /Trabalhou fora/i, frase: FRASE },
  { label: /Motivo do indeferimento/i, frase: FRASE },
  { label: /Histórico pessoal/i, frase: FRASE },
  { label: /Instruções para a petição/i, frase: FRASE },
]

test.describe('SM rural — espaços nos campos de texto', () => {
  test.skip(
    !process.env.E2E_SM_FORM,
    'Defina E2E_SM_FORM=1 e sessão autenticada para rodar',
  )

  test('aceita espaço em cada campo de resposta escrita', async ({ page }) => {
    await page.goto('/agentes')
    await page.getByText(/Salário-Maternidade|Segurada Especial/i).first().click()
    await page.getByRole('tab', { name: /formulário|dados/i }).click().catch(() => {})

    for (const c of CAMPOS) {
      const field = page.getByLabel(c.label).or(page.getByPlaceholder(c.label))
      const el = field.first()
      if (!(await el.count())) continue
      await el.click()
      await el.fill('')
      await el.type(c.frase, { delay: 20 })
      await expect(el).toHaveValue(c.frase)
    }
  })
})

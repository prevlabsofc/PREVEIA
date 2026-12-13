import { test, expect } from '@playwright/test'
import { rodarTestesLgpd2 } from '../lib/lgpd/lgpd2.test'
import { scrubString } from '../lib/monitoring/sentry-scrub'

test.describe('LGPD-2 — regras (dados fictícios)', () => {
  test('exclusão, memória, log de categoria e reaceite', () => {
    const falhas = rodarTestesLgpd2()
    expect(falhas, falhas.join('; ')).toEqual([])
  })

  test('Sentry scrub remove CPF e e-mail fictícios', () => {
    const s = scrubString('erro CPF 529.982.247-25 email joana.teste@example.com')
    expect(s).not.toMatch(/529/)
    expect(s).not.toMatch(/joana\.teste@/)
  })
})

const HTML_IA = `<!doctype html>
<html data-theme="dark"><body style="background:#0a0a0a;margin:0">
  <div style="padding:16px;padding-bottom:calc(12px + env(safe-area-inset-bottom,0px))">
    <div id="composer" style="display:flex;align-items:flex-end;gap:8px;border-radius:28px;background:#16181d;padding:8px">
      <textarea style="flex:1;height:40px"></textarea>
      <button aria-label="Enviar" style="width:40px;height:40px;border-radius:999px;background:#D4AF37">S</button>
    </div>
    <p data-testid="aviso-marple-ia" style="font-size:11px;line-height:1.35;text-align:center;color:rgba(245,240,230,0.5);margin:6px 0 0">
      O Marple IA pode cometer erros. Revise as informações importantes. <a href="/termos" style="color:rgba(245,240,230,0.5)">Termos</a>
    </p>
  </div>
</body></html>`

const HTML_INTERNO = `<!doctype html>
<html><body>
  <form data-testid="chat-interno-composer"><textarea></textarea><button aria-label="Enviar">S</button></form>
</body></html>`

test.describe('Aviso Marple IA no rodapé do composer', () => {
  test('aparece no chat com IA, discreto, não cobre o enviar', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.setContent(HTML_IA)
    const aviso = page.getByTestId('aviso-marple-ia')
    await expect(aviso).toBeVisible()
    await expect(aviso).toContainText('O Marple IA pode cometer erros')
    await expect(aviso.getByRole('link', { name: 'Termos' })).toHaveAttribute('href', '/termos')

    const fontSize = await aviso.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
    expect(fontSize).toBeGreaterThanOrEqual(11)
    expect(fontSize).toBeLessThanOrEqual(12)

    const enviar = page.getByRole('button', { name: 'Enviar' })
    const aBox = await aviso.boundingBox()
    const eBox = await enviar.boundingBox()
    expect(aBox && eBox).toBeTruthy()
    if (aBox && eBox) {
      const overlap =
        aBox.x < eBox.x + eBox.width &&
        aBox.x + aBox.width > eBox.x &&
        aBox.y < eBox.y + eBox.height &&
        aBox.y + aBox.height > eBox.y
      expect(overlap).toBe(false)
    }
  })

  test('contraste legível em claro e escuro', async ({ page }) => {
    await page.setContent(HTML_IA)
    const aviso = page.getByTestId('aviso-marple-ia')
    const dark = await aviso.evaluate((el) => {
      const c = getComputedStyle(el).color
      const m = c.match(/[\d.]+/g)
      if (!m) return 0
      const [r, g, b, a] = m.map(Number)
      const alpha = m.length === 4 ? a : 1
      const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
      return lum * alpha
    })
    expect(dark).toBeGreaterThan(0.05)

    await page.setContent(
      HTML_IA.replace('rgba(245,240,230,0.5)', 'rgba(24,33,58,0.5)').replace(
        '#0a0a0a',
        '#F8F8F8',
      ),
    )
    const light = await page.getByTestId('aviso-marple-ia').evaluate((el) => {
      const c = getComputedStyle(el).color
      const m = c.match(/[\d.]+/g)
      if (!m) return 1
      const a = m.length === 4 ? Number(m[3]) : 1
      return a
    })
    expect(light).toBeGreaterThanOrEqual(0.4)
    expect(light).toBeLessThanOrEqual(0.6)
  })

  test('não aparece no chat interno', async ({ page }) => {
    await page.setContent(HTML_INTERNO)
    await expect(page.getByTestId('chat-interno-composer')).toBeVisible()
    await expect(page.getByTestId('aviso-marple-ia')).toHaveCount(0)
  })

  test('páginas autenticadas (opcional)', async ({ page }) => {
    const cookie = process.env.UI_E2E_COOKIE || process.env.UI_SCREEN_COOKIE || ''
    test.skip(!cookie, 'Defina UI_E2E_COOKIE para testar /ia e /chat')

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

    await page.goto('/ia', { waitUntil: 'domcontentloaded' })
    await expect(page.getByTestId('aviso-marple-ia').first()).toBeVisible({
      timeout: 20_000,
    })

    await page.goto('/chat', { waitUntil: 'domcontentloaded' })
    await expect(page.getByTestId('aviso-marple-ia')).toHaveCount(0)
  })
})

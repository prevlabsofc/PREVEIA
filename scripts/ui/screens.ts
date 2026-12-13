/**
 * Screenshots obrigatórios da TAREFA A.
 *
 * Uso:
 *   npx playwright install chromium webkit
 *   npx tsx scripts/ui/screens.ts
 *
 * Requer app rodando em BASE_URL (default http://localhost:3000).
 * Se houver cookie de sessão em UI_SCREEN_COOKIE, autentica as rotas do dashboard.
 */
import { chromium, webkit, type Browser, type Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.BASE_URL || 'http://localhost:3000'
const OUT = path.resolve(process.cwd(), 'ui-screens')
const COOKIE = process.env.UI_SCREEN_COOKIE || ''

const ROUTES = [
  '/ia',
  '/configuracoes',
  '/dashboard',
  '/institucional',
  '/modelos-prontos',
] as const

const VIEWPORTS = [
  { name: 'iphone-390x844', width: 390, height: 844 },
  { name: 'tablet-768x1024', width: 768, height: 1024 },
  { name: 'laptop-1280x800', width: 1280, height: 800 },
  { name: 'desktop-1440x900', width: 1440, height: 900 },
  { name: 'wide-1920x1080', width: 1920, height: 1080 },
] as const

const BROWSERS: { name: 'chromium' | 'webkit'; launch: () => Promise<Browser> }[] = [
  { name: 'chromium', launch: () => chromium.launch() },
  { name: 'webkit', launch: () => webkit.launch() },
]

function slugRoute(route: string) {
  return route.replace(/^\//, '').replace(/\//g, '_') || 'root'
}

async function preparePage(page: Page) {
  if (COOKIE) {
    const url = new URL(BASE)
    await page.context().addCookies(
      COOKIE.split(';').map((part) => {
        const [name, ...rest] = part.trim().split('=')
        return {
          name: name.trim(),
          value: rest.join('=').trim(),
          domain: url.hostname,
          path: '/',
        }
      }),
    )
  }
}

async function shoot(
  browserName: string,
  browser: Browser,
  viewport: (typeof VIEWPORTS)[number],
  route: string,
) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1,
  })
  const page = await context.newPage()
  await preparePage(page)
  const url = `${BASE}${route}`
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 })
    await page.waitForTimeout(1200)
    const dir = path.join(OUT, browserName, viewport.name)
    fs.mkdirSync(dir, { recursive: true })
    const file = path.join(dir, `${slugRoute(route)}.png`)
    await page.screenshot({ path: file, fullPage: false })
    console.log('ok', file)
  } catch (e) {
    console.error('fail', browserName, viewport.name, route, e)
  } finally {
    await context.close()
  }
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true })
  const notes: string[] = []

  for (const b of BROWSERS) {
    let browser: Browser
    try {
      browser = await b.launch()
    } catch (e) {
      const msg = `Browser ${b.name} indisponível: ${e instanceof Error ? e.message : e}`
      console.error(msg)
      notes.push(msg)
      continue
    }
    try {
      for (const vp of VIEWPORTS) {
        for (const route of ROUTES) {
          await shoot(b.name, browser, vp, route)
        }
      }
    } finally {
      await browser.close()
    }
  }

  const report = path.join(OUT, 'README.txt')
  fs.writeFileSync(
    report,
    [
      `Screens gerados em ${new Date().toISOString()}`,
      `BASE_URL=${BASE}`,
      `Auth cookie: ${COOKIE ? 'sim' : 'não (rotas podem redirecionar para login)'}`,
      ...notes,
      '',
      'Viewports: 390x844, 768x1024, 1280x800, 1440x900, 1920x1080',
      'Browsers: chromium, webkit',
      'Rotas: /ia /configuracoes /dashboard /institucional /modelos-prontos',
    ].join('\n'),
    'utf8',
  )
  console.log('report', report)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})

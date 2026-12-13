/**
 * Screenshots TAREFA D — card Sobre o escritório / edição / fallback Marple.
 *
 * Uso:
 *   npx playwright install chromium
 *   npx tsx scripts/ui/screens-sobre-escritorio.ts
 *
 * Gera em ui-screens/sobre-escritorio/ (desktop + mobile).
 * Não depende de login: usa fixture HTML fiel ao visual dark/dourado.
 */
import { chromium, type Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const OUT = path.resolve(process.cwd(), 'ui-screens', 'sobre-escritorio')

const VIEWPORTS = [
  { name: 'desktop-1440x900', width: 1440, height: 900 },
  { name: 'mobile-390x844', width: 390, height: 844 },
] as const

const CSS = `
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
    background: #050505;
    color: #d1d5db;
    min-height: 100vh;
  }
  .overlay {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    background: rgba(0,0,0,0.75);
    backdrop-filter: blur(12px);
  }
  .card {
    width: 100%;
    max-width: 42rem;
    max-height: 85vh;
    overflow: auto;
    border-radius: 24px;
    padding: 32px;
    background: #0A0A0A;
    border: 1px solid rgba(212,175,55,0.25);
    box-shadow: 0 20px 60px rgba(0,0,0,0.7);
  }
  .row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 24px; gap: 12px; }
  .brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .logo {
    width: 48px; height: 48px; border-radius: 12px; background: #1A1A14;
    display: flex; align-items: center; justify-content: center;
    color: #D4AF37; font-weight: 800; flex-shrink: 0;
  }
  .title { font-size: 1.25rem; font-weight: 900; color: #fff; }
  .slogan { font-size: 12px; color: #F5C518; margin-top: 2px; }
  .gold { color: #F5C518; font-weight: 700; margin: 0 0 8px; }
  .muted { color: #6b7280; font-size: 12px; }
  .chip {
    display: inline-block; font-size: 12px; padding: 4px 10px; border-radius: 999px;
    border: 1px solid rgba(212,175,55,0.35); color: #F5C518; margin: 0 6px 6px 0;
  }
  .accent { color: #D4AF37; }
  .layout-edit {
    display: grid; gap: 20px; padding: 24px; max-width: 1100px; margin: 0 auto;
  }
  @media (min-width: 900px) {
    .layout-edit { grid-template-columns: 1fr 1fr; }
  }
  .panel {
    background: #0A0A0A; border: 1px solid rgba(255,255,255,0.06);
    border-radius: 16px; padding: 20px;
  }
  label { display: block; font-size: 12px; color: #bbb; margin-bottom: 6px; }
  input, textarea {
    width: 100%; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08);
    border-radius: 12px; color: #fff; padding: 12px 14px; font: inherit;
  }
  .btn {
    margin-top: 12px; background: #D4AF37; color: #18213A; border: 0;
    border-radius: 12px; padding: 10px 16px; font-weight: 700;
  }
  .gradient { background: linear-gradient(90deg,#D4AF37,#F5C518); -webkit-background-clip: text; color: transparent; }
`

function htmlCardEscritorio() {
  return `<!doctype html><html><head><meta charset="utf-8"/><style>${CSS}</style></head>
<body><div class="overlay" data-testid="sobre-escritorio-modal">
  <div class="card" data-testid="sobre-escritorio-card">
    <div class="row">
      <div class="brand">
        <div class="logo">S</div>
        <div>
          <div class="title">Silva &amp; Associados</div>
          <div class="slogan">Previdenciário com atenção humana</div>
        </div>
      </div>
      <span class="muted" style="font-size:22px">×</span>
    </div>
    <h3 class="gold">Sobre nós</h3>
    <p>Escritório dedicado ao Direito Previdenciário, com atendimento próximo e peças revisadas por advogados.</p>
    <h3 class="gold" style="margin-top:20px">Áreas de atuação</h3>
    <div><span class="chip">Aposentadoria</span><span class="chip">BPC/LOAS</span><span class="chip">Auxílio-doença</span></div>
    <h3 class="gold" style="margin-top:20px">Contato</h3>
    <p>Telefone: <span class="accent">(98) 99999-0000</span></p>
    <p>E-mail: <span class="accent">contato@silva.adv.br</span></p>
    <p>Rua das Flores, 100 · Centro · São Luís/MA</p>
    <div style="margin-top:16px;border-top:1px solid rgba(255,255,255,0.06);padding-top:12px">
      <span class="muted" style="text-decoration:underline">Sobre o Marple</span>
    </div>
  </div>
</div></body></html>`
}

function htmlMarple() {
  return `<!doctype html><html><head><meta charset="utf-8"/><style>${CSS}</style></head>
<body><div class="overlay" data-testid="sobre-marple-modal">
  <div class="card">
    <div class="row">
      <div class="brand">
        <div class="logo">M</div>
        <div>
          <div class="title"><span class="gradient">Mar</span>ple</div>
          <div class="muted" style="letter-spacing:0.25em;font-size:10px;margin-top:2px">INTELIGÊNCIA JURÍDICA COM IA</div>
        </div>
      </div>
      <span class="muted" style="font-size:22px">×</span>
    </div>
    <p style="color:#fff">O <strong class="accent">Marple</strong> é uma plataforma SaaS de inteligência artificial voltada para advogados especializados em Direito Previdenciário brasileiro.</p>
    <h3 class="gold" style="margin-top:20px">Nossa Missão</h3>
    <p>Democratizar o acesso à tecnologia jurídica de ponta.</p>
    <h3 class="gold" style="margin-top:20px">Contato</h3>
    <p>Suporte: <span class="accent">suporte@marple.com.br</span></p>
  </div>
</div></body></html>`
}

function htmlEdicaoPreview() {
  return `<!doctype html><html><head><meta charset="utf-8"/><style>${CSS}</style></head>
<body style="background:#111">
  <div class="layout-edit" data-testid="sobre-escritorio-section">
    <div class="panel">
      <h3 style="color:#fff;margin:0 0 8px">Sobre o escritório</h3>
      <p class="muted" style="margin-bottom:16px">Aparece ao clicar na logo. Texto puro.</p>
      <label>Slogan (42/80)</label>
      <input value="Previdenciário com atenção humana" readonly />
      <label style="margin-top:12px">Sobre nós (118/1500)</label>
      <textarea rows="4" readonly>Escritório dedicado ao Direito Previdenciário, com atendimento próximo e peças revisadas por advogados.</textarea>
      <label style="margin-top:12px">Áreas (3/8)</label>
      <div><span class="chip">Aposentadoria</span><span class="chip">BPC/LOAS</span><span class="chip">Auxílio-doença</span></div>
      <label style="margin-top:12px"><input type="checkbox" checked /> Exibir ao clicar na logo</label>
      <button class="btn">Salvar Sobre</button>
    </div>
    <div>
      <p class="muted" style="margin:0 0 8px">Pré-visualização</p>
      <div class="card" style="padding:24px;max-height:none" data-testid="sobre-escritorio-card">
        <div class="brand" style="margin-bottom:16px">
          <div class="logo">S</div>
          <div>
            <div class="title">Silva &amp; Associados</div>
            <div class="slogan">Previdenciário com atenção humana</div>
          </div>
        </div>
        <h3 class="gold">Sobre nós</h3>
        <p>Escritório dedicado ao Direito Previdenciário, com atendimento próximo e peças revisadas por advogados.</p>
        <h3 class="gold" style="margin-top:16px">Áreas de atuação</h3>
        <div><span class="chip">Aposentadoria</span><span class="chip">BPC/LOAS</span><span class="chip">Auxílio-doença</span></div>
      </div>
    </div>
  </div>
</body></html>`
}

async function shoot(page: Page, name: string, html: string, vp: (typeof VIEWPORTS)[number]) {
  await page.setViewportSize({ width: vp.width, height: vp.height })
  await page.setContent(html, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(200)
  const dir = path.join(OUT, vp.name)
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `${name}.png`)
  await page.screenshot({ path: file, fullPage: false })
  console.log('ok', file)
  return file
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true })
  // Preferir Chrome do sistema se o binário Playwright da versão do pacote faltar.
  let browser
  try {
    browser = await chromium.launch({ channel: 'chrome' })
  } catch {
    browser = await chromium.launch({
      executablePath:
        process.env.PLAYWRIGHT_CHROME_PATH ||
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    })
  }
  const page = await browser.newPage()
  const files: string[] = []
  try {
    for (const vp of VIEWPORTS) {
      files.push(await shoot(page, 'card-escritorio', htmlCardEscritorio(), vp))
      files.push(await shoot(page, 'fallback-marple', htmlMarple(), vp))
      files.push(await shoot(page, 'edicao-preview', htmlEdicaoPreview(), vp))
    }
    fs.writeFileSync(
      path.join(OUT, 'README.txt'),
      [
        'Screenshots Tarefa D — Sobre o escritório',
        new Date().toISOString(),
        '',
        ...files.map((f) => path.relative(process.cwd(), f)),
        '',
      ].join('\n'),
      'utf8',
    )
  } finally {
    await browser.close()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})

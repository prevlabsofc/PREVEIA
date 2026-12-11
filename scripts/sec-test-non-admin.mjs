/**
 * Cria usuário efêmero (não super-admin) e prova:
 * - APIs admin → 403 (Bearer)
 * - /admin e /escolha → redirect /dashboard (cookie de sessão)
 */
import fs from 'fs'
import { createClient } from '@supabase/supabase-js'
import { randomBytes } from 'crypto'

function env(k) {
  const t = fs.readFileSync('.env.local', 'utf8')
  const m = t.match(new RegExp(`^${k}=(.*)$`, 'm'))
  if (!m) return ''
  return m[1].trim().replace(/^["']|["']$/g, '')
}

const url = env('NEXT_PUBLIC_SUPABASE_URL')
const anon = env('NEXT_PUBLIC_SUPABASE_ANON_KEY')
const base = process.env.TEST_BASE_URL || 'http://localhost:3000'
const ref = new URL(url).hostname.split('.')[0]

if (!url || !anon) {
  console.error('Falta NEXT_PUBLIC_SUPABASE_URL/ANON_KEY')
  process.exit(1)
}

const email = `sec.probe.${Date.now()}@mailinator.com`
const password = `Tmp!${randomBytes(12).toString('base64url')}`
const sb = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } })

function sessionCookie(session) {
  const payload = JSON.stringify({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at,
    expires_in: session.expires_in,
    token_type: session.token_type,
    user: session.user,
  })
  return `sb-${ref}-auth-token=${encodeURIComponent(payload)}`
}

async function main() {
  console.log('signup', email)
  const { data: signed, error: signErr } = await sb.auth.signUp({
    email,
    password,
    options: { data: { full_name: 'Sec Probe NonAdmin' } },
  })
  if (signErr) {
    console.error('SIGNUP_FAIL', signErr.message)
    process.exit(2)
  }

  let session = signed.session
  if (!session) {
    const { data: login, error: loginErr } = await sb.auth.signInWithPassword({ email, password })
    if (loginErr || !login.session) {
      console.error('LOGIN_FAIL', loginErr?.message || 'sem sessão')
      process.exit(3)
    }
    session = login.session
  }

  const token = session.access_token
  const userId = session.user.id
  console.log('session_ok', userId)

  await sb.from('lawyers').upsert(
    {
      id: userId,
      email,
      name: 'Sec Probe NonAdmin',
      role: 'lawyer',
      is_super_admin: false,
      plan: 'trial',
      docs_limit: 5,
      docs_trial_used: 0,
      trial_expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
    },
    { onConflict: 'id' },
  )

  const { data: profile } = await sb
    .from('lawyers')
    .select('role, is_super_admin, office_role')
    .eq('id', userId)
    .maybeSingle()
  console.log('profile', profile)

  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }

  const endpoints = [
    ['GET', '/api/admin/overview'],
    ['GET', '/api/admin/usuarios'],
    ['GET', '/api/admin/dashboard'],
    ['GET', '/api/cron/lembretes-ativacao?dry=1'],
    ['GET', '/api/sync-jurisprudencias'],
    ['PATCH', '/api/admin/usuarios/00000000-0000-0000-0000-000000000001', '{"status":"active"}'],
    ['PATCH', '/api/admin/tickets/00000000-0000-0000-0000-000000000001', '{"status":"closed"}'],
    ['POST', '/api/enviar-email', '{"to":"x@y.com","html":"<b>x</b>","subject":"hack"}'],
  ]

  let fail = 0
  for (const [method, path, body] of endpoints) {
    const res = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body || undefined,
      redirect: 'manual',
    })
    const text = await res.text()
    const ok = res.status === 403
    if (!ok) fail++
    console.log(`${ok ? 'OK' : 'FAIL'} ${method} ${path} -> ${res.status} ${text.slice(0, 100)}`)
  }

  const cookie = sessionCookie(session)
  for (const path of ['/admin', '/escolha']) {
    const res = await fetch(`${base}${path}`, {
      headers: { Cookie: cookie },
      redirect: 'manual',
    })
    const loc = res.headers.get('location') || ''
    // Esperado: redirect para /dashboard (autenticado não-admin)
    const ok =
      (res.status === 307 || res.status === 302 || res.status === 303) &&
      loc.includes('/dashboard')
    if (!ok) fail++
    console.log(`${ok ? 'OK' : 'FAIL'} ROUTE ${path} -> ${res.status} Location=${loc}`)
  }

  for (const path of ['/api/admin/usuarios', '/api/admin/dashboard']) {
    const res = await fetch(`${base}${path}`, {
      headers: { Cookie: cookie },
      redirect: 'manual',
    })
    const text = await res.text()
    const ok = res.status === 403
    if (!ok) fail++
    console.log(`${ok ? 'OK' : 'FAIL'} COOKIE ${path} -> ${res.status} ${text.slice(0, 80)}`)
  }

  // Credenciais para browser (efêmeras)
  console.log('BROWSER_LOGIN_EMAIL', email)
  console.log('BROWSER_LOGIN_PASSWORD', password)

  if (fail) {
    console.error(`FAILURES=${fail}`)
    process.exit(1)
  }
  console.log('ALL_CHECKS_PASSED')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})

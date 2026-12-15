import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const envPath = ['.env.local', '.env.locaL'].map((f) => path.join(root, f)).find((p) => fs.existsSync(p))
if (!envPath) {
  console.log('sem_env')
  process.exit(0)
}

const text = fs.readFileSync(envPath, 'utf8')
function env(key) {
  const m = text.match(new RegExp(`^${key}=(.*)$`, 'm'))
  if (!m) return ''
  return m[1].trim().replace(/^["']|["']$/g, '')
}

const url = env('NEXT_PUBLIC_SUPABASE_URL')
const key = env('SUPABASE_SERVICE_ROLE_KEY') || env('NEXT_PUBLIC_SUPABASE_ANON_KEY')
if (!url || !key) {
  console.log('sem_credenciais')
  process.exit(0)
}

const res = await fetch(`${url}/rest/v1/rascunhos_peca?select=id`, {
  headers: {
    apikey: key,
    Authorization: `Bearer ${key}`,
    Prefer: 'count=exact',
  },
})

const range = res.headers.get('content-range')
if (!res.ok) {
  console.log('status', res.status)
  process.exit(0)
}

const total = range?.includes('/') ? Number(range.split('/')[1]) : null
console.log('rascunhos_peca_total', total ?? 'desconhecido')
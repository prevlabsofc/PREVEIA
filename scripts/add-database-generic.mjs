/**
 * Adiciona <Database> a createBrowserClient / createServerClient / createClient
 * e importa o tipo quando faltar.
 */
import fs from 'fs'
import path from 'path'

const root = path.resolve('C:/Users/User/preveia')
const roots = ['app', 'lib', 'components']

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.next') continue
    const p = path.join(dir, ent.name)
    if (ent.isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(ent.name)) out.push(p)
  }
  return out
}

function ensureImport(src) {
  if (/from ['"]@\/lib\/supabase\/database\.types['"]/.test(src)) return src
  const line = `import type { Database } from '@/lib/supabase/database.types'`
  const lines = src.split('\n')
  let lastImport = -1
  let inImport = false
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]
    if (/^import\b/.test(l)) {
      inImport = true
      lastImport = i
      if (/from\s+['"]/.test(l) || /import\s+['"]/.test(l)) inImport = !l.trim().endsWith('{') && !l.includes('{') || /from\s+['"]/.test(l)
      if (/from\s+['"].+['"]/.test(l)) inImport = false
    } else if (inImport) {
      lastImport = i
      if (/from\s+['"].+['"]/.test(l)) inImport = false
    } else if (lastImport >= 0 && l.trim() === '') {
      break
    } else if (lastImport >= 0 && !inImport) {
      break
    }
  }
  if (lastImport >= 0) {
    lines.splice(lastImport + 1, 0, line)
    return lines.join('\n')
  }
  return `${line}\n${src}`
}

const files = roots.flatMap((r) => walk(path.join(root, r)))
let changed = 0

for (const file of files) {
  const rel = path.relative(root, file).replace(/\\/g, '/')
  if (rel === 'lib/supabase/database.types.ts') continue
  if (rel === 'lib/supabase/client.ts') continue
  if (rel === 'lib/supabase/server.ts') continue
  if (rel === 'lib/supabase/admin.ts') continue
  if (rel === 'lib/supabase/update-session.ts') continue
  if (rel === 'lib/permissions/sessao.ts') continue

  let src = fs.readFileSync(file, 'utf8')
  const orig = src

  let touched = false

  if (/createBrowserClient\s*\(/.test(src) && !/createBrowserClient\s*</.test(src)) {
    src = src.replace(/createBrowserClient\s*\(/g, 'createBrowserClient<Database>(')
    touched = true
  } else if (/createBrowserClient\s*\(/.test(src)) {
    // already has some generics — replace bare ones
    src = src.replace(/createBrowserClient(?!\s*<)\s*\(/g, 'createBrowserClient<Database>(')
    if (src !== orig) touched = true
  }

  if (/createServerClient\s*\(/.test(src)) {
    const next = src.replace(/createServerClient(?!\s*<)\s*\(/g, 'createServerClient<Database>(')
    if (next !== src) {
      src = next
      touched = true
    }
  }

  // createClient from @supabase/supabase-js only
  if (
    /from\s+['"]@supabase\/supabase-js['"]/.test(src) &&
    /createClient\s*\(/.test(src)
  ) {
    // Avoid: createClientComponentClient, createClient(, already typed
    const next = src.replace(
      /(?<!Component)(?<!Admin)(?<!Server)(?<!getBrowser)createClient(?!\s*<)(?!\s*Component)(?!\s*Admin)\s*\(/g,
      'createClient<Database>(',
    )
    // Don't rewrite local function names like createClientComponentClient — lookbehind handles Component
    if (next !== src) {
      src = next
      touched = true
    }
  }

  if (!touched) continue

  src = ensureImport(src)
  if (src !== orig) {
    fs.writeFileSync(file, src)
    changed++
    console.log(rel)
  }
}

console.log('files changed:', changed)

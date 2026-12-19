#!/usr/bin/env node
/**
 * Scan app/, lib/, components/ for Supabase schema usage.
 * Prefer snake_case .from('table') hits; resolve BUCKET_* constants;
 * intersect columns with database.types when available.
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOTS = ['app', 'lib', 'components']
const EXTS = new Set(['.ts', '.tsx', '.js', '.jsx'])
const SKIP = /node_modules|\.next|dist|database\.types\.ts|_scan-|_parse-/

const tables = new Set()
const rpcs = new Set()
const buckets = new Set()
const triggers = new Set()
const indexes = new Set()
/** @type {Map<string, Set<string>>} */
const cols = new Map()

function ensure(t) {
  if (!cols.has(t)) cols.set(t, new Set())
  return cols.get(t)
}

const JS_FALSE_TABLES = new Set([
  'abs', 'ays', 'includes', 'is', 'nvites', 'oles', 'ows', 'rovas', 'simples',
  'string', 'number', 'boolean', 'object', 'array', 'error', 'data', 'count',
  'status', 'message', 'user', 'session', 'file', 'json', 'html', 'pdf', 'csv',
  'blob', 'form', 'event', 'result', 'response', 'request', 'config', 'options',
  'params', 'query', 'value', 'item', 'row', 'rows', 'list', 'map', 'set',
  'date', 'time', 'url', 'path', 'name', 'id', 'meta', 'info', 'log', 'logs',
  'test', 'tests', 'mock', 'stub', 'util', 'utils', 'helper', 'helpers',
  'hook', 'hooks', 'store', 'state', 'props', 'context', 'provider', 'client',
  'server', 'admin', 'api', 'page', 'layout', 'component', 'components', 'lib',
  'app', 'src', 'types', 'type', 'enum', 'schema', 'model', 'models', 'service',
  'services', 'route', 'routes', 'from', 'select', 'insert', 'update', 'delete',
  'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'order', 'limit',
  'filter', 'or', 'not', 'in', 'is', 'and', 'join', 'left', 'right', 'inner',
])

function isSnakeTable(t) {
  if (!t || !/^[a-z][a-z0-9_]*$/.test(t)) return false
  if (JS_FALSE_TABLES.has(t)) return false
  // Prefer real table names: has underscore, plural-ish, or length >= 5
  if (t.includes('_')) return true
  if (t.length >= 5) return true
  return [
    'tasks', 'prazos', 'artigos', 'provas', 'logos', 'offices', 'clients',
    'lawyers', 'payments', 'documents',
  ].includes(t)
}

function addTable(t) {
  if (!t || !isSnakeTable(t)) return
  tables.add(t)
  ensure(t)
}

function addCol(t, c) {
  if (!t || !c) return
  let col = String(c).trim()
  if (!col || col === '*') return
  const alias = col.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*:/)
  if (alias) col = alias[1]
  const dotted = col.match(/\.([a-zA-Z_][a-zA-Z0-9_]*)$/)
  if (dotted) col = dotted[1]
  if (/[()\s!]/.test(col)) return
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(col)) return
  // keep only snake_case / simple id-like cols
  if (!/^[a-z][a-z0-9_]*$/.test(col)) return
  ensure(t).add(col)
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name)
    if (SKIP.test(p)) continue
    if (ent.isDirectory()) walk(p, out)
    else if (EXTS.has(path.extname(ent.name))) out.push(p)
  }
  return out
}

function parseSelectFields(sel, table) {
  const nestedRe = /([a-z][a-z0-9_]*)\s*\(([^)]*)\)/g
  let m
  const nestedSpans = []
  while ((m = nestedRe.exec(sel))) {
    nestedSpans.push([m.index, m.index + m[0].length])
    if (isSnakeTable(m[1])) {
      addTable(m[1])
      for (const part of m[2].split(',')) addCol(m[1], part.trim())
    }
  }
  let cleaned = sel
  for (const [a, b] of nestedSpans.reverse()) cleaned = cleaned.slice(0, a) + cleaned.slice(b)
  for (const part of cleaned.split(',')) addCol(table, part.trim())
}

function extractObjectKeys(block) {
  const keys = []
  const re = /([a-z][a-z0-9_]*)\s*:/g
  let m
  while ((m = re.exec(block))) keys.push(m[1])
  return keys
}

const files = ROOTS.flatMap((r) => walk(r))

// Pass 1: collect bucket constant values
/** @type {Map<string, string>} */
const bucketConsts = new Map()
for (const file of files) {
  const content = fs.readFileSync(file, 'utf8')
  for (const m of content.matchAll(
    /(?:export\s+)?const\s+((?:BUCKET_|[A-Z_]*BUCKET)[A-Z0-9_]*)\s*=\s*['"`]([a-zA-Z0-9_-]+)['"`]/g,
  )) {
    bucketConsts.set(m[1], m[2])
    buckets.add(m[2])
  }
  for (const m of content.matchAll(
    /(?:export\s+)?const\s+([A-Z][A-Z0-9_]*(?:BUCKET|Bucket)[A-Z0-9_]*)\s*=\s*['"`]([a-zA-Z0-9_-]+)['"`]/g,
  )) {
    bucketConsts.set(m[1], m[2])
    buckets.add(m[2])
  }
}

const fromRe = /\.from\(\s*['"`]([a-zA-Z_][a-zA-Z0-9_]*)['"`]\s*\)/g
const fromIdentRe = /\.from\(\s*([A-Z][A-Z0-9_]*)\s*\)/g
const rpcRe = /\.rpc\(\s*['"`]([a-zA-Z_][a-zA-Z0-9_]*)['"`]/g
const storageLitRe = /storage\.from\(\s*['"`]([a-zA-Z_][a-zA-Z0-9_-]*)['"`]\s*\)/g
const storageIdentRe = /storage\.from\(\s*([A-Z][A-Z0-9_]*)\s*\)/g
const eqLikeRe =
  /\.(?:eq|neq|gt|gte|lt|lte|like|ilike|is|in|contains|containedBy|overlaps|order|filter|not)\(\s*['"`]([a-zA-Z_][a-zA-Z0-9_]*)['"`]/g

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8')

  for (const m of content.matchAll(storageLitRe)) buckets.add(m[1])
  for (const m of content.matchAll(storageIdentRe)) {
    const v = bucketConsts.get(m[1])
    if (v) buckets.add(v)
  }
  for (const m of content.matchAll(fromIdentRe)) {
    const v = bucketConsts.get(m[1])
    if (v) buckets.add(v)
  }
  for (const m of content.matchAll(rpcRe)) rpcs.add(m[1])

  for (const m of content.matchAll(/\b([a-z_][a-z0-9_]*_idx)\b/g)) indexes.add(m[1])
  for (const m of content.matchAll(/\b(trg_[a-z0-9_]+)\b/g)) triggers.add(m[1])

  const lines = content.split('\n')
  let ctx = null
  let ctxAge = 0

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    ctxAge++
    if (ctxAge > 80) ctx = null

    fromRe.lastIndex = 0
    let fm
    while ((fm = fromRe.exec(line))) {
      // skip storage.from already handled; if previous token is storage, still ok as bucket
      const before = line.slice(0, fm.index)
      if (/storage\s*$/.test(before) || /\.storage\s*$/.test(before)) {
        buckets.add(fm[1])
        continue
      }
      ctx = fm[1]
      ctxAge = 0
      addTable(ctx)
    }

    // .from(BUCKET_X)
    fromIdentRe.lastIndex = 0
    let fi
    while ((fi = fromIdentRe.exec(line))) {
      const before = line.slice(0, fi.index)
      if (/storage\s*$/.test(before) || /\.storage\s*$/.test(before)) continue
      // not a table
    }

    if (!ctx || !tables.has(ctx)) continue

    if (/\.select\s*\(/.test(line)) {
      const window = lines.slice(i, Math.min(i + 30, lines.length)).join('\n')
      const winSelect = window.match(/\.select\(\s*(['"`])([\s\S]*?)\1\s*\)/)
      if (winSelect) parseSelectFields(winSelect[2], ctx)
    }

    eqLikeRe.lastIndex = 0
    let em
    while ((em = eqLikeRe.exec(line))) addCol(ctx, em[1])

    if (/\.(?:insert|update|upsert)\s*\(/.test(line)) {
      const block = lines.slice(i, Math.min(i + 60, lines.length)).join('\n')
      const brace = block.match(/\.(?:insert|update|upsert)\(\s*(?:\[)?\s*\{([\s\S]*?)\}/)
      if (brace) for (const k of extractObjectKeys(brace[1])) addCol(ctx, k)
      const arr = block.match(/\.(?:insert|upsert)\(\s*\[([\s\S]*?)\]/)
      if (arr) for (const k of extractObjectKeys(arr[1])) addCol(ctx, k)
    }
  }
}

// Load db types for validation / enrichment
let dbTables = new Set()
let dbCols = {}
let dbFuncs = new Set()
try {
  dbTables = new Set(JSON.parse(fs.readFileSync('.tmp_schema_scan/db_tables.json', 'utf8')))
  dbCols = JSON.parse(fs.readFileSync('.tmp_schema_scan/db_columns.json', 'utf8'))
  dbFuncs = new Set(JSON.parse(fs.readFileSync('.tmp_schema_scan/db_funcs.json', 'utf8')))
} catch {
  /* optional */
}

// Keep code-used tables; if in db types, also keep typed columns that code referenced
// Drop columns that are clearly JS noise
const noiseCols = new Set([
  'const', 'let', 'var', 'return', 'await', 'async', 'function', 'import', 'export',
  'true', 'false', 'null', 'undefined', 'headers', 'method', 'body', 'cache', 'next',
  'credentials', 'signal', 'error', 'data', 'count', 'statuscode',
])

for (const [t, set] of cols) {
  for (const c of [...set]) {
    if (noiseCols.has(c)) set.delete(c)
  }
}

// Also add columns from database.types for tables the code uses, IF code selected '*'
// — skip, only code-referenced cols

const columns = []
for (const t of [...tables].sort()) {
  for (const c of [...(cols.get(t) || [])].sort()) {
    columns.push({ table: t, column: c })
  }
}

const result = {
  tables: [...tables].sort(),
  columns,
  rpcs: [...rpcs].sort(),
  buckets: [...buckets].sort(),
  triggers: [...triggers].sort(),
  indexes: [...indexes].sort(),
  dbTablesKnown: [...dbTables].sort(),
  dbFuncsKnown: [...dbFuncs].sort(),
  stats: {
    files: files.length,
    tables: tables.size,
    columns: columns.length,
    rpcs: rpcs.size,
    buckets: buckets.size,
    triggers: triggers.size,
    indexes: indexes.size,
  },
}

fs.mkdirSync('.tmp_schema_scan', { recursive: true })
fs.writeFileSync('.tmp_schema_scan/usage.json', JSON.stringify(result, null, 2))
console.log(JSON.stringify(result.stats, null, 2))
console.log('TABLES (' + result.tables.length + '):', result.tables.join(', '))
console.log('RPCS:', result.rpcs.join(', '))
console.log('BUCKETS:', result.buckets.join(', '))
console.log('INDEXES:', result.indexes.join(', '))
console.log('TRIGGERS:', result.triggers.join(', '))

#!/usr/bin/env node
import fs from 'node:fs'

const t = fs.readFileSync('lib/supabase/database.types.ts', 'utf8')
const tables = new Set()
const funcs = new Set()
const tableCols = {}

const tablesStart = t.indexOf('Tables: {')
const viewsStart = t.indexOf('Views: {', tablesStart)
const funcsStart = t.indexOf('Functions: {')
const enumsStart = t.indexOf('Enums: {', funcsStart > 0 ? funcsStart : 0)

const tablesBody = t.slice(
  tablesStart,
  viewsStart > 0 ? viewsStart : funcsStart > 0 ? funcsStart : t.length,
)

const lines = tablesBody.split('\n')
let current = null
let inRow = false

for (const line of lines) {
  const tm = line.match(/^      ([a-z_][a-z0-9_]*)\s*:\s*\{/)
  if (tm && !inRow) {
    current = tm[1]
    tables.add(current)
    if (!tableCols[current]) tableCols[current] = new Set()
  }
  if (current && /Row:\s*\{/.test(line)) {
    inRow = true
    continue
  }
  if (inRow && current) {
    if (/Insert:\s*\{/.test(line) || /Update:\s*\{/.test(line) || /Relationships:\s*\[/.test(line)) {
      inRow = false
      continue
    }
    const cm = line.match(/^\s+([a-z_][a-z0-9_]*)\s*:/)
    if (cm) tableCols[current].add(cm[1])
  }
}

if (funcsStart > 0) {
  const funcsBody = t.slice(funcsStart, enumsStart > 0 ? enumsStart : t.length)
  for (const m of funcsBody.matchAll(/^      ([a-z_][a-z0-9_]*)\s*:\s*\{/gm)) {
    funcs.add(m[1])
  }
}

const colOut = {}
for (const [k, v] of Object.entries(tableCols)) colOut[k] = [...v].sort()

fs.mkdirSync('.tmp_schema_scan', { recursive: true })
fs.writeFileSync('.tmp_schema_scan/db_tables.json', JSON.stringify([...tables].sort(), null, 2))
fs.writeFileSync('.tmp_schema_scan/db_funcs.json', JSON.stringify([...funcs].sort(), null, 2))
fs.writeFileSync('.tmp_schema_scan/db_columns.json', JSON.stringify(colOut, null, 2))
console.log('tables', tables.size)
console.log('funcs', funcs.size)
console.log([...tables].sort().join(', '))
console.log('---FUNCS---')
console.log([...funcs].sort().join(', '))
console.log('lawyers', tableCols.lawyers?.size, 'clients', tableCols.clients?.size)

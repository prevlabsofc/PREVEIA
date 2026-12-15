/**
 * Lista grupos de documentos duplicados (somente leitura).
 * Uso (na raiz do repo):
 *   node scripts/listar-documentos-duplicados.mjs
 * Carrega .env.local automaticamente (Windows-friendly).
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const envPath = path.join(__dirname, '..', '.env.local')
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const i = t.indexOf('=')
    if (i <= 0) continue
    const k = t.slice(0, i).trim()
    let v = t.slice(i + 1).trim()
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1)
    }
    if (!(k in process.env)) process.env[k] = v
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!url || !serviceKey) {
  console.error('Faltam NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const admin = createClient(url, serviceKey)
const PAGE = 500
const JANELA_MS = 5 * 60 * 1000

function hashConteudo(content) {
  return createHash('sha256').update(String(content || ''), 'utf8').digest('hex')
}

function chaveGrupo(row) {
  const clientId = row.client_id ? String(row.client_id) : ''
  return [
    String(row.lawyer_id || ''),
    String(row.title || ''),
    clientId,
    hashConteudo(row.content),
  ].join('\0')
}

/** @type {Map<string, Array<{ id: string, created_at: string, lawyer_id: string, title: string, client_id: string | null, client_name: string | null, agent_type: string | null, content_hash: string, content_snippet: string }>>} */
const grupos = new Map()

let from = 0
let totalRows = 0

while (true) {
  const { data, error } = await admin
    .from('documents')
    .select(
      'id, lawyer_id, title, client_id, client_name, agent_type, created_at, content',
    )
    .order('created_at', { ascending: true })
    .range(from, from + PAGE - 1)

  if (error) {
    console.error('Erro ao ler documents:', error.message)
    process.exit(1)
  }
  if (!data?.length) break

  for (const row of data) {
    totalRows++
    const content = String(row.content || '')
    const item = {
      id: String(row.id),
      created_at: String(row.created_at || ''),
      lawyer_id: String(row.lawyer_id || ''),
      title: String(row.title || ''),
      client_id: row.client_id ? String(row.client_id) : null,
      client_name: row.client_name ? String(row.client_name) : null,
      agent_type: row.agent_type ? String(row.agent_type) : null,
      content_hash: hashConteudo(content),
      content_snippet: content.slice(0, 200).replace(/\s+/g, ' '),
    }
    const k = chaveGrupo(row)
    if (!grupos.has(k)) grupos.set(k, [])
    grupos.get(k).push(item)
  }

  if (data.length < PAGE) break
  from += PAGE
}

let gruposDuplicados = 0
let excessoTotal = 0

console.log(`Documentos lidos: ${totalRows}\n`)

for (const [, lista] of grupos) {
  if (lista.length < 2) continue
  const ordenados = [...lista].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  )
  const clusters = []
  let atual = [ordenados[0]]
  for (let i = 1; i < ordenados.length; i++) {
    const prev = new Date(ordenados[i - 1].created_at).getTime()
    const cur = new Date(ordenados[i].created_at).getTime()
    if (cur - prev <= JANELA_MS) {
      atual.push(ordenados[i])
    } else {
      if (atual.length >= 2) clusters.push(atual)
      atual = [ordenados[i]]
    }
  }
  if (atual.length >= 2) clusters.push(atual)

  for (const cluster of clusters) {
    gruposDuplicados++
    excessoTotal += cluster.length - 1
    const ref = cluster[0]
    console.log('—'.repeat(60))
    console.log(
      `Grupo (${cluster.length} docs, excesso ${cluster.length - 1})`,
    )
    console.log(`  lawyer_id: ${ref.lawyer_id}`)
    console.log(`  title: ${ref.title}`)
    console.log(`  client_id: ${ref.client_id ?? '(null)'}`)
    console.log(`  content_hash: ${ref.content_hash}`)
    console.log(`  snippet: ${ref.content_snippet}`)
    for (const d of cluster) {
      console.log(
        `    - ${d.id} | ${d.created_at} | agent=${d.agent_type ?? '-'} | client_name=${d.client_name ?? '-'}`,
      )
    }
  }
}

console.log('\n' + '='.repeat(60))
console.log(`Grupos duplicados (janela 5 min): ${gruposDuplicados}`)
console.log(`Linhas em excesso (soma count-1): ${excessoTotal}`)
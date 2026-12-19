#!/usr/bin/env node
/**
 * Build supabase/verificacao/_VERIFICAR_OBJETOS_FALTANDO.sql
 * from .tmp_schema_scan/usage.json ∩ database.types tables.
 */
import fs from 'node:fs'
import path from 'node:path'

const usage = JSON.parse(fs.readFileSync('.tmp_schema_scan/usage.json', 'utf8'))
const dbTables = new Set(JSON.parse(fs.readFileSync('.tmp_schema_scan/db_tables.json', 'utf8')))
const dbCols = JSON.parse(fs.readFileSync('.tmp_schema_scan/db_columns.json', 'utf8'))

// Tables in types that may use open Row (empty cols) — still valid table names
const EXTRA_TABLES = new Set([
  'document_anexos',
  'documento_versoes',
  'documents',
  'modelos_preenchimento',
  'rascunhos_peca',
  'subsecoes_judiciarias',
  'agent_families',
  'agent_document_types',
  'personalizacao',
  'rate_limit_janelas',
  'assinaturas_digitais',
  'conteudo_compras',
])

// Só tabelas confirmadas no database.types OU extras reais usados no código.
// Evita fragmentos de parse (awyer, ffice, etc.).
const tablesFinal = usage.tables
  .filter((t) => dbTables.has(t) || EXTRA_TABLES.has(t))
  .sort()

// Tabelas referenciadas no código mas ausentes dos types — avisar no meta
const codeOnly = usage.tables.filter(
  (t) =>
    !dbTables.has(t) &&
    !EXTRA_TABLES.has(t) &&
    /^[a-z][a-z0-9_]*$/.test(t) &&
    (t.includes('_') || t.length >= 6),
)

const colPairs = usage.columns.filter((c) => tablesFinal.includes(c.table))

// Prefer code-referenced columns; if table has typed cols, drop columns that are
 // obviously not in schema AND look like JS (already filtered). Keep all code cols
 // for verification — missing cols are what we want to find.
const columnsFinal = colPairs
  .filter((c) => {
    const typed = dbCols[c.table]
    if (!typed || typed.length === 0) return true
    // If typed Row exists, still check code-referenced cols (may be newer than types)
    return true
  })
  .sort((a, b) => a.table.localeCompare(b.table) || a.column.localeCompare(b.column))

const rpcs = usage.rpcs.sort()
const buckets = usage.buckets.sort()
const indexes = usage.indexes.filter((i) => i.includes('_') && i.length > 5).sort()
const triggers = usage.triggers.sort()

function sqlStr(s) {
  return "'" + String(s).replace(/'/g, "''") + "'"
}

function valuesRows(rows) {
  if (!rows.length) return 'select null::text as tipo, null::text as nome, null::boolean as existe where false'
  return rows.map((r) => `  (${sqlStr(r.tipo)}, ${sqlStr(r.nome)})`).join(',\n')
}

const tableRows = tablesFinal.map((t) => ({ tipo: 'tabela', nome: t }))
const colRows = columnsFinal.map((c) => ({ tipo: 'coluna', nome: `${c.table}.${c.column}` }))
const rpcRows = rpcs.map((f) => ({ tipo: 'funcao', nome: f }))
const bucketRows = buckets.map((b) => ({ tipo: 'bucket', nome: b }))
const indexRows = indexes.map((i) => ({ tipo: 'indice', nome: i }))
const triggerRows = triggers.map((t) => ({ tipo: 'trigger', nome: t }))

const expected = [...tableRows, ...colRows, ...rpcRows, ...bucketRows, ...indexRows, ...triggerRows]

const sql = `-- =============================================================================
-- VERIFICAÇÃO SOMENTE LEITURA — objetos que o código (app/, lib/, components/) usa
-- Gerado automaticamente. NÃO cria/altera/apaga nada.
--
-- Como usar (SQL Editor do Supabase):
--   1) Cole e execute este arquivo inteiro.
--   2) O resultado final lista APENAS o que está faltando (existe = false).
--   3) Envie o resultado de volta para gerar UMA migration só com os faltantes.
--
-- Contagens esperadas (código):
--   tabelas=${tablesFinal.length}  colunas=${columnsFinal.length}  funcoes=${rpcs.length}
--   buckets=${buckets.length}  indices=${indexes.length}  triggers=${triggers.length}
-- =============================================================================

with esperado(tipo, nome) as (
  values
${valuesRows(expected)}
),
checagem as (
  select
    e.tipo,
    e.nome,
    case e.tipo
      when 'tabela' then exists (
        select 1
          from information_schema.tables t
         where t.table_schema = 'public'
           and t.table_name = e.nome
      )
      when 'coluna' then exists (
        select 1
          from information_schema.columns c
         where c.table_schema = 'public'
           and c.table_name = split_part(e.nome, '.', 1)
           and c.column_name = split_part(e.nome, '.', 2)
      )
      when 'funcao' then exists (
        select 1
          from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public'
           and p.proname = e.nome
      )
      when 'bucket' then exists (
        select 1
          from storage.buckets b
         where b.id = e.nome
      )
      when 'indice' then exists (
        select 1
          from pg_class i
          join pg_namespace n on n.oid = i.relnamespace
         where n.nspname = 'public'
           and i.relkind = 'i'
           and i.relname = e.nome
      )
      when 'trigger' then exists (
        select 1
          from pg_trigger g
          join pg_class c on c.oid = g.tgrelid
          join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public'
           and not g.tgisinternal
           and g.tgname = e.nome
      )
      else false
    end as existe
  from esperado e
  where e.tipo is not null
)
select tipo, nome, existe
  from checagem
 where existe = false
 order by
   case tipo
     when 'tabela' then 1
     when 'coluna' then 2
     when 'funcao' then 3
     when 'bucket' then 4
     when 'indice' then 5
     when 'trigger' then 6
     else 9
   end,
   nome;
`

const outDir = 'supabase/verificacao'
fs.mkdirSync(outDir, { recursive: true })
const outPath = path.join(outDir, '_VERIFICAR_OBJETOS_FALTANDO.sql')
fs.writeFileSync(outPath, sql)

const meta = {
  tables: tablesFinal,
  columns: columnsFinal,
  rpcs,
  buckets,
  indexes,
  triggers,
  code_only_candidates: codeOnly.sort(),
  counts: {
    tables: tablesFinal.length,
    columns: columnsFinal.length,
    rpcs: rpcs.length,
    buckets: buckets.length,
    indexes: indexes.length,
    triggers: triggers.length,
    total_expected: expected.length,
  },
}
fs.writeFileSync('.tmp_schema_scan/verificacao_meta.json', JSON.stringify(meta, null, 2))

console.log('Wrote', outPath)
console.log(JSON.stringify(meta.counts, null, 2))
console.log('tables:', tablesFinal.length, tablesFinal.slice(0, 20).join(', '), '...')
console.log('code_only_candidates:', codeOnly.sort().join(', '))

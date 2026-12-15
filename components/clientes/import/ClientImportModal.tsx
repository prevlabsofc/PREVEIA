'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createBrowserClient } from '@supabase/ssr'
import { Loader2, Upload, X } from 'lucide-react'
import { ClientImportMapping } from '@/components/clientes/import/ClientImportMapping'
import {
  ClientImportPreview,
  ClientImportResumo,
} from '@/components/clientes/import/ClientImportPreview'
import { aplicarMapeamento, parseListaTextoLivre, parsePlanilhaTexto } from '@/lib/clientes-import/parse'
import { enriquecerCeps, validarLinhaImport, validarLinhasImport } from '@/lib/clientes-import/validate'
import type {
  LinhaImportCliente,
  MapeamentoColunas,
  ResultadoImportacao,
} from '@/lib/clientes-import/tipos'
import { cpfDigitos } from '@/lib/clientes-cpf'
import { buscarClientePorCpfNoEscritorio } from '@/lib/clientes-mesclar'
import { ACCEPT_ATTR } from '@/lib/anexos/types'
import * as XLSX from 'xlsx'
import type { Database } from '@/lib/supabase/database.types'

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type Props = {
  open: boolean
  onClose: () => void
  officeId: string | null
  isLight?: boolean
  source?: 'csv' | 'xlsx' | 'text' | 'ia' | 'pdf' | 'image'
  /** Pré-carrega linhas (ex.: detecção pela IA). */
  initialLinhas?: LinhaImportCliente[]
  initialHeaders?: string[]
  initialMapping?: MapeamentoColunas
  fileName?: string | null
  onDone?: (resultado: ResultadoImportacao) => void
}

export function ClientImportModal({
  open,
  onClose,
  officeId,
  isLight,
  source = 'csv',
  initialLinhas,
  initialHeaders,
  initialMapping,
  fileName,
  onDone,
}: Props) {
  const [headers, setHeaders] = useState<string[]>(initialHeaders || [])
  const [mapping, setMapping] = useState<MapeamentoColunas>(initialMapping || {})
  const [rawRows, setRawRows] = useState<string[][]>([])
  const [linhas, setLinhas] = useState<LinhaImportCliente[]>(initialLinhas || [])
  const [soPendentes, setSoPendentes] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [erro, setErro] = useState('')
  const [resultado, setResultado] = useState<ResultadoImportacao | null>(null)
  const [nomeArquivo, setNomeArquivo] = useState(fileName || '')

  useEffect(() => {
    if (!open) return
    if (initialLinhas?.length) {
      setLinhas(validarLinhasImport(initialLinhas))
      setHeaders(initialHeaders || [])
      setMapping(initialMapping || {})
      void marcarDuplicados(initialLinhas)
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  async function marcarDuplicados(list: LinhaImportCliente[]) {
    if (!officeId) {
      setLinhas(validarLinhasImport(list))
      return
    }
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setLinhas(validarLinhasImport(list))
      return
    }
    const out: LinhaImportCliente[] = []
    for (const l of list) {
      const base = validarLinhaImport(l)
      if (!base.cpf || !cpfDigitos(base.cpf)) {
        out.push(base)
        continue
      }
      try {
        const existente = await buscarClientePorCpfNoEscritorio(supabase, {
          cpf: base.cpf,
          officeId,
          lawyerId: user.id,
        })
        if (existente) {
          out.push({
            ...base,
            duplicadoId: existente.id,
            duplicadoNome: existente.name,
            acaoDuplicado: base.acaoDuplicado || 'pular',
          })
        } else out.push(base)
      } catch {
        out.push(base)
      }
    }
    setLinhas(out)
  }

  const rebuildFromMapping = useCallback(
    (nextMap: MapeamentoColunas) => {
      setMapping(nextMap)
      if (!headers.length || !rawRows.length) return
      const built = aplicarMapeamento(headers, rawRows, nextMap)
      void marcarDuplicados(built)
    },
    [headers, rawRows], // eslint-disable-line react-hooks/exhaustive-deps
  )

  async function carregarArquivo(file: File) {
    setLoading(true)
    setErro('')
    setResultado(null)
    setNomeArquivo(file.name)
    try {
      const name = file.name.toLowerCase()
      let parsed: { headers: string[]; rows: string[][]; mapping: MapeamentoColunas }

      if (name.endsWith('.csv') || name.endsWith('.txt')) {
        parsed = parsePlanilhaTexto(await file.text())
      } else if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
        const buf = await file.arrayBuffer()
        const wb = XLSX.read(buf, { type: 'array' })
        const sheet = wb.Sheets[wb.SheetNames[0]]
        const csv = XLSX.utils.sheet_to_csv(sheet)
        parsed = parsePlanilhaTexto(csv)
      } else {
        // Texto livre / fallback
        const texto = await file.text().catch(() => '')
        const livres = parseListaTextoLivre(texto)
        if (livres.length) {
          setHeaders([])
          setRawRows([])
          setMapping({})
          const enriched = await enriquecerCeps(livres)
          await marcarDuplicados(enriched)
          return
        }
        throw new Error('Formato não suportado. Use CSV ou XLSX.')
      }

      setHeaders(parsed.headers)
      setRawRows(parsed.rows)
      setMapping(parsed.mapping)
      const built = aplicarMapeamento(parsed.headers, parsed.rows, parsed.mapping)
      const enriched = await enriquecerCeps(built)
      await marcarDuplicados(enriched)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao ler arquivo')
    } finally {
      setLoading(false)
    }
  }

  function onChangeLinha(localId: string, patch: Partial<LinhaImportCliente>) {
    setLinhas((prev) =>
      prev.map((l) => {
        if (l.localId !== localId) return l
        return validarLinhaImport({ ...l, ...patch })
      }),
    )
  }

  const validosParaCadastro = useMemo(
    () =>
      linhas.filter((l) => {
        if (!l.valido) return false
        if (l.duplicadoId && l.acaoDuplicado === 'pular') return false
        return true
      }),
    [linhas],
  )

  async function cadastrar() {
    if (!officeId) {
      setErro('Complete seu cadastro (escritório) antes de importar.')
      return
    }
    if (!validosParaCadastro.length) {
      setErro('Nenhuma linha válida para cadastrar.')
      return
    }
    setSaving(true)
    setErro('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) throw new Error('Sessão expirada')

      const res = await fetch('/api/clientes/importar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          officeId,
          source,
          fileName: nomeArquivo || null,
          mapping,
          linhas: validosParaCadastro,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        if (json?.code === 'PLAN_LIMIT_REACHED') {
          const { emitirLimitePlano } = await import(
            '@/components/planos/LimitePlanoProvider'
          )
          emitirLimitePlano(json)
          return
        }
        throw new Error(json.error || json.mensagem || 'Falha na importação')
      }
      const r = json as ResultadoImportacao
      setResultado(r)
      onDone?.(r)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao cadastrar')
    } finally {
      setSaving(false)
    }
  }

  async function desfazer() {
    if (!resultado?.importId) return
    setSaving(true)
    setErro('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) throw new Error('Sessão expirada')
      const res = await fetch(`/api/clientes/importar/${resultado.importId}/desfazer`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Não foi possível desfazer')
      setResultado(null)
      setErro('')
      onClose()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao desfazer')
    } finally {
      setSaving(false)
    }
  }

  if (!open) return null

  const panelBg = isLight ? '#f7f5f0' : '#16140f'
  const text = isLight ? '#1E1E1E' : '#eee'
  const border = isLight ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.1)'

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ background: 'rgba(0,0,0,0.55)' }}
      role="dialog"
      aria-modal
    >
      <div
        className="w-full sm:max-w-4xl max-h-[92vh] overflow-hidden flex flex-col rounded-t-2xl sm:rounded-2xl shadow-2xl"
        style={{ background: panelBg, border: `1px solid ${border}`, color: text }}
      >
        <div
          className="flex items-center justify-between px-4 py-3 flex-shrink-0"
          style={{ borderBottom: `1px solid ${border}` }}
        >
          <div>
            <h2 className="text-base font-bold">Importar clientes</h2>
            <p className="text-[11px]" style={{ color: isLight ? '#666' : '#999' }}>
              Prévia, validação e cadastro em lote no escritório atual
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {resultado ? (
            <div className="space-y-4 py-4">
              <p className="text-sm font-semibold" style={{ color: '#D4AF37' }}>
                {resultado.mensagem}
              </p>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/clientes?importId=${resultado.importId}`}
                  className="btn-gold px-4 py-2 rounded-xl text-sm"
                  onClick={onClose}
                >
                  Ver clientes importados
                </Link>
                <button
                  type="button"
                  onClick={() => void desfazer()}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl text-sm"
                  style={{
                    border: '1px solid rgba(239,68,68,0.4)',
                    color: '#F87171',
                  }}
                >
                  Desfazer importação (24h)
                </button>
              </div>
            </div>
          ) : (
            <>
              {!linhas.length && (
                <label
                  className="flex flex-col items-center justify-center gap-3 py-12 rounded-2xl cursor-pointer mb-4"
                  style={{
                    border: '2px dashed rgba(212,175,55,0.45)',
                    background: 'rgba(212,175,55,0.06)',
                  }}
                >
                  {loading ? (
                    <Loader2 size={28} className="animate-spin" color="#D4AF37" />
                  ) : (
                    <Upload size={28} color="#D4AF37" />
                  )}
                  <span className="text-sm font-medium">Solte CSV/XLSX ou clique para escolher</span>
                  <input
                    type="file"
                    accept={`${ACCEPT_ATTR},.csv,.xlsx,.xls`}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) void carregarArquivo(f)
                    }}
                  />
                </label>
              )}

              {headers.length > 0 && (
                <ClientImportMapping
                  headers={headers}
                  mapping={mapping}
                  onChange={rebuildFromMapping}
                  isLight={isLight}
                />
              )}

              {linhas.length > 0 && (
                <>
                  <ClientImportResumo linhas={linhas} saving={saving || loading} />
                  <ClientImportPreview
                    linhas={linhas}
                    onChangeLinha={onChangeLinha}
                    isLight={isLight}
                    soPendentes={soPendentes}
                  />
                </>
              )}
            </>
          )}

          {erro && (
            <p className="mt-3 text-xs" style={{ color: '#F87171' }}>
              {erro}
            </p>
          )}
        </div>

        {!resultado && linhas.length > 0 && (
          <div
            className="flex flex-wrap gap-2 px-4 py-3 flex-shrink-0"
            style={{ borderTop: `1px solid ${border}` }}
          >
            <button
              type="button"
              disabled={saving || !validosParaCadastro.length}
              onClick={() => void cadastrar()}
              className="btn-gold px-4 py-2.5 rounded-xl text-sm disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 size={14} className="animate-spin inline mr-1" /> Cadastrando…
                </>
              ) : (
                `Cadastrar todos os válidos (${validosParaCadastro.length})`
              )}
            </button>
            <button
              type="button"
              onClick={() => setSoPendentes((v) => !v)}
              className="px-4 py-2.5 rounded-xl text-sm"
              style={{
                border: '1px solid rgba(212,175,55,0.35)',
                color: '#D4AF37',
              }}
            >
              {soPendentes ? 'Ver todos' : 'Revisar pendentes'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm ml-auto"
              style={{ color: isLight ? '#666' : '#999' }}
            >
              Cancelar
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

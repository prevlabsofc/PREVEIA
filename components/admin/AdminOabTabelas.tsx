'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, RefreshCw, Save } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import {
  resumirItensPrevidenciarios,
  UFS_BRASIL,
  type OabTabela,
  type OabTabelaItem,
} from '@/lib/contratos/oab-tabelas'

type Props = { isLight?: boolean }

export function AdminOabTabelas({ isLight = false }: Props) {
  const [tabelas, setTabelas] = useState<OabTabela[]>([])
  const [loading, setLoading] = useState(true)
  const [ufEdit, setUfEdit] = useState('SP')
  const [jsonItens, setJsonItens] = useState('[]')
  const [ano, setAno] = useState(String(new Date().getFullYear()))
  const [nome, setNome] = useState('')
  const [fonteUrl, setFonteUrl] = useState('')
  const [msg, setMsg] = useState('')
  const [saving, setSaving] = useState(false)

  const corTexto = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#888'
  const inputCls = 'input-glass w-full px-3 text-sm'

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/oab-tabelas')
      const data = await res.json()
      setTabelas(data.tabelas || [])
    } catch {
      setTabelas([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEffect(() => {
    const t = tabelas.find((x) => x.uf === ufEdit)
    if (t) {
      setAno(String(t.ano))
      setNome(t.nome || '')
      setFonteUrl(t.fonte_url || '')
      setJsonItens(JSON.stringify(t.itens || [], null, 2))
    } else {
      setAno(String(new Date().getFullYear()))
      setNome(`Tabela de Honorários OAB/${ufEdit}`)
      setFonteUrl('')
      setJsonItens('[]')
    }
  }, [ufEdit, tabelas])

  async function salvar() {
    setSaving(true)
    setMsg('')
    let itens: OabTabelaItem[] = []
    try {
      itens = JSON.parse(jsonItens) as OabTabelaItem[]
      if (!Array.isArray(itens)) throw new Error('itens deve ser array')
    } catch {
      setMsg('JSON de itens inválido')
      setSaving(false)
      return
    }
    try {
      const res = await fetch('/api/oab-tabelas', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uf: ufEdit,
          ano: Number(ano),
          nome,
          fonte_url: fonteUrl || null,
          itens,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMsg(data.error || 'Falha ao salvar')
        return
      }
      setMsg('Tabela salva.')
      await carregar()
    } catch {
      setMsg('Falha ao salvar')
    } finally {
      setSaving(false)
    }
  }

  async function reconsultar() {
    setMsg('')
    setSaving(true)
    try {
      const res = await fetch('/api/oab-tabelas/consultar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uf: ufEdit, forcar: true }),
      })
      const data = await res.json()
      if (data.tabela) {
        setMsg(`Consulta OK (${data.fonte}).`)
        await carregar()
      } else {
        setMsg(data.aviso || 'Falha na consulta')
      }
    } catch {
      setMsg('Falha na consulta')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-lg font-bold" style={{ color: corTexto }}>
            Tabelas OAB
          </h2>
          <p className="text-xs" style={{ color: muted }}>
            Cache por seccional (UF). Super Admin pode corrigir itens e forçar reconsulta.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void carregar()}
          className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl"
          style={{ border: '1px solid rgba(212,175,55,0.35)', color: '#D4AF37' }}
        >
          <RefreshCw size={14} /> Atualizar lista
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <GlassCard intensity={0.35} style={{ padding: 20 }}>
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="animate-spin" color="#D4AF37" />
            </div>
          ) : tabelas.length === 0 ? (
            <div className="text-center py-10 px-3">
              <p className="text-sm" style={{ color: muted }}>
                Nenhuma tabela OAB cadastrada ainda.
              </p>
              <p className="text-xs mt-1 mb-4" style={{ color: muted }}>
                Escolha a UF ao lado e salve o primeiro item — não inventamos
                conteúdo jurídico automaticamente.
              </p>
              <button
                type="button"
                onClick={() => {
                  setNome(`Tabela de Honorários OAB/${ufEdit}`)
                  setJsonItens('[]')
                  setMsg('Preencha os itens (JSON) e clique em Salvar correção.')
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold"
                style={{ background: '#D4AF37', color: '#111' }}
              >
                Adicionar item
              </button>
            </div>
          ) : (
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {tabelas.map((t) => (
                <button
                  key={t.uf}
                  type="button"
                  onClick={() => setUfEdit(t.uf)}
                  className="w-full text-left rounded-xl p-3 text-xs"
                  style={{
                    border:
                      ufEdit === t.uf
                        ? '1px solid rgba(212,175,55,0.5)'
                        : isLight
                          ? '1px solid #E8E8E8'
                          : '1px solid rgba(255,255,255,0.08)',
                    background:
                      ufEdit === t.uf
                        ? 'rgba(212,175,55,0.08)'
                        : 'transparent',
                    color: corTexto,
                  }}
                >
                  <div className="font-semibold">
                    OAB/{t.uf} — {t.nome || 'Tabela'} ({t.ano})
                  </div>
                  <div style={{ color: muted }} className="mt-1 line-clamp-3 whitespace-pre-wrap">
                    {resumirItensPrevidenciarios(t.itens)}
                  </div>
                  <div className="mt-1" style={{ color: muted }}>
                    Consultado:{' '}
                    {new Date(t.consultado_em).toLocaleDateString('pt-BR')}
                  </div>
                </button>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard intensity={0.35} style={{ padding: 20 }}>
          <div className="space-y-3">
            <div>
              <label className="block text-xs mb-1" style={{ color: muted }}>
                UF
              </label>
              <select
                value={ufEdit}
                onChange={(e) => setUfEdit(e.target.value)}
                className={inputCls}
                style={{ height: 40 }}
              >
                {UFS_BRASIL.map((u) => (
                  <option key={u} value={u} style={{ background: '#111' }}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs mb-1" style={{ color: muted }}>
                  Ano
                </label>
                <input
                  value={ano}
                  onChange={(e) => setAno(e.target.value)}
                  className={inputCls}
                  style={{ height: 40 }}
                />
              </div>
              <div>
                <label className="block text-xs mb-1" style={{ color: muted }}>
                  Nome
                </label>
                <input
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className={inputCls}
                  style={{ height: 40 }}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: muted }}>
                Fonte URL
              </label>
              <input
                value={fonteUrl}
                onChange={(e) => setFonteUrl(e.target.value)}
                className={inputCls}
                style={{ height: 40 }}
              />
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: muted }}>
                Itens (JSON)
              </label>
              <textarea
                value={jsonItens}
                onChange={(e) => setJsonItens(e.target.value)}
                className={inputCls}
                style={{ height: 180, fontFamily: 'ui-monospace, monospace', fontSize: 11 }}
              />
            </div>
            <div className="flex gap-2 flex-wrap">
              <button
                type="button"
                disabled={saving}
                onClick={() => void salvar()}
                className="btn-gold flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Salvar correção
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void reconsultar()}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm"
                style={{ border: '1px solid rgba(212,175,55,0.35)', color: '#D4AF37' }}
              >
                <RefreshCw size={14} /> Reconsultar site
              </button>
            </div>
            {msg && (
              <p className="text-xs" style={{ color: muted }}>
                {msg}
              </p>
            )}
          </div>
        </GlassCard>
      </div>
    </div>
  )
}

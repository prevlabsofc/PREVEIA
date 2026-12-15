'use client'

import { useEffect, useMemo, useState } from 'react'
import { X } from 'lucide-react'
import {
  listarCamposModeloPreenchimento,
} from '@/lib/modelos-preenchimento/schema-campos'
import type {
  ConteudoModeloPreenchimento,
  ModeloPreenchimentoRow,
} from '@/lib/modelos-preenchimento/tipos'

type Props = {
  aberto: boolean
  modelo: ModeloPreenchimentoRow | null
  isLight: boolean
  onFechar: () => void
  onSalvo: () => void
}

export function ModalEditarModeloPreenchimento({
  aberto,
  modelo,
  isLight,
  onFechar,
  onSalvo,
}: Props) {
  const [textos, setTextos] = useState<Record<string, string>>({})
  const [marcacoes, setMarcacoes] = useState<Record<string, string>>({})
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  const metas = useMemo(
    () =>
      modelo
        ? listarCamposModeloPreenchimento(modelo.tipo_peca).filter(
            m => m.salvavelEmModelo !== false,
          )
        : [],
    [modelo],
  )

  useEffect(() => {
    if (!aberto || !modelo) return
    setTextos({ ...(modelo.conteudo.textos || {}) })
    const m: Record<string, string> = {}
    for (const [k, v] of Object.entries(modelo.conteudo.marcacoes || {})) {
      if (k === '_provas' && Array.isArray(v)) m[k] = v.join(', ')
      else m[k] = String(v ?? '')
    }
    setMarcacoes(m)
    setErro(null)
  }, [aberto, modelo])

  if (!aberto || !modelo) return null

  async function salvar() {
    if (!modelo) return
    setSalvando(true)
    setErro(null)
    try {
      const marcacoesOut: ConteudoModeloPreenchimento['marcacoes'] = {}
      for (const [k, v] of Object.entries(marcacoes)) {
        const meta = metas.find(x => x.key === k)
        if (!meta || meta.salvavelEmModelo !== 'marcacao') continue
        if (k === '_provas') {
          marcacoesOut[k] = v
            .split(',')
            .map(s => s.trim())
            .filter(Boolean)
        } else {
          marcacoesOut[k] = v
        }
      }
      const textosOut: Record<string, string> = {}
      for (const meta of metas.filter(x => x.salvavelEmModelo === 'texto')) {
        const v = textos[meta.key]
        if (v != null && v.trim()) textosOut[meta.key] = v
      }
      const res = await fetch(`/api/modelos-preenchimento/${modelo.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conteudo: { textos: textosOut, marcacoes: marcacoesOut },
        }),
      })
      const json = (await res.json()) as { error?: string }
      if (!res.ok) {
        setErro(json.error || 'Erro ao salvar.')
        return
      }
      onSalvo()
      onFechar()
    } finally {
      setSalvando(false)
    }
  }

  const bg = isLight ? '#FBF7EE' : '#121212'

  return (
    <div
      className="fixed inset-0 z-[320] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.55)' }}
      onClick={onFechar}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl p-5 shadow-xl"
        style={{ background: bg, border: '1px solid rgba(212,175,55,0.25)' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h3
            className="font-bold text-sm"
            style={{ color: isLight ? '#1E1E1E' : '#fff' }}
          >
            Editar modelo — {modelo.nome}
          </h3>
          <button type="button" onClick={onFechar} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>
        <p className="text-xs opacity-70 mb-4">
          Apenas textos e marcações salváveis (sem dados do cliente).
        </p>
        <FieldList
          metas={metas}
          textos={textos}
          setTextos={setTextos}
          marcacoes={marcacoes}
          setMarcacoes={setMarcacoes}
        />
        {erro ? <p className="text-xs text-red-500 mt-2">{erro}</p> : null}
        <div className="flex gap-2 mt-4">
          <button
            type="button"
            className="peticao-btn-primary flex-1"
            disabled={salvando}
            onClick={() => void salvar()}
          >
            Salvar alterações
          </button>
          <button
            type="button"
            className="peticao-btn-outline-gold flex-1"
            onClick={onFechar}
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}

function FieldList({
  metas,
  textos,
  setTextos,
  marcacoes,
  setMarcacoes,
}: {
  metas: ReturnType<typeof listarCamposModeloPreenchimento>
  textos: Record<string, string>
  setTextos: (t: Record<string, string>) => void
  marcacoes: Record<string, string>
  setMarcacoes: (m: Record<string, string>) => void
}) {
  return (
    <div className="space-y-3">
      {metas
        .filter(m => m.salvavelEmModelo === 'texto')
        .map(m => (
          <label key={m.key} className="block text-xs">
            <span className="font-medium opacity-80">{m.label}</span>
            <textarea
              className="input-glass w-full mt-1 text-sm"
              rows={3}
              value={textos[m.key] || ''}
              onChange={e =>
                setTextos({ ...textos, [m.key]: e.target.value })
              }
            />
          </label>
        ))}
      {metas
        .filter(m => m.salvavelEmModelo === 'marcacao')
        .map(m => (
          <label key={m.key} className="block text-xs">
            <span className="font-medium opacity-80">{m.label}</span>
            <input
              className="input-glass w-full mt-1 text-sm"
              value={marcacoes[m.key] || ''}
              placeholder={m.key === '_provas' ? 'Itens separados por vírgula' : ''}
              onChange={e =>
                setMarcacoes({ ...marcacoes, [m.key]: e.target.value })
              }
            />
          </label>
        ))}
    </div>
  )
}

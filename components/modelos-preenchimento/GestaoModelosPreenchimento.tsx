'use client'

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Copy, Pencil, Trash2 } from 'lucide-react'
import { GRUPOS_AGENTES } from '@/lib/agentes/catalogo'
import type { ModeloPreenchimentoRow } from '@/lib/modelos-preenchimento/tipos'
import { ModalEditarModeloPreenchimento } from '@/components/modelos-preenchimento/ModalEditarModeloPreenchimento'

export function GestaoModelosPreenchimento({ isLight }: { isLight: boolean }) {
  const [modelos, setModelos] = useState<ModeloPreenchimentoRow[]>([])
  const [filtroPeca, setFiltroPeca] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [editando, setEditando] = useState<ModeloPreenchimentoRow | null>(null)

  const rotuloPeca = useMemo(() => {
    const map = new Map<string, string>()
    for (const g of GRUPOS_AGENTES) {
      for (const a of g.agentes) map.set(a.key, a.nome)
    }
    return (k: string) => map.get(k) || k
  }, [])

  const recarregar = useCallback(() => {
    setCarregando(true)
    const q = filtroPeca ? `?tipo_peca=${encodeURIComponent(filtroPeca)}` : ''
    void fetch(`/api/modelos-preenchimento${q}`)
      .then(r => r.json())
      .then((j: { modelos?: ModeloPreenchimentoRow[] }) => {
        setModelos(j.modelos || [])
      })
      .finally(() => setCarregando(false))
  }, [filtroPeca])

  useEffect(() => {
    recarregar()
  }, [recarregar])

  async function excluir(id: string, nome: string) {
    if (!confirm(`Excluir o modelo "${nome}"?`)) return
    await fetch(`/api/modelos-preenchimento/${id}`, { method: 'DELETE' })
    recarregar()
  }

  async function patch(id: string, body: Record<string, unknown>) {
    const res = await fetch(`/api/modelos-preenchimento/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (res.ok) recarregar()
  }

  async function duplicar(modelo: ModeloPreenchimentoRow) {
    const nome =
      prompt('Nome da cópia', `${modelo.nome} (cópia)`)?.trim() ||
      `${modelo.nome} (cópia)`
    const res = await fetch('/api/modelos-preenchimento', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tipo_peca: modelo.tipo_peca,
        nome,
        conteudo: modelo.conteudo,
        padrao: false,
        compartilhado: false,
      }),
    })
    if (res.ok) recarregar()
    else {
      const j = (await res.json()) as { error?: string }
      alert(j.error === 'duplicate' ? 'Já existe um modelo com este nome.' : j.error || 'Erro ao duplicar.')
    }
  }

  const pecas = useMemo(() => {
    const s = new Set(modelos.map(m => m.tipo_peca))
    return [...s].sort()
  }, [modelos])

  return (
    <div
      className="rounded-xl p-4"
      style={{ border: '1px solid rgba(255,255,255,0.08)' }}
    >
      <ModalEditarModeloPreenchimento
        aberto={Boolean(editando)}
        modelo={editando}
        isLight={isLight}
        onFechar={() => setEditando(null)}
        onSalvo={recarregar}
      />
      <span
        className="font-bold text-sm block mb-1"
        style={{ color: isLight ? '#1E1E1E' : '#fff' }}
      >
        Meus modelos de preenchimento
      </span>
      <p className="text-xs mb-3 opacity-70">
        Respostas padrão do formulário de petição (não são modelos de documento).
      </p>
      <select
        className="input-glass text-sm mb-4 max-w-md w-full"
        value={filtroPeca}
        onChange={e => setFiltroPeca(e.target.value)}
      >
        <option value="">Todas as peças</option>
        {pecas.map(p => (
          <option key={p} value={p}>
            {rotuloPeca(p)}
          </option>
        ))}
      </select>
      {carregando ? (
        <p className="text-xs opacity-60">Carregando…</p>
      ) : modelos.length === 0 ? (
        <p className="text-xs opacity-60">Nenhum modelo salvo.</p>
      ) : (
        <ul className="space-y-2">
          {modelos.map(m => (
            <li
              key={m.id}
              className="rounded-xl px-3 py-2 flex flex-wrap items-center gap-2 justify-between"
              style={
                {
                  border: '1px solid rgba(212,175,55,0.2)',
                  background: isLight
                    ? 'rgba(212,175,55,0.06)'
                    : 'rgba(0,0,0,0.2)',
                } satisfies CSSProperties
              }
            >
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">
                  {m.padrao ? '★ ' : ''}
                  {m.nome}
                </div>
                <div className="text-[11px] opacity-60">{rotuloPeca(m.tipo_peca)}</div>
              </div>
              <ModeloAcoes
                modelo={m}
                patch={patch}
                excluir={excluir}
                duplicar={duplicar}
                onEditar={() => setEditando(m)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ModeloAcoes({
  modelo,
  patch,
  excluir,
  duplicar,
  onEditar,
}: {
  modelo: ModeloPreenchimentoRow
  patch: (id: string, body: Record<string, unknown>) => void
  excluir: (id: string, nome: string) => void
  duplicar: (m: ModeloPreenchimentoRow) => void
  onEditar: () => void
}) {
  return (
    <div className="flex items-center gap-1 flex-shrink-0 flex-wrap justify-end">
      <button
        type="button"
        className="text-[11px] px-2 py-1 rounded border border-white/10 inline-flex items-center gap-1"
        onClick={onEditar}
      >
        <Pencil size={12} /> Editar
      </button>
      <button
        type="button"
        className="text-[11px] px-2 py-1 rounded border border-white/10 inline-flex items-center gap-1"
        onClick={() => void duplicar(modelo)}
      >
        <Copy size={12} /> Duplicar
      </button>
      <button
        type="button"
        className="text-[11px] px-2 py-1 rounded border border-white/10"
        onClick={() => {
          const nome = prompt('Novo nome', modelo.nome)
          if (nome?.trim()) void patch(modelo.id, { nome: nome.trim() })
        }}
      >
        Renomear
      </button>
      <button
        type="button"
        className="text-[11px] px-2 py-1 rounded border border-white/10"
        onClick={() => void patch(modelo.id, { padrao: !modelo.padrao })}
      >
        {modelo.padrao ? 'Tirar padrão' : 'Padrão'}
      </button>
      <button
        type="button"
        className="text-[11px] px-2 py-1 rounded border border-white/10"
        onClick={() =>
          void patch(modelo.id, { compartilhado: !modelo.compartilhado })
        }
      >
        {modelo.compartilhado ? 'Privado' : 'Compartilhar'}
      </button>
      <button
        type="button"
        className="p-1.5 text-red-400"
        aria-label="Excluir"
        onClick={() => void excluir(modelo.id, modelo.nome)}
      >
        <Trash2 size={14} />
      </button>
    </div>
  )
}
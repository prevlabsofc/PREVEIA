'use client'

import { useCallback, useEffect, useState } from 'react'
import { Bookmark, MoreVertical } from 'lucide-react'
import type { EstiloPeticao } from '@/lib/peticao-export'
import type { ModeloPreenchimentoRow } from '@/lib/modelos-preenchimento/tipos'
import type { ConteudoModeloPreenchimento } from '@/lib/modelos-preenchimento/tipos'
import {
  aplicarModeloPreenchimento,
  listarTextosJaEditados,
} from '@/lib/modelos-preenchimento/aplicar'
import type { EstadoFormularioModelo } from '@/lib/modelos-preenchimento/extrair'
import { DrawerSalvarModeloPreenchimento } from '@/components/modelos-preenchimento/DrawerSalvarModeloPreenchimento'

export type BarraModeloPreenchimentoProps = {
  tipoPeca: string
  isLight: boolean
  estado: EstadoFormularioModelo
  onAplicar: (patch: {
    formData: Record<string, string>
    contexto: string
    observacoesCliente?: string
    provas?: string[]
    estiloPeticao?: EstiloPeticao
    corPeticao?: string
  }) => void
  /** Barra no cabeçalho do modal (desktop + menu mobile). */
  noHeader?: boolean
}

export function BarraModeloPreenchimento({
  tipoPeca,
  isLight,
  estado,
  onAplicar,
  noHeader = false,
}: BarraModeloPreenchimentoProps) {
  const [modelos, setModelos] = useState<ModeloPreenchimentoRow[]>([])
  const [selId, setSelId] = useState('')
  const [drawerAberto, setDrawerAberto] = useState(false)
  const [menuMobile, setMenuMobile] = useState(false)
  const [perguntarSubst, setPerguntarSubst] = useState<ConteudoModeloPreenchimento | null>(
    null,
  )
  const [padraoAplicado, setPadraoAplicado] = useState(false)

  const recarregar = useCallback(() => {
    const q = new URLSearchParams({ tipo_peca: tipoPeca })
    void fetch(`/api/modelos-preenchimento?${q}`)
      .then(r => r.json())
      .then((j: { modelos?: ModeloPreenchimentoRow[] }) => {
        setModelos(j.modelos || [])
      })
      .catch(() => setModelos([]))
  }, [tipoPeca])

  useEffect(() => {
    recarregar()
    setPadraoAplicado(false)
    setSelId('')
  }, [recarregar, tipoPeca])

  const aplicarModelo = useCallback(
    (conteudo: ConteudoModeloPreenchimento, substituirTextos: boolean) => {
      const r = aplicarModeloPreenchimento(estado, conteudo, {
        substituirTextosEditados: substituirTextos,
      })
      onAplicar({
        formData: {
          ...r.formData,
          _modelo_preenchimento_aplicado: '1',
        },
        contexto: r.contexto,
        observacoesCliente: r.observacoesCliente,
        provas: r.provas,
        estiloPeticao: r.estiloPeticao,
        corPeticao: r.corPeticao,
      })
    },
    [estado, onAplicar],
  )

  useEffect(() => {
    if (padraoAplicado || modelos.length === 0) return
    const padrao =
      modelos.find(m => m.padrao && m.compartilhado) ||
      modelos.find(m => m.padrao && !m.compartilhado)
    if (!padrao) return
    aplicarModelo(padrao.conteudo, false)
    setSelId(padrao.id)
    setPadraoAplicado(true)
  }, [modelos, padraoAplicado, aplicarModelo])

  function onSelectModelo(id: string) {
    setSelId(id)
    if (!id) return
    const m = modelos.find(x => x.id === id)
    if (!m) return
    const editados = listarTextosJaEditados(estado, m.conteudo)
    if (editados.length) {
      setPerguntarSubst(m.conteudo)
      return
    }
    aplicarModelo(m.conteudo, false)
  }

  const seletor = (
    <label className="flex items-center gap-2 text-xs min-w-0">
      <span className="flex-shrink-0 opacity-70">Modelo:</span>
      <select
        className="input-glass text-xs min-w-0 max-w-[180px]"
        value={selId}
        onChange={e => onSelectModelo(e.target.value)}
      >
        <option value="">Nenhum</option>
        {modelos.map(m => (
          <option key={m.id} value={m.id}>
            {m.padrao ? '★ ' : ''}
            {m.nome}
            {m.compartilhado ? ' (escritório)' : ''}
          </option>
        ))}
      </select>
    </label>
  )

  const btnSalvar = (
    <button
      type="button"
      title="Salvar como modelo"
      aria-label="Salvar como modelo"
      className="flex items-center justify-center rounded-xl flex-shrink-0"
      style={{
        width: 40,
        height: 40,
        border: '1px solid rgba(212,175,55,0.35)',
        background: 'rgba(212,175,55,0.1)',
        color: '#D4AF37',
      }}
      onClick={() => {
        setDrawerAberto(true)
        setMenuMobile(false)
      }}
    >
      <Bookmark size={18} />
    </button>
  )

  const overlay = perguntarSubst ? (
    <div
      className="fixed inset-0 z-[290] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.5)' }}
    >
      <DialogConfirm
        isLight={isLight}
        onManter={() => {
          aplicarModelo(perguntarSubst, false)
          setPerguntarSubst(null)
        }}
        onSubstituir={() => {
          aplicarModelo(perguntarSubst, true)
          setPerguntarSubst(null)
        }}
      />
    </div>
  ) : null

  const drawer = (
    <DrawerSalvarModeloPreenchimento
      aberto={drawerAberto}
      onFechar={() => setDrawerAberto(false)}
      isLight={isLight}
      tipoPeca={tipoPeca}
      estado={estado}
      onSalvo={recarregar}
    />
  )

  if (noHeader) {
    return (
      <>
        {overlay}
        {drawer}
        <div className="absolute right-12 top-4 z-20 flex items-center gap-2 min-[1200px]:right-14">
          <div className="hidden min-[1200px]:flex items-center gap-2">
            {seletor}
            {btnSalvar}
          </div>
          <div className="min-[1200px]:hidden relative">
            <button
              type="button"
              aria-label="Menu do formulário"
              className="p-2 rounded-lg"
              onClick={() => setMenuMobile(!menuMobile)}
            >
              <MoreVertical size={20} />
            </button>
            {menuMobile ? (
              <div
                className="absolute right-0 top-full mt-1 rounded-xl shadow-lg p-3 z-30 min-w-[220px]"
                style={{
                  background: isLight ? '#fff' : '#121212',
                  border: '1px solid rgba(255,255,255,0.1)',
                }}
              >
                <div className="mb-3">{seletor}</div>
                <div className="flex justify-end">{btnSalvar}</div>
              </div>
            ) : null}
          </div>
        </div>
      </>
    )
  }

  return (
    <div className="mb-3 flex items-center justify-end gap-2 relative">
      {overlay}
      {drawer}
      <div className="hidden md:flex items-center gap-2">{seletor}{btnSalvar}</div>
      <div className="md:hidden relative">
        <button
          type="button"
          aria-label="Menu do formulário"
          className="p-2 rounded-lg"
          onClick={() => setMenuMobile(!menuMobile)}
        >
          <MoreVertical size={20} />
        </button>
        {menuMobile ? (
          <div
            className="absolute right-0 top-full mt-1 rounded-xl shadow-lg p-3 z-30 min-w-[220px]"
            style={{
              background: isLight ? '#fff' : '#121212',
              border: '1px solid rgba(255,255,255,0.1)',
            }}
          >
            <div className="mb-3">{seletor}</div>
            <div className="flex justify-end">{btnSalvar}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

function DialogConfirm({
  isLight,
  onManter,
  onSubstituir,
}: {
  isLight: boolean
  onManter: () => void
  onSubstituir: () => void
}) {
  return (
    <div
      className="rounded-2xl p-5 max-w-sm w-full"
      style={{
        background: isLight ? '#fff' : '#1a1a1a',
        border: '1px solid rgba(212,175,55,0.3)',
      }}
    >
      <p className="text-sm mb-4">
        Substituir os textos já escritos pelos do modelo?
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          className="peticao-btn-primary flex-1 text-sm"
          onClick={onSubstituir}
        >
          Substituir
        </button>
        <button
          type="button"
          className="peticao-btn-outline-gold flex-1 text-sm"
          onClick={onManter}
        >
          Manter os meus
        </button>
      </div>
    </div>
  )
}

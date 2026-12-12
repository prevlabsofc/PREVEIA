'use client'

import { useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import { rotuloCargo } from '@/lib/permissions/cargos'

export type MembroOpt = {
  id: string
  name: string | null
  /** Legado — preferir roleNome (office_roles). */
  cargo?: string | null
  roleNome?: string | null
  roleCor?: string | null
  logo_url?: string | null
  selfie_url?: string | null
}

function AvatarMembro({
  membro,
  cor,
  size = 32,
}: {
  membro: MembroOpt
  cor: string
  size?: number
}) {
  const foto = membro.selfie_url || membro.logo_url
  if (foto) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={foto}
        alt=""
        className="rounded-full object-cover shrink-0"
        style={{ width: size, height: size }}
      />
    )
  }
  return (
    <div
      className="rounded-full flex items-center justify-center font-bold shrink-0"
      style={{
        width: size,
        height: size,
        fontSize: size <= 20 ? 9 : 10,
        background: `linear-gradient(135deg, ${cor}, #B8941F)`,
        color: '#000',
      }}
    >
      {iniciais(membro.name)}
    </div>
  )
}

function iniciais(nome: string | null | undefined) {
  if (!nome?.trim()) return '?'
  return nome
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

type Props = {
  label: string
  membros: MembroOpt[]
  selected: string[]
  onChange: (ids: string[]) => void
  isLight: boolean
  disabled?: boolean
  /** Se true, mostra opção "Eu mesmo" no topo */
  euMesmoId?: string | null
  /** Modo só eu (sem permissão de atribuir) */
  soEu?: boolean
  placeholder?: string
}

export function MembroMultiSelect({
  label,
  membros,
  selected,
  onChange,
  isLight,
  disabled,
  euMesmoId,
  soEu,
  placeholder = 'Buscar membro…',
}: Props) {
  const [busca, setBusca] = useState('')
  const [aberto, setAberto] = useState(false)
  const text = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const bg = isLight ? '#F8F8F8' : '#1a1a16'
  const border = isLight ? '1px solid #EDEDED' : '1px solid #333'

  const lista = useMemo(() => {
    let base = soEu && euMesmoId ? membros.filter((m) => m.id === euMesmoId) : membros
    const q = busca.trim().toLowerCase()
    if (q) base = base.filter((m) => (m.name || '').toLowerCase().includes(q))
    // Eu mesmo no topo
    if (euMesmoId && !soEu) {
      base = [...base].sort((a, b) => {
        if (a.id === euMesmoId) return -1
        if (b.id === euMesmoId) return 1
        return (a.name || '').localeCompare(b.name || '', 'pt-BR')
      })
    }
    return base
  }, [membros, busca, soEu, euMesmoId])

  function toggle(id: string) {
    if (disabled || soEu) return
    if (selected.includes(id)) onChange(selected.filter((x) => x !== id))
    else onChange([...selected, id])
  }

  function remove(id: string) {
    if (disabled || soEu) return
    onChange(selected.filter((x) => x !== id))
  }

  const selectedMembros = selected
    .map((id) => membros.find((m) => m.id === id))
    .filter(Boolean) as MembroOpt[]

  return (
    <div className="relative">
      <label className="block text-xs font-semibold mb-1" style={{ color: muted }}>
        {label}
      </label>
      <div
        className="rounded-xl px-2.5 py-2 min-h-[42px]"
        style={{ background: bg, border, opacity: disabled ? 0.7 : 1 }}
      >
        <div className="flex flex-wrap gap-1.5 mb-1.5">
          {selectedMembros.map((m) => {
            const cor = m.roleCor || '#D4AF37'
            return (
              <span
                key={m.id}
                className="inline-flex items-center gap-1.5 pl-1 pr-1.5 py-0.5 rounded-full text-[11px]"
                style={{ background: `${cor}22`, color: text }}
              >
                <AvatarMembro membro={m} cor={cor} size={20} />
                <span className="font-medium max-w-[100px] truncate">
                  {m.id === euMesmoId ? 'Eu mesmo' : m.name}
                </span>
                {!soEu && !disabled && (
                  <button
                    type="button"
                    onClick={() => remove(m.id)}
                    className="p-0.5"
                    style={{ color: muted }}
                    aria-label="Remover"
                  >
                    <X size={12} />
                  </button>
                )}
              </span>
            )
          })}
        </div>
        {!soEu && !disabled && (
          <div className="relative flex items-center gap-1.5">
            <Search size={13} color={muted} />
            <input
              value={busca}
              onChange={(e) => {
                setBusca(e.target.value)
                setAberto(true)
              }}
              onFocus={() => setAberto(true)}
              placeholder={placeholder}
              className="flex-1 text-xs bg-transparent outline-none"
              style={{ color: text }}
            />
          </div>
        )}
      </div>
      {aberto && !soEu && !disabled && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-[110]"
            aria-label="Fechar"
            onClick={() => setAberto(false)}
          />
          <div
            className="absolute z-[111] left-0 right-0 mt-1 max-h-48 overflow-y-auto rounded-xl shadow-lg"
            style={{ background: isLight ? '#fff' : '#1a1a16', border }}
          >
            {lista.map((m) => {
              const cor = m.roleCor || '#D4AF37'
              const ativo = selected.includes(m.id)
              const cargo =
                m.roleNome || (m.cargo ? rotuloCargo(m.cargo) : null) || 'Membro'
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (m.id === euMesmoId && !selected.includes(m.id)) {
                      // Eu mesmo: adiciona
                      toggle(m.id)
                    } else {
                      toggle(m.id)
                    }
                    setBusca('')
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-left hover:opacity-90"
                  style={{
                    background: ativo ? 'rgba(212,175,55,0.12)' : 'transparent',
                  }}
                >
                  <AvatarMembro membro={m} cor={cor} size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate" style={{ color: text }}>
                      {m.id === euMesmoId ? 'Eu mesmo' : m.name}
                    </div>
                    <span
                      className="inline-block text-[9px] px-1.5 py-0.5 rounded-full font-bold"
                      style={{ background: `${cor}22`, color: cor }}
                    >
                      {cargo}
                    </span>
                  </div>
                  {ativo && (
                    <span className="text-[10px] font-bold" style={{ color: '#D4AF37' }}>
                      ✓
                    </span>
                  )}
                </button>
              )
            })}
            {lista.length === 0 && (
              <p className="text-xs px-3 py-3" style={{ color: muted }}>
                Nenhum membro encontrado
              </p>
            )}
          </div>
        </>
      )}
    </div>
  )
}

'use client'

import { useEffect, useState } from 'react'
import { UFS_BRASIL } from '@/lib/estados-brasil'
import { listarCidadesPorUf } from '@/lib/cidades-ibge'

type Props = {
  uf: string
  cidade: string
  onUfChange: (uf: string) => void
  onCidadeChange: (cidade: string) => void
  required?: boolean
  inputClassName?: string
  labelClassName?: string
  labelColor?: string
  ufLabel?: string
  cidadeLabel?: string
}

export function SelectCidadeUf({
  uf,
  cidade,
  onUfChange,
  onCidadeChange,
  required,
  inputClassName = 'input-glass w-full px-4 text-sm',
  labelClassName = 'block text-xs font-medium mb-1.5',
  labelColor = '#bbb',
  ufLabel = 'ESTADO',
  cidadeLabel = 'CIDADE',
}: Props) {
  const [cidades, setCidades] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [listaIndisponivel, setListaIndisponivel] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (!uf) {
      setCidades([])
      setListaIndisponivel(false)
      return
    }
    setLoading(true)
    setListaIndisponivel(false)
    listarCidadesPorUf(uf).then((lista) => {
      if (cancelled) return
      setCidades(lista)
      setListaIndisponivel(lista.length === 0)
      setLoading(false)
      if (cidade && lista.length > 0 && !lista.includes(cidade)) {
        // Mantém valor digitado/legado se a lista não trouxer match exato
      }
    })
    return () => {
      cancelled = true
    }
  }, [uf, cidade])

  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <label className={labelClassName} style={{ color: labelColor }}>
          {ufLabel}
        </label>
        <select
          value={uf}
          required={required}
          onChange={(e) => {
            onUfChange(e.target.value)
            onCidadeChange('')
          }}
          className={inputClassName}
          style={{ height: 48 }}
        >
          <option value="" style={{ background: '#111' }}>
            UF
          </option>
          {UFS_BRASIL.map((s) => (
            <option key={s} value={s} style={{ background: '#111' }}>
              {s}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className={labelClassName} style={{ color: labelColor }}>
          {cidadeLabel}
        </label>
        {cidades.length > 0 ? (
          <select
            value={cidade}
            required={required}
            disabled={!uf || loading}
            onChange={(e) => onCidadeChange(e.target.value)}
            className={inputClassName}
            style={{ height: 48 }}
          >
            <option value="" style={{ background: '#111' }}>
              {loading ? 'Carregando…' : 'Selecione'}
            </option>
            {cidade && !cidades.includes(cidade) && (
              <option value={cidade} style={{ background: '#111' }}>
                {cidade}
              </option>
            )}
            {cidades.map((c) => (
              <option key={c} value={c} style={{ background: '#111' }}>
                {c}
              </option>
            ))}
          </select>
        ) : (
          <>
            <input
              value={cidade}
              required={required}
              disabled={!uf}
              onChange={(e) => onCidadeChange(e.target.value)}
              placeholder={loading ? 'Carregando…' : 'Digite a cidade'}
              className={inputClassName}
              style={{ height: 48 }}
              spellCheck
            />
            {listaIndisponivel && !loading && uf ? (
              <p className="text-[11px] mt-1.5" style={{ color: labelColor }}>
                Lista de cidades indisponível no momento. Digite a cidade manualmente.
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}

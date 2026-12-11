'use client'

import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import type { AcaoDuplicado, LinhaImportCliente } from '@/lib/clientes-import/tipos'

type Props = {
  linhas: LinhaImportCliente[]
  onChangeLinha: (localId: string, patch: Partial<LinhaImportCliente>) => void
  isLight?: boolean
  /** Se true, mostra só linhas inválidas / com duplicado */
  soPendentes?: boolean
}

export function ClientImportPreview({
  linhas,
  onChangeLinha,
  isLight,
  soPendentes,
}: Props) {
  const visible = soPendentes
    ? linhas.filter((l) => !l.valido || l.duplicadoId)
    : linhas

  const border = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)'
  const text = isLight ? '#1E1E1E' : '#ddd'
  const muted = isLight ? '#666' : '#888'
  const headBg = isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.04)'

  if (!visible.length) {
    return (
      <p className="text-sm py-6 text-center" style={{ color: muted }}>
        Nenhuma linha para exibir.
      </p>
    )
  }

  return (
    <div className="overflow-x-auto rounded-xl" style={{ border: `1px solid ${border}` }}>
      <table className="w-full text-xs min-w-[720px]">
        <thead>
          <tr style={{ background: headBg, color: muted }}>
            <th className="text-left px-2 py-2 font-semibold">Status</th>
            <th className="text-left px-2 py-2 font-semibold">Nome</th>
            <th className="text-left px-2 py-2 font-semibold">CPF</th>
            <th className="text-left px-2 py-2 font-semibold">WhatsApp</th>
            <th className="text-left px-2 py-2 font-semibold">Cidade/UF</th>
            <th className="text-left px-2 py-2 font-semibold">Zona</th>
            <th className="text-left px-2 py-2 font-semibold">Duplicado</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((l) => (
            <tr
              key={l.localId}
              style={{
                borderTop: `1px solid ${border}`,
                background: !l.valido
                  ? 'rgba(239,68,68,0.06)'
                  : l.duplicadoId
                    ? 'rgba(245,158,11,0.06)'
                    : 'transparent',
              }}
            >
              <td className="px-2 py-1.5 align-top">
                {l.valido && !l.duplicadoId ? (
                  <CheckCircle2 size={14} color="#22C55E" />
                ) : (
                  <AlertCircle size={14} color={l.valido ? '#F59E0B' : '#EF4444'} />
                )}
                {(l.erros.length > 0 || l.avisos.length > 0) && (
                  <p className="text-[10px] mt-1" style={{ color: l.erros.length ? '#F87171' : muted }}>
                    {[...l.erros, ...l.avisos].join(' · ')}
                  </p>
                )}
              </td>
              <td className="px-2 py-1.5 align-top">
                <input
                  value={l.name}
                  onChange={(e) => onChangeLinha(l.localId, { name: e.target.value })}
                  className="input-glass w-full px-2 py-1 text-xs"
                  style={{ height: 30, color: text }}
                />
              </td>
              <td className="px-2 py-1.5 align-top">
                <input
                  value={l.cpf}
                  onChange={(e) => onChangeLinha(l.localId, { cpf: e.target.value })}
                  className="input-glass w-full px-2 py-1 text-xs"
                  style={{ height: 30, color: text }}
                />
              </td>
              <td className="px-2 py-1.5 align-top">
                <input
                  value={l.whatsapp || l.phone}
                  onChange={(e) =>
                    onChangeLinha(l.localId, {
                      whatsapp: e.target.value,
                      phone: e.target.value,
                    })
                  }
                  className="input-glass w-full px-2 py-1 text-xs"
                  style={{ height: 30, color: text }}
                />
              </td>
              <td className="px-2 py-1.5 align-top">
                <div className="flex gap-1">
                  <input
                    value={l.city}
                    onChange={(e) => onChangeLinha(l.localId, { city: e.target.value })}
                    placeholder="Cidade"
                    className="input-glass flex-1 px-2 py-1 text-xs"
                    style={{ height: 30, color: text }}
                  />
                  <input
                    value={l.state}
                    onChange={(e) =>
                      onChangeLinha(l.localId, { state: e.target.value.toUpperCase() })
                    }
                    placeholder="UF"
                    maxLength={2}
                    className="input-glass w-12 px-2 py-1 text-xs"
                    style={{ height: 30, color: text }}
                  />
                </div>
              </td>
              <td className="px-2 py-1.5 align-top">
                <select
                  value={l.zone}
                  onChange={(e) =>
                    onChangeLinha(l.localId, {
                      zone: e.target.value as LinhaImportCliente['zone'],
                    })
                  }
                  className="input-glass w-full px-2 py-1 text-xs"
                  style={{ height: 30 }}
                >
                  <option value="" style={{ background: '#111' }}>
                    —
                  </option>
                  <option value="rural" style={{ background: '#111' }}>
                    Rural
                  </option>
                  <option value="urban" style={{ background: '#111' }}>
                    Urbana
                  </option>
                </select>
              </td>
              <td className="px-2 py-1.5 align-top">
                {l.duplicadoId ? (
                  <div className="space-y-1">
                    <p className="text-[10px]" style={{ color: '#F59E0B' }}>
                      Já existe: {l.duplicadoNome || l.duplicadoId.slice(0, 8)}
                    </p>
                    <select
                      value={l.acaoDuplicado}
                      onChange={(e) =>
                        onChangeLinha(l.localId, {
                          acaoDuplicado: e.target.value as AcaoDuplicado,
                        })
                      }
                      className="input-glass w-full px-2 py-1 text-xs"
                      style={{ height: 30 }}
                    >
                      <option value="pular" style={{ background: '#111' }}>
                        Pular
                      </option>
                      <option value="atualizar" style={{ background: '#111' }}>
                        Atualizar dados
                      </option>
                      <option value="mesclar" style={{ background: '#111' }}>
                        Mesclar
                      </option>
                    </select>
                  </div>
                ) : (
                  <span style={{ color: muted }}>—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ClientImportResumo({
  linhas,
  saving,
}: {
  linhas: LinhaImportCliente[]
  saving?: boolean
}) {
  const validos = linhas.filter((l) => l.valido && !l.duplicadoId).length
  const dups = linhas.filter((l) => l.duplicadoId).length
  const erros = linhas.filter((l) => !l.valido).length
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs mb-3">
      {saving && <Loader2 size={14} className="animate-spin" color="#D4AF37" />}
      <span style={{ color: '#22C55E' }}>{validos} válidos</span>
      <span style={{ color: '#F59E0B' }}>{dups} duplicados</span>
      <span style={{ color: '#EF4444' }}>{erros} com erro</span>
      <span style={{ color: '#888' }}>{linhas.length} no total</span>
    </div>
  )
}

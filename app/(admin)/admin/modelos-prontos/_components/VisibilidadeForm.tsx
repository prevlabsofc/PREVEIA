'use client'

import { PLANOS_CONTEUDO, type VisibilidadeConteudo } from '@/lib/conteudo'

type Props = {
  value: VisibilidadeConteudo
  onChange: (v: VisibilidadeConteudo) => void
  acessosText: string
  onAcessosText: (v: string) => void
  isLight?: boolean
}

/** Form de visibilidade: Público / Liberado (planos) / Pessoas (UUID por linha). */
export function VisibilidadeForm({
  value,
  onChange,
  acessosText,
  onAcessosText,
  isLight = false,
}: Props) {
  const muted = isLight ? '#5E5E5E' : '#888'
  const text = isLight ? '#1E1E1E' : '#fff'

  function togglePlano(plano: string) {
    const set = new Set(value.planos_liberados)
    if (set.has(plano)) set.delete(plano)
    else set.add(plano)
    onChange({ ...value, planos_liberados: [...set] })
  }

  return (
    <div className="space-y-3">
      <p className="text-xs font-medium" style={{ color: muted }}>
        Visibilidade (combinações permitidas)
      </p>
      <label className="flex items-center gap-2 text-sm" style={{ color: text }}>
        <input
          type="checkbox"
          checked={value.vis_publico}
          onChange={(e) =>
            onChange({ ...value, vis_publico: e.target.checked })
          }
        />
        Público (todos autenticados)
      </label>
      <label className="flex items-center gap-2 text-sm" style={{ color: text }}>
        <input
          type="checkbox"
          checked={value.vis_liberado}
          onChange={(e) =>
            onChange({ ...value, vis_liberado: e.target.checked })
          }
        />
        Liberado (planos específicos ou quem comprou)
      </label>
      {value.vis_liberado && (
        <div className="flex flex-wrap gap-2 pl-6">
          {PLANOS_CONTEUDO.map((p) => (
            <label
              key={p}
              className="text-xs inline-flex items-center gap-1"
              style={{ color: muted }}
            >
              <input
                type="checkbox"
                checked={value.planos_liberados.includes(p)}
                onChange={() => togglePlano(p)}
              />
              {p}
            </label>
          ))}
        </div>
      )}
      <label className="flex items-center gap-2 text-sm" style={{ color: text }}>
        <input
          type="checkbox"
          checked={value.vis_pessoas}
          onChange={(e) =>
            onChange({ ...value, vis_pessoas: e.target.checked })
          }
        />
        Pessoas específicas (contas ou escritórios)
      </label>
      {value.vis_pessoas && (
        <textarea
          className="input-glass w-full text-xs min-h-[72px] p-2"
          placeholder={
            'Uma linha por alvo:\nlawyer:<uuid>\noffice:<uuid>'
          }
          value={acessosText}
          onChange={(e) => onAcessosText(e.target.value)}
        />
      )}
    </div>
  )
}

export function acessosTextParaBody(
  text: string,
): { lawyer_id?: string; office_id?: string }[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const lower = line.toLowerCase()
      if (lower.startsWith('lawyer:')) {
        return { lawyer_id: line.slice(7).trim() }
      }
      if (lower.startsWith('office:')) {
        return { office_id: line.slice(7).trim() }
      }
      // UUID puro = lawyer
      return { lawyer_id: line }
    })
    .filter((a) => a.lawyer_id || a.office_id)
}

export function acessosParaText(
  acessos: { lawyer_id?: string | null; office_id?: string | null }[],
): string {
  return acessos
    .map((a) => {
      if (a.office_id) return `office:${a.office_id}`
      if (a.lawyer_id) return `lawyer:${a.lawyer_id}`
      return ''
    })
    .filter(Boolean)
    .join('\n')
}

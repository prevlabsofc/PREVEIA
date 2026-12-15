'use client'

import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { X } from 'lucide-react'
import {
  listarCamposModeloPreenchimento,
  nomeSugeridoModelo,
} from '@/lib/modelos-preenchimento/schema-campos'
import {
  extrairConteudoSavavel,
  type EstadoFormularioModelo,
} from '@/lib/modelos-preenchimento/extrair'
import {
  aplicarMarcadoresLgpd,
  contextoLgpdDoForm,
  varrerTextoLgpd,
  type AchadoLgpd,
} from '@/lib/modelos-preenchimento/lgpd'

type Props = {
  aberto: boolean
  onFechar: () => void
  isLight: boolean
  tipoPeca: string
  estado: EstadoFormularioModelo
  onSalvo: () => void
}

export function DrawerSalvarModeloPreenchimento({
  aberto,
  onFechar,
  isLight,
  tipoPeca,
  estado,
  onSalvo,
}: Props) {
  const metas = useMemo(
    () => listarCamposModeloPreenchimento(tipoPeca),
    [tipoPeca],
  )
  const salvaveis = metas.filter(m => m.salvavelEmModelo !== false)
  const bloqueados = metas.filter(m => m.salvavelEmModelo === false)

  const [nome, setNome] = useState('')
  const [padrao, setPadrao] = useState(false)
  const [compartilhado, setCompartilhado] = useState(false)
  const [marcadosTexto, setMarcadosTexto] = useState<Record<string, boolean>>({})
  const [marcadosMarc, setMarcadosMarc] = useState<Record<string, boolean>>({})
  const [lgpd, setLgpd] = useState<Record<string, AchadoLgpd[]>>({})
  const [textosSanitizados, setTextosSanitizados] = useState<Record<string, string>>(
    {},
  )
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [dupId, setDupId] = useState<string | null>(null)

  useEffect(() => {
    if (!aberto) return
    setNome(nomeSugeridoModelo(tipoPeca))
    setErro(null)
    setDupId(null)
    const t: Record<string, boolean> = {}
    const m: Record<string, boolean> = {}
    for (const c of salvaveis) {
      if (c.salvavelEmModelo === 'texto') t[c.key] = true
      if (c.salvavelEmModelo === 'marcacao') m[c.key] = true
    }
    setMarcadosTexto(t)
    setMarcadosMarc(m)
    const ctx = contextoLgpdDoForm(estado.formData)
    const achadosMap: Record<string, AchadoLgpd[]> = {}
    const sanit: Record<string, string> = {}
    const draft = extrairConteudoSavavel(tipoPeca, estado)
    for (const [key, val] of Object.entries(draft.textos)) {
      const achados = varrerTextoLgpd(key, val, ctx)
      achadosMap[key] = achados
      sanit[key] = achados.length ? aplicarMarcadoresLgpd(val, achados) : val
    }
    setLgpd(achadosMap)
    setTextosSanitizados(sanit)
  }, [aberto, tipoPeca, salvaveis, estado])

  if (!aberto) return null

  async function enviar(substituir: boolean) {
    setSalvando(true)
    setErro(null)
    try {
      const textosKeys = Object.keys(marcadosTexto).filter(k => marcadosTexto[k])
      const marcKeys = Object.keys(marcadosMarc).filter(k => marcadosMarc[k])
      const base = extrairConteudoSavavel(tipoPeca, estado, {
        textos: textosKeys,
        marcacoes: marcKeys,
      })
      const textos: Record<string, string> = {}
      for (const k of Object.keys(base.textos)) {
        textos[k] = textosSanitizados[k] ?? base.textos[k]
      }
      const res = await fetch('/api/modelos-preenchimento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo_peca: tipoPeca,
          nome,
          conteudo: { textos, marcacoes: base.marcacoes },
          padrao,
          compartilhado,
          substituir,
          substituir_id: dupId,
        }),
      })
      const json = (await res.json()) as {
        error?: string
        duplicateId?: string
      }
      if (res.status === 409 && json.error === 'duplicate') {
        setDupId(json.duplicateId || null)
        setErro('Já existe um modelo com este nome.')
        return
      }
      if (!res.ok) {
        setErro(json.error || 'Não foi possível salvar.')
        return
      }
      onSalvo()
      onFechar()
    } finally {
      setSalvando(false)
    }
  }

  const painelBg = isLight ? '#FBF7EE' : '#121212'
  const border = isLight ? '#EDEDED' : 'rgba(255,255,255,0.08)'
  const estadoTextos = extrairConteudoSavavel(tipoPeca, estado).textos
  const ctx = contextoLgpdDoForm(estado.formData)

  return (
    <div
      className="fixed inset-0 z-[300] flex justify-end"
      role="presentation"
      onClick={onFechar}
    >
      <h2 className="sr-only">Salvar modelo de preenchimento</h2>
      <div
        className="w-full max-w-md h-full overflow-y-auto shadow-2xl p-5"
        style={{ background: painelBg, borderLeft: `1px solid ${border}` }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <span
            className="font-bold text-sm"
            style={{ color: isLight ? '#1E1E1E' : '#fff' }}
          >
            Salvar como modelo
          </span>
          <button type="button" onClick={onFechar} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <label className="block text-xs font-medium mb-1" style={{ color: '#888' }}>
          Nome do modelo *
        </label>
        <input
          className="input-glass w-full mb-4"
          value={nome}
          onChange={e => setNome(e.target.value)}
        />

        <p className="text-xs font-bold mb-2" style={{ color: '#D4AF37' }}>
          Será salvo
        </p>
        <ul className="space-y-1 mb-4 max-h-48 overflow-y-auto">
          {salvaveis
            .filter(c => c.salvavelEmModelo === 'texto')
            .map(c => (
              <li key={c.key} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={marcadosTexto[c.key] !== false}
                  onChange={e =>
                    setMarcadosTexto(p => ({ ...p, [c.key]: e.target.checked }))
                  }
                />
                <span>{c.label}</span>
              </li>
            ))}
          {salvaveis
            .filter(c => c.salvavelEmModelo === 'marcacao')
            .map(c => (
              <li key={c.key} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={marcadosMarc[c.key] !== false}
                  onChange={e =>
                    setMarcadosMarc(p => ({ ...p, [c.key]: e.target.checked }))
                  }
                />
                <span>{c.label}</span>
              </li>
            ))}
        </ul>

        <details className="mb-4">
          <summary className="text-xs cursor-pointer" style={{ color: '#888' }}>
            Não será salvo (dados do cliente)
          </summary>
          <ul className="mt-2 text-[11px] space-y-0.5 max-h-32 overflow-y-auto opacity-80">
            {bloqueados.slice(0, 40).map(c => (
              <li key={c.key}>{c.label}</li>
            ))}
          </ul>
        </details>

        {Object.entries(lgpd).some(([, a]) => a.length > 0) ? (
          <PainelLgpd
            lgpd={lgpd}
            textosSanitizados={textosSanitizados}
            setTextosSanitizados={setTextosSanitizados}
            estadoTextos={estadoTextos}
            ctx={ctx}
          />
        ) : null}

        <label className="flex items-center gap-2 text-sm mb-2">
          <input
            type="checkbox"
            checked={padrao}
            onChange={e => setPadrao(e.target.checked)}
          />
          Usar como padrão para esta peça
        </label>
        <label className="flex items-center gap-2 text-sm mb-4">
          <input
            type="checkbox"
            checked={compartilhado}
            onChange={e => setCompartilhado(e.target.checked)}
          />
          Compartilhar com o escritório
        </label>

        {erro ? (
          <p className="text-xs text-red-500 mb-3">{erro}</p>
        ) : null}

        <div className="flex flex-col gap-2">
          {dupId ? (
            <>
              <button
                type="button"
                className="peticao-btn-primary w-full"
                disabled={salvando}
                onClick={() => void enviar(true)}
              >
                Substituir
              </button>
              <button
                type="button"
                className="peticao-btn-outline-gold w-full"
                disabled={salvando}
                onClick={() => {
                  setDupId(null)
                  setNome(n => `${n} (cópia)`)
                }}
              >
                Salvar como novo
              </button>
            </>
          ) : (
            <button
              type="button"
              className="peticao-btn-primary w-full"
              disabled={salvando || !nome.trim()}
              onClick={() => void enviar(false)}
            >
              Salvar modelo
            </button>
          )}
          <button
            type="button"
            className="peticao-btn-outline-gold w-full"
            onClick={onFechar}
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}

function PainelLgpd({
  lgpd,
  textosSanitizados,
  setTextosSanitizados,
  estadoTextos,
  ctx,
}: {
  lgpd: Record<string, AchadoLgpd[]>
  textosSanitizados: Record<string, string>
  setTextosSanitizados: Dispatch<SetStateAction<Record<string, string>>>
  estadoTextos: Record<string, string>
  ctx: ReturnType<typeof contextoLgpdDoForm>
}) {
  return (
    <div
      className="mb-4 p-3 rounded-xl text-xs"
      style={{
        background: 'rgba(239,68,68,0.08)',
        border: '1px solid rgba(239,68,68,0.25)',
      }}
    >
      <p className="font-bold mb-2">Este texto contém dados do cliente</p>
      {Object.entries(lgpd).map(([campo, achados]) =>
        achados.length ? (
          <div key={campo} className="mb-2">
            <p className="opacity-80">{campo}</p>
            {achados.map((a, i) => (
              <span
                key={i}
                className="inline-block mr-1 px-1 rounded bg-red-500/20"
              >
                {a.trecho}
              </span>
            ))}
            <button
              type="button"
              className="block mt-1 underline text-[11px]"
              onClick={() => {
                const original = estadoTextos[campo] || ''
                const novos = varrerTextoLgpd(campo, original, ctx)
                setTextosSanitizados(p => ({
                  ...p,
                  [campo]: aplicarMarcadoresLgpd(original, novos),
                }))
              }}
            >
              Trocar por marcador
            </button>
            <button
              type="button"
              className="block mt-1 underline text-[11px] opacity-70"
              onClick={() => {
                setTextosSanitizados(p => ({
                  ...p,
                  [campo]: estadoTextos[campo] || '',
                }))
              }}
            >
              Desfazer substituição
            </button>
          </div>
        ) : null,
      )}
    </div>
  )
}
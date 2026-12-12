'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Loader2, RefreshCw, Upload } from 'lucide-react'
import {
  avisoAbaixoTabelaOab,
  mensagemFalhaConsultaOab,
  percentualMinimoTabela,
  resumirItensPrevidenciarios,
  UFS_BRASIL,
  valorMinimoTabela,
  type OabTabela,
} from '@/lib/contratos/oab-tabelas'

type Props = {
  uf: string
  onUfChange: (uf: string) => void
  percentuaisEscolhidos: number[]
  valorFixo?: number | null
  itemAplicado: string
  onItemAplicadoChange: (v: string) => void
  onTabelaChange?: (t: OabTabela | null) => void
  isLight?: boolean
  tentouGerar?: boolean
  erro?: boolean
  inputCls: string
}

export function OabTabelaSeccional({
  uf,
  onUfChange,
  percentuaisEscolhidos,
  valorFixo,
  itemAplicado,
  onItemAplicadoChange,
  onTabelaChange,
  isLight = false,
  tentouGerar = false,
  erro = false,
  inputCls,
}: Props) {
  const [tabela, setTabela] = useState<OabTabela | null>(null)
  const [loading, setLoading] = useState(false)
  const [aviso, setAviso] = useState('')
  const [manualPct, setManualPct] = useState('')
  const [manualValor, setManualValor] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const [extraindoPdf, setExtraindoPdf] = useState(false)

  const consultar = useCallback(
    async (u: string, forcar = false) => {
      if (!u) {
        setTabela(null)
        onTabelaChange?.(null)
        return
      }
      setLoading(true)
      setAviso('')
      try {
        const res = await fetch('/api/oab-tabelas/consultar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uf: u, forcar }),
        })
        const data = await res.json()
        if (data.tabela) {
          setTabela(data.tabela)
          onTabelaChange?.(data.tabela)
          setAviso('')
        } else {
          setTabela(null)
          onTabelaChange?.(null)
          setAviso(data.aviso || mensagemFalhaConsultaOab(u))
        }
      } catch {
        setTabela(null)
        onTabelaChange?.(null)
        setAviso(mensagemFalhaConsultaOab(u))
      } finally {
        setLoading(false)
      }
    },
    [onTabelaChange],
  )

  useEffect(() => {
    if (uf) void consultar(uf)
  }, [uf, consultar])

  async function anexarPdf(file: File) {
    if (!uf) return
    setExtraindoPdf(true)
    setAviso('')
    try {
      const fd = new FormData()
      fd.set('uf', uf)
      fd.set('file', file)
      const res = await fetch('/api/oab-tabelas/extrair-pdf', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) {
        setAviso(data.error || 'Falha ao extrair PDF')
        return
      }
      if (data.tabela) {
        setTabela(data.tabela)
        onTabelaChange?.(data.tabela)
      }
    } catch {
      setAviso('Falha ao enviar o PDF')
    } finally {
      setExtraindoPdf(false)
    }
  }

  const pctMin = tabela ? percentualMinimoTabela(tabela.itens) : null
  const valMin = tabela ? valorMinimoTabela(tabela.itens) : null
  const abaixoPct =
    pctMin != null &&
    percentuaisEscolhidos.some((p) => p > 0 && p < pctMin)
  const abaixoValor =
    valMin != null && valorFixo != null && valorFixo > 0 && valorFixo < valMin

  const muted = isLight ? '#5E5E5E' : '#888'
  const border = isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.08)'

  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs text-gray-400 mb-1">
          Tabela de honorários da OAB (seccional)
        </label>
        <div className="flex gap-2">
          <select
            value={uf}
            onChange={(e) => onUfChange(e.target.value.toUpperCase())}
            className={`${inputCls}${tentouGerar && erro ? ' input-erro' : ''}`}
            style={{ height: 44, flex: 1 }}
          >
            <option value="" style={{ background: '#111' }}>
              Selecionar UF...
            </option>
            {UFS_BRASIL.map((u) => (
              <option key={u} value={u} style={{ background: '#111' }}>
                OAB/{u}
              </option>
            ))}
          </select>
          <button
            type="button"
            title="Reconsultar site oficial"
            disabled={!uf || loading}
            onClick={() => void consultar(uf, true)}
            className="px-3 rounded-xl flex items-center justify-center"
            style={{
              border,
              color: '#D4AF37',
              opacity: !uf || loading ? 0.5 : 1,
            }}
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
          </button>
        </div>
      </div>

      {loading && (
        <p className="text-[11px] flex items-center gap-1.5" style={{ color: muted }}>
          <Loader2 size={12} className="animate-spin" /> Consultando tabela da OAB/{uf}…
        </p>
      )}

      {aviso && !loading && (
        <div
          className="rounded-xl p-3 text-xs space-y-2"
          style={{
            background: 'rgba(239,68,68,0.08)',
            border: '1px solid rgba(239,68,68,0.25)',
            color: isLight ? '#991B1B' : '#FCA5A5',
          }}
        >
          <p className="font-medium">{aviso}</p>
          <p style={{ color: muted }}>
            Informe os valores mínimos manualmente ou anexe o PDF da tabela — a IA extrai os itens.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              placeholder="% mínimo"
              value={manualPct}
              onChange={(e) => setManualPct(e.target.value)}
              className={inputCls}
              style={{ height: 36 }}
            />
            <input
              type="number"
              placeholder="R$ mínimo"
              value={manualValor}
              onChange={(e) => setManualValor(e.target.value)}
              className={inputCls}
              style={{ height: 36 }}
            />
          </div>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={extraindoPdf || !uf}
            className="flex items-center gap-1.5 text-[11px] font-semibold"
            style={{ color: '#D4AF37' }}
          >
            {extraindoPdf ? (
              <Loader2 size={12} className="animate-spin" />
            ) : (
              <Upload size={12} />
            )}
            Anexar PDF da tabela OAB/{uf || 'XX'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void anexarPdf(f)
              e.target.value = ''
            }}
          />
          {(manualPct || manualValor) && (
            <button
              type="button"
              className="text-[11px] underline"
              style={{ color: muted }}
              onClick={() => {
                const itens = [
                  {
                    nome: 'Informado pelo advogado',
                    ambito: 'ambos',
                    percentual_minimo: manualPct ? Number(manualPct) : null,
                    valor_minimo: manualValor ? Number(manualValor) : null,
                  },
                ]
                const fake: OabTabela = {
                  id: 'manual',
                  uf,
                  ano: new Date().getFullYear(),
                  nome: `Valores manuais OAB/${uf}`,
                  itens,
                  fonte_url: null,
                  consultado_em: new Date().toISOString(),
                  verificado_por: null,
                }
                setTabela(fake)
                onTabelaChange?.(fake)
                setAviso('')
              }}
            >
              Usar valores informados
            </button>
          )}
        </div>
      )}

      {tabela && !loading && (
        <div
          className="rounded-xl p-3 text-xs space-y-2"
          style={{
            background: isLight ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)',
            border,
          }}
        >
          <div className="font-semibold" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
            {tabela.nome || `Tabela OAB/${tabela.uf}`} ({tabela.ano})
          </div>
          <pre
            className="whitespace-pre-wrap font-sans leading-relaxed"
            style={{ color: muted }}
          >
            {resumirItensPrevidenciarios(tabela.itens)}
          </pre>
          <div className="flex flex-wrap gap-x-3 gap-y-1" style={{ color: muted }}>
            {tabela.fonte_url && (
              <a
                href={tabela.fonte_url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
                style={{ color: '#D4AF37' }}
              >
                Fonte oficial
              </a>
            )}
            <span>
              Consultado em{' '}
              {new Date(tabela.consultado_em).toLocaleDateString('pt-BR')}
            </span>
          </div>
          <div>
            <label className="block text-[10px] mb-1" style={{ color: muted }}>
              Item aplicado (referência no contrato)
            </label>
            <input
              value={itemAplicado}
              onChange={(e) => onItemAplicadoChange(e.target.value)}
              placeholder="Ex.: ação previdenciária judicial — % mínimo"
              className={inputCls}
              style={{ height: 36 }}
            />
          </div>
        </div>
      )}

      {(abaixoPct || abaixoValor) && uf && (
        <div
          className="flex items-start gap-2 rounded-xl p-3 text-xs"
          style={{
            background: 'rgba(245,158,11,0.1)',
            border: '1px solid rgba(245,158,11,0.35)',
            color: isLight ? '#92400E' : '#FCD34D',
          }}
        >
          <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
          <span>{avisoAbaixoTabelaOab(uf)}</span>
        </div>
      )}
    </div>
  )
}

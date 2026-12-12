'use client'

import { useCallback, useState } from 'react'
import {
  AlertTriangle,
  Check,
  FileUp,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react'
import type {
  CnisIndicadorExtraido,
  CnisRemuneracaoExtraida,
  CnisVinculoExtraido,
} from '@/lib/cnis'
import { cnisParaVinculosCalculo, resumoCalculosCnis } from '@/lib/cnis'
import type { VinculoCnis } from '@/lib/calculos-previdenciarios'

type Props = {
  clientId?: string | null
  der?: string | null
  carenciaExigidaMeses?: number
  isLight?: boolean
  onAplicar: (payload: {
    vinculos: VinculoCnis[]
    vinculosRaw: CnisVinculoExtraido[]
    remuneracoes: CnisRemuneracaoExtraida[]
    indicadores: CnisIndicadorExtraido[]
    tempoTexto: string
    extracaoId?: string | null
  }) => void
}

type Fase = 'idle' | 'enviando' | 'revisao' | 'erro'

export function CnisUploadRevisao({
  clientId,
  der,
  carenciaExigidaMeses = 180,
  isLight = false,
  onAplicar,
}: Props) {
  const [fase, setFase] = useState<Fase>('idle')
  const [erro, setErro] = useState('')
  const [avisos, setAvisos] = useState<string[]>([])
  const [usouHaiku, setUsouHaiku] = useState(false)
  const [extracaoId, setExtracaoId] = useState<string | null>(null)
  const [vinculos, setVinculos] = useState<CnisVinculoExtraido[]>([])
  const [remuneracoes, setRemuneracoes] = useState<CnisRemuneracaoExtraida[]>([])
  const [indicadores, setIndicadores] = useState<CnisIndicadorExtraido[]>([])
  const [meta, setMeta] = useState<{ nit?: string | null; nome?: string | null }>({})

  const muted = isLight ? '#5E5E5E' : '#888'
  const border = isLight ? '1px solid #E5E5E5' : '1px solid rgba(255,255,255,0.1)'
  const inputBg = isLight ? '#fff' : 'rgba(255,255,255,0.04)'

  const onFile = useCallback(
    async (file: File | null) => {
      if (!file) return
      setFase('enviando')
      setErro('')
      try {
        const fd = new FormData()
        fd.append('pdf', file)
        if (clientId) fd.append('clientId', clientId)
        const res = await fetch('/api/cnis/extrair', { method: 'POST', body: fd })
        const data = (await res.json()) as {
          error?: string
          extracaoId?: string
          nit?: string | null
          nome_segurado?: string | null
          vinculos?: CnisVinculoExtraido[]
          remuneracoes?: CnisRemuneracaoExtraida[]
          indicadores?: CnisIndicadorExtraido[]
          avisos?: string[]
          usouHaiku?: boolean
        }
        if (!res.ok) throw new Error(data.error || `Falha ao extrair CNIS (${res.status})`)
        setVinculos(data.vinculos || [])
        setRemuneracoes(data.remuneracoes || [])
        setIndicadores(data.indicadores || [])
        setAvisos(data.avisos || [])
        setUsouHaiku(Boolean(data.usouHaiku))
        setExtracaoId(data.extracaoId || null)
        setMeta({ nit: data.nit, nome: data.nome_segurado })
        setFase('revisao')
      } catch (e) {
        setErro(e instanceof Error ? e.message : 'Erro ao processar CNIS')
        setFase('erro')
      }
    },
    [clientId],
  )

  function atualizarVinculo(i: number, patch: Partial<CnisVinculoExtraido>) {
    setVinculos((prev) => prev.map((v, idx) => (idx === i ? { ...v, ...patch, fonte: 'manual' } : v)))
  }

  function removerVinculo(i: number) {
    setVinculos((prev) => prev.filter((_, idx) => idx !== i))
  }

  function addVinculo() {
    setVinculos((prev) => [
      ...prev,
      { empregador: '', inicio: null, fim: null, fonte: 'manual' },
    ])
  }

  function atualizarRem(i: number, patch: Partial<CnisRemuneracaoExtraida>) {
    setRemuneracoes((prev) =>
      prev.map((r, idx) => (idx === i ? { ...r, ...patch, fonte: 'manual' } : r)),
    )
  }

  function removerRem(i: number) {
    setRemuneracoes((prev) => prev.filter((_, idx) => idx !== i))
  }

  function aplicar() {
    const derIso = der || new Date().toISOString().slice(0, 10)
    const calc = resumoCalculosCnis({
      vinculos,
      remuneracoes,
      der: derIso,
      carenciaExigidaMeses,
    })
    const anos = calc.tempo.anosCompletos
    const meses = calc.tempo.mesesCompletos % 12
    const tempoTexto =
      meses > 0 ? `${anos} anos e ${meses} meses` : `${anos} anos`
    onAplicar({
      vinculos: cnisParaVinculosCalculo(vinculos),
      vinculosRaw: vinculos,
      remuneracoes,
      indicadores,
      tempoTexto,
      extracaoId,
    })
  }

  const preview =
    fase === 'revisao'
      ? resumoCalculosCnis({
          vinculos,
          remuneracoes,
          der: der || new Date().toISOString().slice(0, 10),
          carenciaExigidaMeses,
        })
      : null

  return (
    <div
      className="rounded-2xl p-4 space-y-3"
      style={{
        background: isLight ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.03)',
        border,
      }}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h3 className="text-sm font-bold" style={{ color: isLight ? '#18213A' : '#F5F0E6' }}>
            CNIS — leitura completa
          </h3>
          <p className="text-[11px]" style={{ color: muted }}>
            Extração por código (+ Haiku só em trechos difíceis). Revise antes de usar.
          </p>
        </div>
        <label
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-semibold cursor-pointer"
          style={{
            background: 'rgba(212,175,55,0.15)',
            border: '1px solid rgba(212,175,55,0.35)',
            color: '#D4AF37',
            opacity: fase === 'enviando' ? 0.6 : 1,
          }}
        >
          {fase === 'enviando' ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <FileUp size={14} />
          )}
          {fase === 'enviando' ? 'Lendo PDF…' : 'Enviar PDF do CNIS'}
          <input
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            disabled={fase === 'enviando'}
            onChange={(e) => void onFile(e.target.files?.[0] || null)}
          />
        </label>
      </div>

      {(fase === 'erro' || erro) && (
        <p className="text-[12px] flex items-start gap-1.5" style={{ color: '#EF4444' }}>
          <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
          {erro}
        </p>
      )}

      {fase === 'revisao' && (
        <>
          {(meta.nome || meta.nit || usouHaiku || avisos.length > 0) && (
            <div className="text-[11px] space-y-1" style={{ color: muted }}>
              {meta.nome && <p>Segurado: {meta.nome}</p>}
              {meta.nit && <p>NIT: {meta.nit}</p>}
              {usouHaiku && <p style={{ color: '#D4AF37' }}>Haiku usado como apoio em trechos difíceis.</p>}
              {avisos.map((a) => (
                <p key={a}>• {a}</p>
              ))}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-[12px] min-w-[520px]">
              <thead>
                <tr style={{ color: muted, borderBottom: border }}>
                  <th className="text-left py-2 font-medium">Empregador</th>
                  <th className="text-left py-2 font-medium w-28">Início</th>
                  <th className="text-left py-2 font-medium w-28">Fim</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody>
                {vinculos.map((v, i) => (
                  <tr key={i} style={{ borderBottom: border }}>
                    <td className="py-1.5 pr-2">
                      <input
                        className="w-full px-2 py-1 rounded-lg outline-none"
                        style={{ background: inputBg, color: isLight ? '#18213A' : '#fff' }}
                        value={v.empregador}
                        onChange={(e) => atualizarVinculo(i, { empregador: e.target.value })}
                      />
                    </td>
                    <td className="py-1.5 pr-2">
                      <input
                        type="date"
                        className="w-full px-1 py-1 rounded-lg outline-none"
                        style={{ background: inputBg, color: isLight ? '#18213A' : '#fff' }}
                        value={v.inicio || ''}
                        onChange={(e) => atualizarVinculo(i, { inicio: e.target.value || null })}
                      />
                    </td>
                    <td className="py-1.5 pr-2">
                      <input
                        type="date"
                        className="w-full px-1 py-1 rounded-lg outline-none"
                        style={{ background: inputBg, color: isLight ? '#18213A' : '#fff' }}
                        value={v.fim || ''}
                        onChange={(e) => atualizarVinculo(i, { fim: e.target.value || null })}
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        aria-label="Remover vínculo"
                        onClick={() => removerVinculo(i)}
                        style={{ color: muted }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button
              type="button"
              onClick={addVinculo}
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold"
              style={{ color: '#D4AF37' }}
            >
              <Plus size={12} /> Vínculo
            </button>
          </div>

          {remuneracoes.length > 0 && (
            <details className="text-[12px]">
              <summary className="cursor-pointer font-semibold" style={{ color: muted }}>
                Remunerações ({remuneracoes.length} competências)
              </summary>
              <div className="mt-2 max-h-40 overflow-y-auto space-y-1">
                {remuneracoes.slice(0, 120).map((r, i) => (
                  <div key={`${r.competencia}-${i}`} className="flex gap-2 items-center">
                    <input
                      className="w-24 px-2 py-1 rounded-lg outline-none"
                      style={{ background: inputBg, color: isLight ? '#18213A' : '#fff' }}
                      value={r.competencia}
                      onChange={(e) => atualizarRem(i, { competencia: e.target.value })}
                    />
                    <input
                      type="number"
                      step="0.01"
                      className="w-28 px-2 py-1 rounded-lg outline-none"
                      style={{ background: inputBg, color: isLight ? '#18213A' : '#fff' }}
                      value={r.valor ?? ''}
                      onChange={(e) =>
                        atualizarRem(i, {
                          valor: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                    />
                    <button type="button" onClick={() => removerRem(i)} style={{ color: muted }}>
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </details>
          )}

          {indicadores.length > 0 && (
            <div className="text-[11px]" style={{ color: muted }}>
              <p className="font-semibold mb-1">Indicadores / pendências</p>
              <ul className="space-y-0.5">
                {indicadores.map((ind, i) => (
                  <li key={`${ind.codigo}-${i}`}>
                    <span style={{ color: '#D4AF37' }}>{ind.codigo}</span>
                    {ind.descricao ? ` — ${ind.descricao}` : ''}
                    {ind.competencia ? ` (${ind.competencia})` : ''}
                    {ind.empregador ? ` · ${ind.empregador}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {preview && (
            <p className="text-[11px]" style={{ color: muted }}>
              Prévia: {preview.tempo.anosCompletos}a {preview.tempo.mesesCompletos % 12}m · carência
              por competências: {preview.carenciaPorCompetencias.meses}/
              {preview.carenciaPorCompetencias.exigida} · por vínculos:{' '}
              {preview.carenciaPorVinculos.meses}/{preview.carenciaPorVinculos.exigida}
            </p>
          )}

          <button
            type="button"
            onClick={aplicar}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12px] font-bold"
            style={{ background: '#D4AF37', color: '#18213A' }}
          >
            <Check size={14} /> Usar na análise / cálculos
          </button>
        </>
      )}
    </div>
  )
}

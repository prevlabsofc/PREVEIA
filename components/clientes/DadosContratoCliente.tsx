'use client'

import { useEffect, useRef, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { Check, FileSignature, Loader2 } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import {
  digitosParaCentavos,
  formatarCentavosBRL,
  centavosParaReais,
} from '@/lib/formatar-moeda'
import {
  ETAPAS_HONORARIO,
  blocoTemDados,
  blocosIniciais,
  formatarPercentualInput,
  parsePercentualInput,
  rowParaBloco,
  type HonorarioBlocoForm,
  type TipoHonorarioFee,
} from '@/lib/contract-fees'
import type { Database } from '@/lib/supabase/database.types'

interface Props {
  clientId: string
  isLight?: boolean
}

type StatusSalva = 'idle' | 'salvando' | 'salvo' | 'erro'

export function DadosContratoCliente({ clientId, isLight = false }: Props) {
  const [blocos, setBlocos] = useState<HonorarioBlocoForm[]>(blocosIniciais())
  const [status, setStatus] = useState<StatusSalva>('idle')
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(true)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const snapshot = useRef('')

  const corTexto = isLight ? '#1E1E1E' : '#fff'
  const corMuted = isLight ? '#5E5E5E' : '#888'
  const labelCls = 'block text-[10px] font-bold tracking-widest mb-1.5'
  const inputCls = 'input-glass w-full px-3 text-sm'

  useEffect(() => {
    let cancelado = false
    async function carregar() {
      setCarregando(true)
      const supabase = createBrowserClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      )
      const { data, error } = await supabase
        .from('contract_fees')
        .select('id, client_id, contract_id, etapa, tipo, valor, descricao')
        .eq('client_id', clientId)
        .is('contract_id', null)

      if (cancelado) return
      if (error) {
        console.error('[DadosContratoCliente]', error.message)
        setBlocos(blocosIniciais())
        snapshot.current = JSON.stringify(blocosIniciais())
        setCarregando(false)
        return
      }

      const porEtapa = new Map((data || []).map((r) => [r.etapa, r]))
      const next = ETAPAS_HONORARIO.map(({ etapa }) =>
        rowParaBloco(porEtapa.get(etapa) as any, etapa)
      )
      setBlocos(next)
      snapshot.current = JSON.stringify(next)
      setCarregando(false)
    }
    void carregar()
    return () => {
      cancelado = true
      if (timer.current) clearTimeout(timer.current)
    }
  }, [clientId])

  async function persistir(atual: HonorarioBlocoForm[]) {
    const chave = JSON.stringify(atual)
    if (chave === snapshot.current) {
      setStatus('idle')
      return
    }
    setStatus('salvando')
    setErro('')
    const supabase = createBrowserClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )

    const { data: existentes, error: errSelect } = await supabase
      .from('contract_fees')
      .select('id, etapa')
      .eq('client_id', clientId)
      .is('contract_id', null)

    if (errSelect) {
      setStatus('erro')
      setErro(errSelect.message || 'Não foi possível salvar.')
      return
    }

    const idPorEtapa = new Map((existentes || []).map((r) => [r.etapa, r.id]))

    for (const b of atual) {
      const id = idPorEtapa.get(b.etapa)
      const tem = blocoTemDados(b)
      const payload = {
        client_id: clientId,
        contract_id: null as null,
        etapa: b.etapa,
        tipo: (b.tipo || null) as TipoHonorarioFee | null,
        valor: b.valor,
        descricao: b.descricao.trim() || null,
        updated_at: new Date().toISOString(),
      }

      if (!tem) {
        if (id) {
          const { error } = await supabase.from('contract_fees').delete().eq('id', id)
          if (error) {
            setStatus('erro')
            setErro(error.message || 'Não foi possível salvar.')
            return
          }
        }
        continue
      }

      if (id) {
        const { error } = await supabase.from('contract_fees').update(payload).eq('id', id)
        if (error) {
          setStatus('erro')
          setErro(error.message || 'Não foi possível salvar.')
          return
        }
      } else {
        const { error } = await supabase.from('contract_fees').insert(payload)
        if (error) {
          setStatus('erro')
          setErro(error.message || 'Não foi possível salvar.')
          return
        }
      }
    }

    snapshot.current = chave
    setStatus('salvo')
    setTimeout(() => setStatus((s) => (s === 'salvo' ? 'idle' : s)), 1800)
  }

  function agendarSalvar(next: HonorarioBlocoForm[]) {
    setBlocos(next)
    if (timer.current) clearTimeout(timer.current)
    setStatus('salvando')
    timer.current = setTimeout(() => {
      void persistir(next)
    }, 700)
  }

  function patchBloco(etapa: HonorarioBlocoForm['etapa'], patch: Partial<HonorarioBlocoForm>) {
    const next = blocos.map((b) => (b.etapa === etapa ? { ...b, ...patch } : b))
    agendarSalvar(next)
  }

  function onTipoChange(etapa: HonorarioBlocoForm['etapa'], tipo: TipoHonorarioFee | '') {
    patchBloco(etapa, { tipo, valorTexto: '', valor: null })
  }

  function onValorChange(etapa: HonorarioBlocoForm['etapa'], tipo: TipoHonorarioFee | '', raw: string) {
    if (tipo === 'fixo') {
      const centavos = digitosParaCentavos(raw)
      patchBloco(etapa, {
        valorTexto: formatarCentavosBRL(centavos),
        valor: centavos ? centavosParaReais(centavos) : null,
      })
      return
    }
    if (tipo === 'percentual') {
      const valorTexto = formatarPercentualInput(raw)
      patchBloco(etapa, {
        valorTexto,
        valor: parsePercentualInput(valorTexto),
      })
      return
    }
    patchBloco(etapa, { valorTexto: raw, valor: null })
  }

  return (
    <GlassCard intensity={0.3} style={{ padding: 24, marginBottom: 20 }}>
      <div className="flex items-center justify-between gap-3 mb-1">
        <h3 className="font-bold flex items-center gap-2" style={{ color: corTexto }}>
          <FileSignature size={18} color="#D4AF37" /> Dados de contrato
        </h3>
        <span className="text-[11px] flex items-center gap-1" style={{ color: corMuted }}>
          {carregando && (
            <>
              <Loader2 size={11} className="animate-spin" /> Carregando…
            </>
          )}
          {!carregando && status === 'salvando' && (
            <>
              <Loader2 size={11} className="animate-spin" /> Salvando…
            </>
          )}
          {!carregando && status === 'salvo' && (
            <>
              <Check size={11} color="#22C55E" /> Salvo
            </>
          )}
          {!carregando && status === 'erro' && (
            <span style={{ color: '#EF4444' }}>{erro || 'Erro ao salvar'}</span>
          )}
        </span>
      </div>
      <p className="text-xs mb-5" style={{ color: corMuted }}>
        Honorários deste cliente para o gerador de contrato. Todos os campos são opcionais.
      </p>

      <div className="space-y-5">
        {ETAPAS_HONORARIO.map(({ etapa, titulo, placeholderDesc }) => {
          const b = blocos.find((x) => x.etapa === etapa) || blocosIniciais().find((x) => x.etapa === etapa)!
          return (
            <div
              key={etapa}
              className="p-4 rounded-xl"
              style={{
                background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.02)',
                border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.05)',
              }}
            >
              <div className="text-sm font-semibold mb-3" style={{ color: corTexto }}>
                {titulo}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={labelCls} style={{ color: 'rgba(212,175,55,0.7)' }}>
                    TIPO
                  </label>
                  <select
                    value={b.tipo}
                    disabled={carregando}
                    onChange={(e) => onTipoChange(etapa, e.target.value as TipoHonorarioFee | '')}
                    className={inputCls}
                    style={{ height: 40, cursor: 'pointer' }}
                  >
                    <option value="">—</option>
                    <option value="percentual">Percentual (%)</option>
                    <option value="fixo">Valor fixo (R$)</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls} style={{ color: 'rgba(212,175,55,0.7)' }}>
                    VALOR
                  </label>
                  <input
                    type="text"
                    inputMode={b.tipo === 'percentual' ? 'decimal' : 'numeric'}
                    disabled={carregando || !b.tipo}
                    value={b.valorTexto}
                    placeholder={b.tipo === 'percentual' ? '30' : b.tipo === 'fixo' ? 'R$ 0,00' : '—'}
                    onChange={(e) => onValorChange(etapa, b.tipo, e.target.value)}
                    className={inputCls}
                    style={{ height: 40, opacity: b.tipo ? 1 : 0.5 }}
                  />
                </div>
                <div>
                  <label className={labelCls} style={{ color: 'rgba(212,175,55,0.7)' }}>
                    CONDIÇÃO / DESCRIÇÃO
                  </label>
                  <input
                    type="text"
                    disabled={carregando}
                    value={b.descricao}
                    placeholder={placeholderDesc}
                    onChange={(e) => patchBloco(etapa, { descricao: e.target.value })}
                    className={inputCls}
                    style={{ height: 40 }}
                    spellCheck
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </GlassCard>
  )
}

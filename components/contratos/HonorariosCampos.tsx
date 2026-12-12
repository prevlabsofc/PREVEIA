'use client'

import {
  BASES_PERCENTUAIS_META,
  FASES_RECURSO,
  temParteFixa,
  temPartePercentual,
  type HonorariosFormState,
  type TipoHonorarioNovo,
} from '@/lib/contratos/honorarios-form'

type Props = {
  value: HonorariosFormState
  onChange: (next: HonorariosFormState) => void
  erros: Set<string>
  tentouGerar: boolean
  isLight?: boolean
  inputCls: string
}

const TIPOS: { id: TipoHonorarioNovo; label: string }[] = [
  { id: 'fixo', label: 'Fixo' },
  { id: 'percentual', label: 'Percentual (no êxito / ad exitum)' },
  { id: 'mesclado', label: 'Mesclado (fixo + percentual)' },
]

export function HonorariosCampos({
  value: h,
  onChange,
  erros,
  tentouGerar,
  isLight = false,
  inputCls,
}: Props) {
  function patch(p: Partial<HonorariosFormState>) {
    onChange({ ...h, ...p })
  }

  function erroCls(campo: string) {
    return tentouGerar && erros.has(campo) ? ' input-erro' : ''
  }

  const muted = isLight ? '#5E5E5E' : '#888'
  const chipOn = {
    background: 'linear-gradient(135deg,#D4AF37,#F0D060)',
    color: '#000',
  }
  const chipOff = {
    background: isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)',
    color: isLight ? '#333' : '#ccc',
  }

  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs text-gray-400 mb-2">Tipo de honorário</label>
        <div className="flex flex-wrap gap-2">
          {TIPOS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => patch({ tipoHonorario: t.id })}
              className="px-3 py-2 rounded-xl text-xs font-semibold transition-all"
              style={h.tipoHonorario === t.id ? chipOn : chipOff}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {temParteFixa(h.tipoHonorario) && (
        <div
          className="space-y-3 rounded-xl p-3"
          style={{
            background: isLight ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.03)',
            border: isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.06)',
          }}
        >
          <p className="text-[11px] font-bold tracking-wide" style={{ color: muted }}>
            PARTE FIXA
          </p>
          <div>
            <label className="block text-xs text-gray-400 mb-1">Valor total (R$)</label>
            <input
              type="number"
              value={h.valorFixo}
              onChange={(e) => patch({ valorFixo: e.target.value })}
              placeholder="Ex.: 2000"
              className={`${inputCls}${erroCls('valorFixo')}`}
              style={{ height: 44 }}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1">Forma de pagamento</label>
            <select
              value={h.formaPagamento}
              onChange={(e) =>
                patch({
                  formaPagamento: e.target.value as HonorariosFormState['formaPagamento'],
                })
              }
              className={inputCls}
              style={{ height: 44 }}
            >
              <option value="a_vista" style={{ background: '#111' }}>
                À vista
              </option>
              <option value="parcelas" style={{ background: '#111' }}>
                Parcelas
              </option>
              <option value="entrada_parcelas" style={{ background: '#111' }}>
                Entrada + parcelas
              </option>
            </select>
          </div>
          {(h.formaPagamento === 'parcelas' ||
            h.formaPagamento === 'entrada_parcelas') && (
            <div>
              <label className="block text-xs text-gray-400 mb-1">Qtd. de parcelas</label>
              <input
                type="number"
                min={2}
                value={h.qtdParcelas}
                onChange={(e) => patch({ qtdParcelas: e.target.value })}
                className={`${inputCls}${erroCls('qtdParcelas')}`}
                style={{ height: 44 }}
              />
            </div>
          )}
          {h.formaPagamento === 'entrada_parcelas' && (
            <div>
              <label className="block text-xs text-gray-400 mb-1">Valor da entrada (R$)</label>
              <input
                type="number"
                value={h.valorEntrada}
                onChange={(e) => patch({ valorEntrada: e.target.value })}
                className={`${inputCls}${erroCls('valorEntrada')}`}
                style={{ height: 44 }}
              />
            </div>
          )}
          <div>
            <label className="block text-xs text-gray-400 mb-1">
              Datas / condições de pagamento
            </label>
            <input
              value={h.datasPagamento}
              onChange={(e) => patch({ datasPagamento: e.target.value })}
              placeholder="Ex.: até 10/cada mês; 1ª em 15 dias"
              className={inputCls}
              style={{ height: 44 }}
            />
          </div>
        </div>
      )}

      {temPartePercentual(h.tipoHonorario) && (
        <div
          className="space-y-3 rounded-xl p-3"
          style={{
            background: isLight ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.03)',
            border: isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.06)',
          }}
        >
          <p className="text-[11px] font-bold tracking-wide" style={{ color: muted }}>
            BASES PERCENTUAIS (NO ÊXITO)
          </p>
          {tentouGerar && erros.has('bases') && (
            <p className="text-xs" style={{ color: '#EF4444' }}>
              Marque ao menos uma base percentual.
            </p>
          )}
          {h.bases.map((b) => {
            const meta = BASES_PERCENTUAIS_META.find((m) => m.id === b.id)!
            return (
              <div key={b.id} className="space-y-1.5">
                <label
                  className="flex items-start gap-2 text-xs cursor-pointer"
                  style={{ color: isLight ? '#333' : '#ccc' }}
                >
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={b.ativo}
                    onChange={() =>
                      patch({
                        bases: h.bases.map((x) =>
                          x.id === b.id ? { ...x, ativo: !x.ativo } : x,
                        ),
                      })
                    }
                  />
                  <span>{meta.label}</span>
                </label>
                {b.ativo && (
                  <div className="pl-6 space-y-2">
                    <input
                      type="number"
                      value={b.percentual}
                      onChange={(e) =>
                        patch({
                          bases: h.bases.map((x) =>
                            x.id === b.id ? { ...x, percentual: e.target.value } : x,
                          ),
                        })
                      }
                      placeholder="%"
                      className={`${inputCls}${erroCls(`base_${b.id}`)}`}
                      style={{ height: 40 }}
                    />
                    {b.id === 'proveito_economico' && (
                      <>
                        <label className="block text-[10px]" style={{ color: muted }}>
                          Meses de benefício considerados *
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={b.mesesBeneficio}
                          onChange={(e) =>
                            patch({
                              bases: h.bases.map((x) =>
                                x.id === b.id
                                  ? { ...x, mesesBeneficio: e.target.value }
                                  : x,
                              ),
                            })
                          }
                          placeholder="Ex.: 12"
                          className={`${inputCls}${erroCls('meses_proveito')}`}
                          style={{ height: 40 }}
                        />
                        {meta.hint && (
                          <p className="text-[10px]" style={{ color: muted }}>
                            {meta.hint}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            )
          })}
          <div>
            <label className="block text-xs text-gray-400 mb-1">
              Valor mínimo a receber{' '}
              <span className="opacity-60">(opcional)</span>
            </label>
            <input
              type="number"
              value={h.valorMinimo}
              onChange={(e) => patch({ valorMinimo: e.target.value })}
              placeholder="Se o % der menos, vale o mínimo"
              className={inputCls}
              style={{ height: 44 }}
            />
          </div>
        </div>
      )}

      <div>
        <label
          className="flex items-center gap-2 text-xs cursor-pointer mb-2"
          style={{ color: isLight ? '#333' : '#ccc' }}
        >
          <input
            type="checkbox"
            checked={h.recurso.ativo}
            onChange={() =>
              patch({ recurso: { ...h.recurso, ativo: !h.recurso.ativo } })
            }
          />
          Em caso de recurso, majoração dos honorários
        </label>
        {h.recurso.ativo && (
          <div className="space-y-2 pl-1">
            <div className="flex gap-2">
              {(['valor_fixo', 'porcentagem'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => patch({ recurso: { ...h.recurso, modo: m } })}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                  style={h.recurso.modo === m ? chipOn : chipOff}
                >
                  {m === 'valor_fixo' ? 'Valor fixo' : 'Porcentagem'}
                </button>
              ))}
            </div>
            <input
              type="number"
              value={h.recurso.valor}
              onChange={(e) =>
                patch({ recurso: { ...h.recurso, valor: e.target.value } })
              }
              placeholder={h.recurso.modo === 'valor_fixo' ? 'R$' : '%'}
              className={`${inputCls}${erroCls('recurso_valor')}`}
              style={{ height: 40 }}
            />
            <select
              value={h.recurso.fase}
              onChange={(e) =>
                patch({
                  recurso: {
                    ...h.recurso,
                    fase: e.target.value as HonorariosFormState['recurso']['fase'],
                  },
                })
              }
              className={inputCls}
              style={{ height: 40 }}
            >
              {FASES_RECURSO.map((f) => (
                <option key={f.id} value={f.id} style={{ background: '#111' }}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">Prazo estimado da ação</label>
        <label
          className="flex items-center gap-2 text-xs cursor-pointer mb-2"
          style={{ color: isLight ? '#333' : '#ccc' }}
        >
          <input
            type="checkbox"
            checked={h.semPrazoEstimado}
            onChange={() => patch({ semPrazoEstimado: !h.semPrazoEstimado })}
          />
          Sem prazo estimado (vigente até o fim do processo)
        </label>
        {!h.semPrazoEstimado && (
          <input
            type="number"
            value={h.prazoMeses}
            onChange={(e) => patch({ prazoMeses: e.target.value })}
            placeholder="Meses"
            className={`${inputCls}${erroCls('prazo')}`}
            style={{ height: 44 }}
          />
        )}
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">
          Descrição dos serviços <span className="opacity-60">(opcional)</span>
        </label>
        <textarea
          value={h.descricaoServico}
          onChange={(e) => patch({ descricaoServico: e.target.value })}
          placeholder="Patrocínio da causa, petição, recursos…"
          className={inputCls}
          style={{ height: 70, resize: 'none', paddingTop: 10 }}
        />
      </div>
    </div>
  )
}

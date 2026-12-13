'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { UFS_BRASIL } from '@/lib/estados-brasil'
import { HONORARIOS_KEYS } from '@/lib/modelos/constantes'
import {
  gerarQualificacaoContratada,
  gerarQualificacaoOutorgados,
} from '@/lib/modelos/qualificacao'
import type {
  DadosDocumentosEscritorio,
  HonorariosDocumento,
  SedeDocumento,
  SocioDocumento,
} from '@/lib/modelos/tipos-base'
import { showToast } from '@/lib/ui/toast'
import { isUndefinedColumnError } from '@/lib/supabase/query-errors'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '@/lib/supabase/database.types'

type Props = {
  officeId: string | null
  supabase: SupabaseClient<Database>
  canEdit: boolean
  isLight?: boolean
  readOnly?: boolean
}

const HONORARIO_LABELS: Record<string, string> = {
  min_adm_aposentadorias: 'Mín. adm. aposentadorias',
  min_adm_auxilio_acidente: 'Mín. adm. auxílio-acidente',
  min_adm_bit: 'Mín. adm. BIT',
  min_adm_inclusao: 'Mín. adm. inclusão',
  min_adm_ppb: 'Mín. adm. PPB',
  min_adm_reclusao: 'Mín. adm. reclusão',
  min_adm_sm_especial: 'Mín. adm. SM especial',
  min_jud_aposentadorias: 'Mín. jud. aposentadorias',
  min_jud_auxilio_acidente: 'Mín. jud. auxílio-acidente',
  min_jud_bit: 'Mín. jud. BIT',
  min_jud_inclusao: 'Mín. jud. inclusão',
  min_jud_reclusao: 'Mín. jud. reclusão',
  min_jud_sm_especial: 'Mín. jud. SM especial',
  min_sm_diversos: 'Mín. SM diversos',
  inicial_desconto_indevido: 'Inicial desconto indevido',
}

function emptySocio(): SocioDocumento {
  return {
    nome: '',
    nacionalidade: 'brasileiro(a)',
    estado_civil: '',
    oabs: [{ numero: '', uf: 'PA' }],
    fundador: true,
  }
}

function emptySede(): SedeDocumento {
  return {
    logradouro: '',
    numero: '',
    complemento: '',
    bairro: '',
    cidade: '',
    uf: 'PA',
    cep: '',
    principal: true,
  }
}

export function DadosDocumentosSection({
  officeId,
  supabase,
  canEdit,
  isLight = false,
  readOnly = false,
}: Props) {
  const [dados, setDados] = useState<DadosDocumentosEscritorio>({})
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [unavailable, setUnavailable] = useState(false)

  const muted = isLight ? '#5E5E5E' : '#888'
  const text = isLight ? '#1E1E1E' : '#fff'
  const locked = readOnly || !canEdit

  const carregar = useCallback(async () => {
    if (!officeId) return
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('offices')
        .select('dados_documentos')
        .eq('id', officeId)
        .maybeSingle()
      if (error) {
        if (isUndefinedColumnError(error)) {
          setUnavailable(true)
          return
        }
        throw new Error(error.message)
      }
      const raw = (data as { dados_documentos?: unknown } | null)?.dados_documentos
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        setDados(raw as DadosDocumentosEscritorio)
      } else {
        setDados({})
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Falha ao carregar', 'erro')
    } finally {
      setLoading(false)
    }
  }, [officeId, supabase])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const previaContratada = useMemo(
    () => gerarQualificacaoContratada(dados),
    [dados],
  )
  const previaOutorgados = useMemo(
    () => gerarQualificacaoOutorgados(dados),
    [dados],
  )

  async function salvar() {
    if (!officeId || locked) return
    setSaving(true)
    try {
      const payload: DadosDocumentosEscritorio = {
        ...dados,
        qualificacao_contratada: previaContratada,
        qualificacao_outorgados: previaOutorgados,
      }
      const { error } = await supabase
        .from('offices')
        .update(
          { dados_documentos: payload as unknown as Json } as never,
        )
        .eq('id', officeId)
      if (error) {
        if (isUndefinedColumnError(error)) {
          setUnavailable(true)
          showToast(
            'Coluna dados_documentos ainda não existe — rode a migration MODELOS_base no Supabase.',
            'aviso',
          )
          return
        }
        throw new Error(error.message)
      }
      setDados(payload)
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('marple:office-updated'))
      }
      showToast('Dados para documentos salvos', 'ok')
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Falha ao salvar', 'erro')
    } finally {
      setSaving(false)
    }
  }

  function setHonorario(key: string, value: string) {
    setDados((d) => ({
      ...d,
      honorarios: {
        ...(d.honorarios || {}),
        [key]: value,
      } as HonorariosDocumento,
    }))
  }

  if (!officeId) return null
  if (unavailable) {
    return (
      <GlassCard intensity={0.4} style={{ padding: 20, marginTop: 16 }}>
        <p className="text-sm" style={{ color: muted }}>
          Seção &quot;Dados para documentos&quot; aguardando migration{' '}
          <code>20261231_MODELOS_base</code> no Supabase.
        </p>
      </GlassCard>
    )
  }

  const socios = dados.socios?.length ? dados.socios : []
  const sedes = dados.sedes?.length ? dados.sedes : []

  return (
    <GlassCard intensity={0.45} style={{ padding: 22, marginTop: 16 }}>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-semibold" style={{ color: text }}>
            Dados para documentos
          </h3>
          <p className="text-xs mt-1" style={{ color: muted }}>
            Usados nos modelos genéricos (contrato/procuração). A edição manual do
            documento preenchido não consome cota.
          </p>
        </div>
        {!locked && (
          <button
            type="button"
            className="btn-glass h-9 px-3 text-xs inline-flex items-center gap-1.5"
            disabled={saving || loading}
            onClick={() => void salvar()}
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            Salvar
          </button>
        )}
      </div>

      {loading ? (
        <Loader2 className="w-5 h-5 animate-spin" style={{ color: '#D4AF37' }} />
      ) : (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Campo
              label="Razão social"
              value={dados.razao_social || ''}
              disabled={locked}
              onChange={(v) => setDados((d) => ({ ...d, razao_social: v }))}
            />
            <Campo
              label="Nº registro da sociedade + seccional"
              value={dados.registro_sociedade || ''}
              disabled={locked}
              onChange={(v) => setDados((d) => ({ ...d, registro_sociedade: v }))}
              placeholder="886/2016"
            />
            <Campo
              label="Seccional OAB"
              value={dados.seccional_oab || ''}
              disabled={locked}
              onChange={(v) => setDados((d) => ({ ...d, seccional_oab: v }))}
              placeholder="OAB/PA"
            />
            <Campo
              label="CNPJ"
              value={dados.cnpj || ''}
              disabled={locked}
              onChange={(v) => setDados((d) => ({ ...d, cnpj: v }))}
            />
            <Campo
              label="Foro eleito"
              value={dados.foro || ''}
              disabled={locked}
              onChange={(v) => setDados((d) => ({ ...d, foro: v }))}
            />
            <Campo
              label="Referência tabela OAB"
              value={dados.tabela_oab_referencia || ''}
              disabled={locked}
              onChange={(v) =>
                setDados((d) => ({ ...d, tabela_oab_referencia: v }))
              }
            />
            <Campo
              label="Nome na assinatura"
              value={dados.nome_assinatura || ''}
              disabled={locked}
              onChange={(v) => setDados((d) => ({ ...d, nome_assinatura: v }))}
            />
          </div>

          <label className="block text-xs" style={{ color: muted }}>
            Texto do rodapé
            <textarea
              className="input-glass w-full mt-1 text-sm px-3 py-2"
              rows={2}
              disabled={locked}
              value={dados.rodape || ''}
              onChange={(e) =>
                setDados((d) => ({ ...d, rodape: e.target.value }))
              }
            />
          </label>

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-medium" style={{ color: text }}>
                Sócios
              </p>
              {!locked && (
                <button
                  type="button"
                  className="text-xs inline-flex items-center gap-1"
                  style={{ color: '#D4AF37' }}
                  onClick={() =>
                    setDados((d) => ({
                      ...d,
                      socios: [...(d.socios || []), emptySocio()],
                    }))
                  }
                >
                  <Plus className="w-3.5 h-3.5" /> Adicionar
                </button>
              )}
            </div>
            <div className="space-y-3">
              {socios.map((s, i) => (
                <div
                  key={i}
                  className="rounded-lg p-3 space-y-2"
                  style={{ border: '1px solid rgba(255,255,255,0.08)' }}
                >
                  <div className="grid sm:grid-cols-3 gap-2">
                    <Campo
                      label="Nome"
                      value={s.nome}
                      disabled={locked}
                      onChange={(v) => {
                        const next = [...socios]
                        next[i] = { ...s, nome: v }
                        setDados((d) => ({ ...d, socios: next }))
                      }}
                    />
                    <Campo
                      label="Nacionalidade"
                      value={s.nacionalidade || ''}
                      disabled={locked}
                      onChange={(v) => {
                        const next = [...socios]
                        next[i] = { ...s, nacionalidade: v }
                        setDados((d) => ({ ...d, socios: next }))
                      }}
                    />
                    <Campo
                      label="Estado civil"
                      value={s.estado_civil || ''}
                      disabled={locked}
                      onChange={(v) => {
                        const next = [...socios]
                        next[i] = { ...s, estado_civil: v }
                        setDados((d) => ({ ...d, socios: next }))
                      }}
                    />
                  </div>
                  {(s.oabs || []).map((o, oi) => (
                    <div key={oi} className="flex gap-2 items-end">
                      <Campo
                        label="OAB nº"
                        value={o.numero}
                        disabled={locked}
                        onChange={(v) => {
                          const next = [...socios]
                          const oabs = [...(s.oabs || [])]
                          oabs[oi] = { ...o, numero: v }
                          next[i] = { ...s, oabs }
                          setDados((d) => ({ ...d, socios: next }))
                        }}
                      />
                      <label className="block text-xs flex-1" style={{ color: muted }}>
                        UF
                        <select
                          className="input-glass w-full mt-1 text-sm h-9 px-2"
                          disabled={locked}
                          value={o.uf}
                          onChange={(e) => {
                            const next = [...socios]
                            const oabs = [...(s.oabs || [])]
                            oabs[oi] = { ...o, uf: e.target.value }
                            next[i] = { ...s, oabs }
                            setDados((d) => ({ ...d, socios: next }))
                          }}
                        >
                          {UFS_BRASIL.map((uf) => (
                            <option key={uf} value={uf}>
                              {uf}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  ))}
                  {!locked && (
                    <div className="flex gap-3">
                      <button
                        type="button"
                        className="text-[11px]"
                        style={{ color: '#D4AF37' }}
                        onClick={() => {
                          const next = [...socios]
                          next[i] = {
                            ...s,
                            oabs: [...(s.oabs || []), { numero: '', uf: 'PA' }],
                          }
                          setDados((d) => ({ ...d, socios: next }))
                        }}
                      >
                        + OAB
                      </button>
                      <button
                        type="button"
                        className="text-[11px] inline-flex items-center gap-1 text-red-400"
                        onClick={() => {
                          setDados((d) => ({
                            ...d,
                            socios: socios.filter((_, j) => j !== i),
                          }))
                        }}
                      >
                        <Trash2 className="w-3 h-3" /> Remover sócio
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {!socios.length && (
                <p className="text-xs" style={{ color: muted }}>
                  Nenhum sócio cadastrado.
                </p>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-medium" style={{ color: text }}>
                Sedes
              </p>
              {!locked && (
                <button
                  type="button"
                  className="text-xs inline-flex items-center gap-1"
                  style={{ color: '#D4AF37' }}
                  onClick={() =>
                    setDados((d) => ({
                      ...d,
                      sedes: [...(d.sedes || []), emptySede()],
                    }))
                  }
                >
                  <Plus className="w-3.5 h-3.5" /> Adicionar
                </button>
              )}
            </div>
            <div className="space-y-3">
              {sedes.map((s, i) => (
                <div
                  key={i}
                  className="rounded-lg p-3 grid sm:grid-cols-3 gap-2"
                  style={{ border: '1px solid rgba(255,255,255,0.08)' }}
                >
                  <Campo
                    label="Logradouro"
                    value={s.logradouro}
                    disabled={locked}
                    onChange={(v) => {
                      const next = [...sedes]
                      next[i] = { ...s, logradouro: v }
                      setDados((d) => ({ ...d, sedes: next }))
                    }}
                  />
                  <Campo
                    label="Número"
                    value={s.numero || ''}
                    disabled={locked}
                    onChange={(v) => {
                      const next = [...sedes]
                      next[i] = { ...s, numero: v }
                      setDados((d) => ({ ...d, sedes: next }))
                    }}
                  />
                  <Campo
                    label="Bairro"
                    value={s.bairro || ''}
                    disabled={locked}
                    onChange={(v) => {
                      const next = [...sedes]
                      next[i] = { ...s, bairro: v }
                      setDados((d) => ({ ...d, sedes: next }))
                    }}
                  />
                  <Campo
                    label="Cidade"
                    value={s.cidade}
                    disabled={locked}
                    onChange={(v) => {
                      const next = [...sedes]
                      next[i] = { ...s, cidade: v }
                      setDados((d) => ({ ...d, sedes: next }))
                    }}
                  />
                  <label className="block text-xs" style={{ color: muted }}>
                    UF
                    <select
                      className="input-glass w-full mt-1 text-sm h-9 px-2"
                      disabled={locked}
                      value={s.uf}
                      onChange={(e) => {
                        const next = [...sedes]
                        next[i] = { ...s, uf: e.target.value }
                        setDados((d) => ({ ...d, sedes: next }))
                      }}
                    >
                      {UFS_BRASIL.map((uf) => (
                        <option key={uf} value={uf}>
                          {uf}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Campo
                    label="CEP"
                    value={s.cep || ''}
                    disabled={locked}
                    onChange={(v) => {
                      const next = [...sedes]
                      next[i] = { ...s, cep: v }
                      setDados((d) => ({ ...d, sedes: next }))
                    }}
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-medium mb-2" style={{ color: text }}>
              Tabela de honorários (mínimos)
            </p>
            <div className="grid sm:grid-cols-2 gap-2">
              {HONORARIOS_KEYS.map((k) => (
                <Campo
                  key={k}
                  label={HONORARIO_LABELS[k] || k}
                  value={String(dados.honorarios?.[k] ?? '')}
                  disabled={locked}
                  onChange={(v) => setHonorario(k, v)}
                  placeholder="9200 ou 9.200,00"
                />
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <Campo
              label="Testemunha 1 — nome"
              value={dados.testemunha1?.nome || ''}
              disabled={locked}
              onChange={(v) =>
                setDados((d) => ({
                  ...d,
                  testemunha1: { nome: v, cpf: d.testemunha1?.cpf || '' },
                }))
              }
            />
            <Campo
              label="Testemunha 1 — CPF"
              value={dados.testemunha1?.cpf || ''}
              disabled={locked}
              onChange={(v) =>
                setDados((d) => ({
                  ...d,
                  testemunha1: { nome: d.testemunha1?.nome || '', cpf: v },
                }))
              }
            />
            <Campo
              label="Testemunha 2 — nome"
              value={dados.testemunha2?.nome || ''}
              disabled={locked}
              onChange={(v) =>
                setDados((d) => ({
                  ...d,
                  testemunha2: { nome: v, cpf: d.testemunha2?.cpf || '' },
                }))
              }
            />
            <Campo
              label="Testemunha 2 — CPF"
              value={dados.testemunha2?.cpf || ''}
              disabled={locked}
              onChange={(v) =>
                setDados((d) => ({
                  ...d,
                  testemunha2: { nome: d.testemunha2?.nome || '', cpf: v },
                }))
              }
            />
          </div>

          <div
            className="rounded-lg p-3 space-y-2"
            style={{ background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.03)' }}
          >
            <p className="text-xs font-medium" style={{ color: text }}>
              Prévia — qualificação da contratada
            </p>
            <p className="text-xs leading-relaxed" style={{ color: muted }}>
              {previaContratada || '—'}
            </p>
            <p className="text-xs font-medium pt-2" style={{ color: text }}>
              Prévia — qualificação dos outorgados
            </p>
            <p className="text-xs leading-relaxed" style={{ color: muted }}>
              {previaOutorgados || '—'}
            </p>
          </div>
        </div>
      )}
    </GlassCard>
  )
}

function Campo({
  label,
  value,
  onChange,
  disabled,
  placeholder,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  disabled?: boolean
  placeholder?: string
}) {
  return (
    <label className="block text-xs" style={{ color: '#888' }}>
      {label}
      <input
        className="input-glass w-full mt-1 text-sm h-9 px-3"
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}

'use client'

import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, Loader2, MapPin } from 'lucide-react'
import { useEscapeKey } from '@/lib/use-escape-key'
import { UFS_BRASIL } from '@/lib/estados-brasil'
import { mascaraCEP } from '@/lib/formatar-endereco'
import { buscarEnderecoViaCep } from '@/lib/viacep'
import { mascaraCNPJ } from '@/lib/escritorio'
import {
  avaliarCamposPeticao,
  prerequisitosCompletos,
  type CampoPeticaoMeta,
  type PeticaoPrerequisitosForm,
} from '@/lib/peticao-prerequisitos'

type Props = {
  open: boolean
  initial: PeticaoPrerequisitosForm
  isLight?: boolean
  saving?: boolean
  error?: string | null
  onClose: () => void
  onSalvar: (form: PeticaoPrerequisitosForm) => void | Promise<void>
}

function CardCampo({
  meta,
  isLight,
  children,
  destaque,
}: {
  meta: CampoPeticaoMeta
  isLight: boolean
  children: React.ReactNode
  destaque: boolean
}) {
  return (
    <div
      className="rounded-2xl p-3.5"
      style={{
        background: isLight
          ? destaque
            ? 'rgba(212,175,55,0.08)'
            : '#F8F8F8'
          : destaque
            ? 'rgba(212,175,55,0.08)'
            : 'rgba(255,255,255,0.03)',
        border: destaque
          ? '1px solid rgba(212,175,55,0.35)'
          : isLight
            ? '1px solid #E8E8E8'
            : '1px solid rgba(255,255,255,0.08)',
      }}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <label
          className="text-sm font-semibold"
          style={{ color: isLight ? '#1E1E1E' : '#eee' }}
        >
          {meta.label}
          {meta.obrigatorio && !meta.dispensado ? (
            <span style={{ color: '#D4AF37' }}> *</span>
          ) : null}
        </label>
        {meta.preenchido && !destaque ? (
          <span className="text-[10px] font-medium" style={{ color: '#22c55e' }}>
            Ok
          </span>
        ) : null}
      </div>
      {children}
      <p className="text-[11px] mt-2 leading-snug" style={{ color: isLight ? '#6B7280' : '#888' }}>
        {meta.onde}
      </p>
    </div>
  )
}

export function ModalAntesPrimeiraPeticao({
  open,
  initial,
  isLight = false,
  saving = false,
  error = null,
  onClose,
  onSalvar,
}: Props) {
  const [form, setForm] = useState<PeticaoPrerequisitosForm>(initial)
  const [opcionaisOpen, setOpcionaisOpen] = useState(false)
  const [cepLoading, setCepLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    setForm({ ...initial, endereco: { ...initial.endereco } })
    setOpcionaisOpen(false)
  }, [open, initial])

  useEscapeKey(open, onClose)

  if (!open) return null

  const campos = avaliarCamposPeticao(form)
  const porId = Object.fromEntries(campos.map((c) => [c.id, c])) as Record<
    string,
    CampoPeticaoMeta
  >
  const podeContinuar = prerequisitosCompletos(campos)

  function set<K extends keyof PeticaoPrerequisitosForm>(k: K, v: PeticaoPrerequisitosForm[K]) {
    setForm((f) => ({ ...f, [k]: v }))
  }

  function setEnd<K extends keyof PeticaoPrerequisitosForm['endereco']>(
    k: K,
    v: PeticaoPrerequisitosForm['endereco'][K],
  ) {
    setForm((f) => ({ ...f, endereco: { ...f.endereco, [k]: v } }))
  }

  async function onCepChange(raw: string) {
    const masked = mascaraCEP(raw)
    setEnd('cep', masked)
    const digits = masked.replace(/\D/g, '')
    if (digits.length !== 8) return
    setCepLoading(true)
    try {
      const data = await buscarEnderecoViaCep(digits)
      if (!data) return
      setForm((f) => ({
        ...f,
        endereco: {
          ...f.endereco,
          cep: data.cep,
          logradouro: data.logradouro || f.endereco.logradouro,
          bairro: data.bairro || f.endereco.bairro,
          cidade: data.cidade || f.endereco.cidade,
          uf: data.uf || f.endereco.uf,
        },
      }))
    } finally {
      setCepLoading(false)
    }
  }

  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const inputCls = 'w-full px-3 py-2.5 rounded-xl text-sm outline-none'
  const inputStyle = {
    background: isLight ? '#fff' : 'rgba(255,255,255,0.04)',
    border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.1)',
    color: title,
  } as const
  const checkCls = 'flex items-center gap-2 text-xs cursor-pointer select-none'

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4"
      style={{ background: isLight ? 'rgba(15,15,15,0.45)' : 'rgba(0,0,0,0.7)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-antes-peticao-titulo"
    >
      <div
        className="w-full max-w-lg rounded-2xl p-5 max-h-[92vh] overflow-y-auto"
        style={{
          background: isLight ? '#fff' : '#12120e',
          border: '1px solid rgba(212,175,55,0.28)',
          boxShadow: isLight
            ? '0 20px 50px rgba(0,0,0,0.12)'
            : '0 20px 50px rgba(0,0,0,0.45)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3
          id="modal-antes-peticao-titulo"
          className="text-lg font-bold mb-1"
          style={{ color: '#D4AF37' }}
        >
          Antes da sua primeira petição
        </h3>
        <p className="text-xs mb-4" style={{ color: muted }}>
          Preencha os dados que entram na petição. Campos faltantes estão em destaque.
        </p>

        <div className="space-y-3">
          <CardCampo
            meta={porId.nome_advogado}
            isLight={isLight}
            destaque={!porId.nome_advogado.preenchido}
          >
            <input
              className={inputCls}
              style={inputStyle}
              value={form.nome_advogado}
              onChange={(e) => set('nome_advogado', e.target.value)}
              placeholder="Nome completo"
              autoComplete="name"
            />
          </CardCampo>

          <CardCampo meta={porId.oab} isLight={isLight} destaque={!porId.oab.preenchido}>
            <div className="grid grid-cols-[1fr_88px] gap-2">
              <input
                className={inputCls}
                style={inputStyle}
                value={form.oab_numero}
                onChange={(e) => set('oab_numero', e.target.value.replace(/\D/g, '').slice(0, 12))}
                placeholder="Número"
                inputMode="numeric"
              />
              <select
                className={inputCls}
                style={inputStyle}
                value={form.oab_uf || 'SP'}
                onChange={(e) => set('oab_uf', e.target.value)}
              >
                {UFS_BRASIL.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </select>
            </div>
          </CardCampo>

          <CardCampo
            meta={porId.endereco}
            isLight={isLight}
            destaque={!porId.endereco.preenchido}
          >
            <label className={`${checkCls} mb-2.5`} style={{ color: muted }}>
              <input
                type="checkbox"
                checked={form.endereco_diferente}
                onChange={(e) => set('endereco_diferente', e.target.checked)}
              />
              Uso um endereço diferente do escritório
            </label>
            <div className="space-y-2">
              <div className="relative">
                <input
                  className={inputCls}
                  style={inputStyle}
                  value={form.endereco.cep}
                  onChange={(e) => void onCepChange(e.target.value)}
                  placeholder="CEP"
                  maxLength={9}
                />
                {cepLoading ? (
                  <Loader2
                    size={14}
                    className="animate-spin absolute right-3 top-1/2 -translate-y-1/2"
                    style={{ color: '#D4AF37' }}
                  />
                ) : (
                  <MapPin
                    size={14}
                    className="absolute right-3 top-1/2 -translate-y-1/2"
                    style={{ color: muted }}
                  />
                )}
              </div>
              <input
                className={inputCls}
                style={inputStyle}
                value={form.endereco.logradouro}
                onChange={(e) => setEnd('logradouro', e.target.value)}
                placeholder="Logradouro"
              />
              <div className="grid grid-cols-[100px_1fr] gap-2">
                <input
                  className={inputCls}
                  style={inputStyle}
                  value={form.endereco.numero}
                  onChange={(e) => setEnd('numero', e.target.value)}
                  placeholder="Nº"
                />
                <input
                  className={inputCls}
                  style={inputStyle}
                  value={form.endereco.complemento}
                  onChange={(e) => setEnd('complemento', e.target.value)}
                  placeholder="Complemento"
                />
              </div>
              <input
                className={inputCls}
                style={inputStyle}
                value={form.endereco.bairro}
                onChange={(e) => setEnd('bairro', e.target.value)}
                placeholder="Bairro"
              />
              <div className="grid grid-cols-[1fr_88px] gap-2">
                <input
                  className={inputCls}
                  style={inputStyle}
                  value={form.endereco.cidade}
                  onChange={(e) => setEnd('cidade', e.target.value)}
                  placeholder="Cidade"
                />
                <select
                  className={inputCls}
                  style={inputStyle}
                  value={form.endereco.uf || ''}
                  onChange={(e) => setEnd('uf', e.target.value)}
                >
                  <option value="">UF</option>
                  {UFS_BRASIL.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </CardCampo>

          <CardCampo
            meta={porId.email_intimacao}
            isLight={isLight}
            destaque={!porId.email_intimacao.preenchido}
          >
            <input
              className={inputCls}
              style={inputStyle}
              type="email"
              value={form.email_intimacao}
              onChange={(e) => set('email_intimacao', e.target.value)}
              placeholder="email@escritorio.com"
              autoComplete="email"
            />
          </CardCampo>

          <CardCampo
            meta={porId.nome_escritorio}
            isLight={isLight}
            destaque={!porId.nome_escritorio.preenchido && !form.atuo_sem_sociedade}
          >
            <label className={`${checkCls} mb-2.5`} style={{ color: muted }}>
              <input
                type="checkbox"
                checked={form.atuo_sem_sociedade}
                onChange={(e) => set('atuo_sem_sociedade', e.target.checked)}
              />
              Atuo sem sociedade/como autônomo
            </label>
            {!form.atuo_sem_sociedade ? (
              <input
                className={inputCls}
                style={inputStyle}
                value={form.nome_escritorio}
                onChange={(e) => set('nome_escritorio', e.target.value)}
                placeholder="Nome do escritório ou sociedade"
              />
            ) : (
              <p className="text-[11px]" style={{ color: muted }}>
                Campo dispensado — o cabeçalho usará seu nome.
              </p>
            )}
          </CardCampo>
        </div>

        <button
          type="button"
          className="mt-4 w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium"
          style={{
            color: muted,
            background: isLight ? '#F5F5F5' : 'rgba(255,255,255,0.04)',
            border: isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.08)',
          }}
          onClick={() => setOpcionaisOpen((v) => !v)}
        >
          <span>Deixar a petição mais completa</span>
          {opcionaisOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {opcionaisOpen ? (
          <div className="space-y-3 mt-3">
            <CardCampo meta={porId.logo} isLight={isLight} destaque={false}>
              <input
                className={inputCls}
                style={inputStyle}
                value={form.logo_url}
                onChange={(e) => set('logo_url', e.target.value)}
                placeholder="URL do logo (opcional)"
              />
            </CardCampo>
            <CardCampo meta={porId.telefone} isLight={isLight} destaque={false}>
              <input
                className={inputCls}
                style={inputStyle}
                value={form.telefone}
                onChange={(e) => set('telefone', e.target.value)}
                placeholder="Telefone ou WhatsApp"
                inputMode="tel"
              />
            </CardCampo>
            <CardCampo meta={porId.cnpj_oab_sociedade} isLight={isLight} destaque={false}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  className={inputCls}
                  style={inputStyle}
                  value={form.cnpj}
                  onChange={(e) => set('cnpj', mascaraCNPJ(e.target.value))}
                  placeholder="CNPJ"
                />
                <input
                  className={inputCls}
                  style={inputStyle}
                  value={form.oab_sociedade}
                  onChange={(e) => set('oab_sociedade', e.target.value)}
                  placeholder="OAB da sociedade"
                />
              </div>
            </CardCampo>
          </div>
        ) : null}

        {error ? (
          <p className="text-xs mt-3" style={{ color: '#EF4444' }}>
            {error}
          </p>
        ) : null}

        <div className="flex flex-col sm:flex-row gap-2 mt-5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-xl text-sm font-medium"
            style={{
              border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.12)',
              color: muted,
              background: 'transparent',
            }}
            disabled={saving}
          >
            Agora não
          </button>
          <button
            type="button"
            disabled={saving || !podeContinuar}
            onClick={() => void onSalvar(form)}
            className="flex-[1.4] py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            style={{
              background: 'linear-gradient(135deg,#D4AF37,#F0D060)',
              color: '#000',
            }}
          >
            {saving ? (
              <>
                <Loader2 size={16} className="animate-spin" /> Salvando…
              </>
            ) : (
              'Salvar e continuar para a petição'
            )}
          </button>
        </div>

      </div>
    </div>
  )
}

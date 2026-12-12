'use client'

import { useRef, useState, type CSSProperties } from 'react'
import { Building2, Check, Loader2, Lock, User } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { mascaraCEP } from '@/lib/formatar-endereco'
import {
  buscarCnpjBrasilApi,
  cnpjSomenteDigitos,
  mascaraCNPJ,
  type TipoAtuacao,
} from '@/lib/escritorio'
import { validarCnpj } from '@/lib/pagamentos/validacao'
import { UFS_BRASIL } from '@/lib/estados-brasil'
import { mascaraWhatsApp } from '@/lib/mascaras-contato'
import type { EscritorioFormState } from '@/components/institucional/EscritorioForm'
import { textoFazParteDoEscritorio } from '@/lib/equipe'
import {
  FORM_ERROR_BORDER,
  FORM_ERROR_MSG,
  useSubmitValidation,
} from '@/lib/ui/form-validation'

export type { EscritorioFormState }

type Props = {
  isLight: boolean
  choice: TipoAtuacao | null
  onChoice: (tipo: TipoAtuacao) => void
  form: EscritorioFormState
  setForm: React.Dispatch<React.SetStateAction<EscritorioFormState>>
  setField: <K extends keyof EscritorioFormState>(k: K, v: EscritorioFormState[K]) => void
  saving: boolean
  onContinuar: () => void
  onPreencherDepois: () => void
  error?: string | null
  /** Membro de equipe: só "Escritório" marcado e travado. */
  lockedEquipe?: boolean
  nomeEscritorioEquipe?: string | null
}

export function OnboardingTipoAtuacao({
  isLight,
  choice,
  onChoice,
  form,
  setForm,
  setField,
  saving,
  onContinuar,
  onPreencherDepois,
  error,
  lockedEquipe = false,
  nomeEscritorioEquipe = null,
}: Props) {
  const [cnpjBuscando, setCnpjBuscando] = useState(false)
  const [cnpjMsg, setCnpjMsg] = useState('')
  const [cepBuscando, setCepBuscando] = useState(false)
  const [cnpjInvalido, setCnpjInvalido] = useState(false)
  const lastCnpj = useRef('')
  const { fieldRefs, trySubmit, hasError, asteriskColor, setSubmitted } = useSubmitValidation()

  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  /** Observação dos cartões: cinza suave ~60% nos dois temas. */
  const obsColor = isLight ? 'rgba(30,30,30,0.55)' : 'rgba(255,255,255,0.55)'
  const pageBg = isLight ? '#F7F5F0' : '#000'
  const cardBg = isLight ? '#FFFFFF' : '#141410'
  const border = isLight ? '#E8E4DA' : 'rgba(255,255,255,0.1)'
  const inputCls = 'w-full px-4 rounded-xl text-sm outline-none disabled:opacity-70'
  const inputStyle: CSSProperties = {
    height: 48,
    background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.04)',
    border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.08)',
    color: title,
  }
  const labelCls = 'block text-xs font-medium mb-1.5'
  const effectiveChoice = lockedEquipe ? 'escritorio' : choice
  const showForm = effectiveChoice === 'escritorio' && !lockedEquipe

  async function onCnpjChange(raw: string) {
    const masked = mascaraCNPJ(raw)
    setField('cnpj', masked)
    setCnpjMsg('')
    setCnpjInvalido(false)
    const digits = cnpjSomenteDigitos(masked)
    if (digits.length === 0) return
    if (digits.length < 14) return
    if (!validarCnpj(digits)) {
      setCnpjInvalido(true)
      setCnpjMsg('CNPJ inválido.')
      return
    }
    if (digits === lastCnpj.current) return
    lastCnpj.current = digits
    setCnpjBuscando(true)
    try {
      const data = await buscarCnpjBrasilApi(digits)
      if (!data) {
        setCnpjMsg('CNPJ válido, mas não encontrado na BrasilAPI.')
        return
      }
      setForm((f) => ({
        ...f,
        cnpj: mascaraCNPJ(digits),
        nome: data.razao_social || data.nome_fantasia || f.nome,
        cep: data.cep ? mascaraCEP(data.cep) : f.cep,
        logradouro: data.logradouro || f.logradouro,
        numero: data.numero || f.numero,
        complemento: data.complemento || f.complemento,
        bairro: data.bairro || f.bairro,
        cidade: data.municipio || f.cidade,
        uf: (data.uf || f.uf).toUpperCase(),
        telefone: data.ddd_telefone_1
          ? mascaraWhatsApp(data.ddd_telefone_1)
          : f.telefone,
        email_intimacao: data.email || f.email_intimacao,
        email_comercial: data.email || f.email_comercial,
      }))
      setCnpjMsg('Dados preenchidos pela BrasilAPI.')
    } catch {
      setCnpjMsg('Falha ao consultar o CNPJ.')
    } finally {
      setCnpjBuscando(false)
    }
  }

  async function onCepChange(raw: string) {
    const masked = mascaraCEP(raw)
    setField('cep', masked)
    const n = masked.replace(/\D/g, '')
    if (n.length !== 8) return
    setCepBuscando(true)
    try {
      const res = await fetch(`https://viacep.com.br/ws/${n}/json/`)
      const data = await res.json()
      if (data?.erro) return
      setForm((f) => ({
        ...f,
        cep: mascaraCEP(n),
        logradouro: data.logradouro || f.logradouro,
        bairro: data.bairro || f.bairro,
        cidade: data.localidade || f.cidade,
        uf: (data.uf || f.uf).toUpperCase(),
        complemento: data.complemento || f.complemento,
      }))
    } finally {
      setCepBuscando(false)
    }
  }

  function CardOpcao({
    tipo,
    icon,
    titulo,
    descricao,
    locked = false,
  }: {
    tipo: TipoAtuacao
    icon: React.ReactNode
    titulo: string
    descricao: string
    locked?: boolean
  }) {
    const selected = effectiveChoice === tipo
    const style: CSSProperties = {
      background: selected
        ? isLight
          ? 'rgba(212,175,55,0.1)'
          : 'rgba(212,175,55,0.12)'
        : cardBg,
      border: selected ? '2px solid #D4AF37' : `1px solid ${border}`,
      boxShadow: selected ? '0 12px 40px rgba(212,175,55,0.18)' : 'none',
      cursor: locked ? 'default' : 'pointer',
    }
    const body = (
      <div className="flex items-start gap-4">
        <div
          className="flex h-12 w-12 items-center justify-center rounded-2xl flex-shrink-0"
          style={{
            background: 'rgba(212,175,55,0.12)',
            border: '1px solid rgba(212,175,55,0.28)',
          }}
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-normal" style={{ color: title }}>
              {titulo}
            </h3>
            {selected ? (
              <span className="inline-flex items-center gap-1.5">
                {locked ? (
                  <Lock size={14} style={{ color: obsColor }} aria-hidden />
                ) : null}
                <span
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full"
                  style={{ background: '#D4AF37' }}
                >
                  <Check size={14} color="#0a0a0a" strokeWidth={3} />
                </span>
              </span>
            ) : null}
          </div>
          <p className="mt-1.5 text-sm leading-relaxed" style={{ color: obsColor }}>
            {descricao}
          </p>
        </div>
      </div>
    )
    if (locked) {
      return (
        <div className="w-full text-left rounded-2xl p-6" style={style} aria-disabled>
          {body}
        </div>
      )
    }
    return (
      <button
        type="button"
        onClick={() => onChoice(tipo)}
        className="w-full text-left rounded-2xl p-6 transition-all"
        style={style}
      >
        {body}
      </button>
    )
  }

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center relative overflow-y-auto px-4 py-8"
      style={{ background: pageBg }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isLight
            ? 'radial-gradient(ellipse 70% 60% at 50% 30%, rgba(168,119,15,0.06) 0%, transparent 65%)'
            : 'radial-gradient(ellipse 70% 60% at 50% 30%, rgba(212,175,55,0.1) 0%, transparent 65%)',
        }}
      />

      <div className="relative z-10 w-full max-w-2xl my-auto">
        <div className="text-center mb-8">
          <p
            className="text-xs font-semibold uppercase tracking-[0.18em] mb-3"
            style={{ color: '#D4AF37' }}
          >
            Cadastro
          </p>
          <h1
            className="text-3xl sm:text-4xl font-bold tracking-tight"
            style={{ color: title }}
          >
            {lockedEquipe ? 'Seu escritório' : 'Como você atua?'}
          </h1>
          <p className="mt-3 text-sm sm:text-base" style={{ color: muted }}>
            {lockedEquipe
              ? 'Você já faz parte de uma equipe — o tipo de escritório não pode ser alterado.'
              : 'Isso define o cabeçalho das petições e os dados institucionais.'}
          </p>
        </div>

        {lockedEquipe ? (
          <div className="mb-6 max-w-md mx-auto">
            <CardOpcao
              tipo="escritorio"
              icon={<Building2 size={22} color="#D4AF37" />}
              titulo="Escritório"
              descricao={textoFazParteDoEscritorio(nomeEscritorioEquipe)}
              locked
            />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 mb-6">
            <CardOpcao
              tipo="autonomo"
              icon={<User size={22} color="#D4AF37" />}
              titulo="Escritório autônomo"
              descricao="Sem equipe — só você usa o Marple."
            />
            <CardOpcao
              tipo="escritorio"
              icon={<Building2 size={22} color="#D4AF37" />}
              titulo="Escritório"
              descricao="Com equipe — você convida outros advogados e colaboradores."
            />
          </div>
        )}

        {showForm ? (
          <GlassCard intensity={0.4} style={{ padding: 28, marginBottom: 20 }}>
            <h2 className="font-bold mb-1" style={{ color: title }}>
              Dados do escritório
            </h2>
            <p className="text-sm mb-4" style={{ color: obsColor }}>
              Informe o nome para liberar os convites da equipe (conforme o seu plano).
            </p>
            <div className="space-y-4">
              <div ref={(el) => { fieldRefs.current.nome = el }}>
                <label className={labelCls} style={{ color: muted }}>
                  Nome do escritório{' '}
                  <span style={{ color: asteriskColor(form.nome) }}>*</span>
                </label>
                <input
                  className={inputCls}
                  style={{
                    ...inputStyle,
                    border: hasError(form.nome) ? FORM_ERROR_BORDER : inputStyle.border,
                  }}
                  value={form.nome}
                  onChange={(e) => setField('nome', e.target.value)}
                  placeholder="Ex.: Silva & Associados"
                />
                {hasError(form.nome) && (
                  <p className="text-[11px] mt-1.5" style={{ color: '#EF4444' }}>
                    {FORM_ERROR_MSG}
                  </p>
                )}
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls} style={{ color: muted }}>
                    CNPJ {cnpjBuscando ? <Loader2 size={12} className="inline animate-spin ml-1" /> : null}
                  </label>
                  <input
                    className={inputCls}
                    style={{
                      ...inputStyle,
                      border: cnpjInvalido
                        ? '1px solid #ef4444'
                        : inputStyle.border,
                    }}
                    value={form.cnpj}
                    placeholder="00.000.000/0000-00"
                    onChange={(e) => void onCnpjChange(e.target.value)}
                  />
                  {cnpjMsg ? (
                    <p
                      className="text-[11px] mt-1"
                      style={{ color: cnpjInvalido ? '#ef4444' : '#D4AF37' }}
                    >
                      {cnpjMsg}
                    </p>
                  ) : null}
                </div>
                <div>
                  <label className={labelCls} style={{ color: muted }}>
                    Registro da sociedade na OAB
                  </label>
                  <input
                    className={inputCls}
                    style={inputStyle}
                    value={form.oab_sociedade}
                    placeholder="Ex.: 12345/SP"
                    onChange={(e) => setField('oab_sociedade', e.target.value)}
                  />
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls} style={{ color: muted }}>
                    Telefone / WhatsApp
                  </label>
                  <input
                    className={inputCls}
                    style={inputStyle}
                    value={form.telefone}
                    placeholder="(11) 99999-9999"
                    onChange={(e) => setField('telefone', mascaraWhatsApp(e.target.value))}
                  />
                </div>
                <div>
                  <label className={labelCls} style={{ color: muted }}>
                    E-mail de contato
                  </label>
                  <input
                    className={inputCls}
                    style={inputStyle}
                    type="email"
                    value={form.email_intimacao}
                    placeholder="contato@escritorio.com"
                    onChange={(e) => {
                      setField('email_intimacao', e.target.value)
                      setField('email_comercial', e.target.value)
                    }}
                  />
                </div>
              </div>

              <div className="grid md:grid-cols-3 gap-4">
                <div>
                  <label className={labelCls} style={{ color: muted }}>
                    CEP {cepBuscando ? <Loader2 size={12} className="inline animate-spin ml-1" /> : null}
                  </label>
                  <input
                    className={inputCls}
                    style={inputStyle}
                    value={form.cep}
                    placeholder="00000-000"
                    onChange={(e) => void onCepChange(e.target.value)}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className={labelCls} style={{ color: muted }}>
                    Rua / logradouro
                  </label>
                  <input
                    className={inputCls}
                    style={inputStyle}
                    value={form.logradouro}
                    onChange={(e) => setField('logradouro', e.target.value)}
                  />
                </div>
              </div>

              <div className="grid md:grid-cols-4 gap-4">
                <div>
                  <label className={labelCls} style={{ color: muted }}>
                    Número
                  </label>
                  <input
                    className={inputCls}
                    style={inputStyle}
                    value={form.numero}
                    onChange={(e) => setField('numero', e.target.value)}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className={labelCls} style={{ color: muted }}>
                    Bairro
                  </label>
                  <input
                    className={inputCls}
                    style={inputStyle}
                    value={form.bairro}
                    onChange={(e) => setField('bairro', e.target.value)}
                  />
                </div>
                <div>
                  <label className={labelCls} style={{ color: muted }}>
                    UF
                  </label>
                  <select
                    className={inputCls}
                    style={inputStyle}
                    value={form.uf}
                    onChange={(e) => setField('uf', e.target.value)}
                  >
                    {UFS_BRASIL.map((uf) => (
                      <option key={uf} value={uf}>
                        {uf}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className={labelCls} style={{ color: muted }}>
                  Cidade
                </label>
                <input
                  className={inputCls}
                  style={inputStyle}
                  value={form.cidade}
                  onChange={(e) => setField('cidade', e.target.value)}
                />
              </div>
            </div>
          </GlassCard>
        ) : null}

        {error ? (
          <p className="mb-4 text-center text-sm" style={{ color: '#ef4444' }}>
            {error}
          </p>
        ) : null}

        <div className="flex flex-col sm:flex-row gap-3">
          {lockedEquipe ? (
            <button
              type="button"
              disabled={saving}
              onClick={onContinuar}
              className="flex-1 rounded-xl px-5 py-3.5 text-sm font-bold transition-opacity disabled:opacity-50"
              style={{
                background: 'linear-gradient(135deg,#D4AF37,#B8941F)',
                color: '#0a0a0a',
                boxShadow: '0 8px 24px rgba(212,175,55,0.28)',
              }}
            >
              {saving ? (
                <span className="inline-flex items-center gap-2 justify-center">
                  <Loader2 size={16} className="animate-spin" /> Salvando…
                </span>
              ) : (
                'Continuar'
              )}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={!choice || saving || (showForm && cnpjInvalido)}
                onClick={() => {
                  if (showForm && !trySubmit({ nome: form.nome })) return
                  onContinuar()
                }}
                className="flex-1 rounded-xl px-5 py-3.5 text-sm font-bold transition-opacity disabled:opacity-50"
                style={{
                  background: 'linear-gradient(135deg,#D4AF37,#B8941F)',
                  color: '#0a0a0a',
                  boxShadow: '0 8px 24px rgba(212,175,55,0.28)',
                }}
              >
                {saving ? (
                  <span className="inline-flex items-center gap-2 justify-center">
                    <Loader2 size={16} className="animate-spin" /> Salvando…
                  </span>
                ) : choice === 'autonomo' ? (
                  'Continuar com escritório autônomo'
                ) : choice === 'escritorio' ? (
                  'Salvar e convidar equipe'
                ) : (
                  'Escolha uma opção'
                )}
              </button>
              {showForm ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setSubmitted(false)
                    onPreencherDepois()
                  }}
                  className="sm:w-auto rounded-xl px-5 py-3.5 text-sm font-medium hover:underline disabled:opacity-50"
                  style={{ color: muted }}
                >
                  Preencher depois
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

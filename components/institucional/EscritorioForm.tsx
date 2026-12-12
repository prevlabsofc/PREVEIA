'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Building2, Check, Loader2 } from 'lucide-react'
import { createBrowserClient } from '@supabase/ssr'
import { GlassCard } from '@/components/GlassCard'
import { CnpjPrimeiroSection } from '@/components/escritorio/CnpjPrimeiroSection'
import { LogoDropField } from '@/components/media/LogoDropField'
import { mascaraCEP } from '@/lib/formatar-endereco'
import { cnpjSomenteDigitos } from '@/lib/escritorio'
import { UFS_BRASIL } from '@/lib/estados-brasil'
import {
  FORM_ERROR_BORDER,
  FORM_ERROR_MSG,
  useSubmitValidation,
} from '@/lib/ui/form-validation'
import type { Database } from '@/lib/supabase/database.types'

const supabaseBrowser = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

export type EscritorioFormState = {
  nome: string
  cnpj: string
  oab_sociedade: string
  logo_url: string
  /** Frase/resumo opcional no topo da sidebar (máx. 60). */
  descricao_curta?: string
  cep: string
  logradouro: string
  numero: string
  complemento: string
  bairro: string
  cidade: string
  uf: string
  email_intimacao: string
  email_comercial: string
  telefone: string
}

type Props = {
  form: EscritorioFormState
  setForm: React.Dispatch<React.SetStateAction<EscritorioFormState>>
  setField: <K extends keyof EscritorioFormState>(k: K, v: EscritorioFormState[K]) => void
  mesmoEmail: boolean
  setMesmoEmail: (v: boolean) => void
  readOnly: boolean
  isLight: boolean
  saving: boolean
  saved: boolean
  onSalvar: () => void
  canEdit: boolean
  /** Esconde o botão Salvar (quando o rodapé sticky da Institucional assume). */
  hideSalvar?: boolean
  highlightCampo?: string | null
  /** Expõe validação submit-first para o pai (rodapé sticky). */
  onBindValidar?: (fn: () => boolean) => void
  /** Texto para membro de equipe (campo travado). */
  avisoEquipe?: string | null
  /** ID do escritório (para upload em offices.logo_url). */
  officeId?: string | null
  /** Campo de logo — oculto no modo autônomo (logo fica na aba Advogado). Default true. */
  showLogo?: boolean
}

function temDadosEscritorio(form: EscritorioFormState): boolean {
  return Boolean(
    form.nome.trim() ||
      cnpjSomenteDigitos(form.cnpj) ||
      form.cep ||
      form.logradouro ||
      form.telefone ||
      form.email_intimacao ||
      form.logo_url ||
      form.oab_sociedade,
  )
}

export function EscritorioForm({
  form,
  setForm,
  setField,
  mesmoEmail,
  setMesmoEmail,
  readOnly,
  isLight,
  saving,
  saved,
  onSalvar,
  canEdit,
  hideSalvar,
  highlightCampo,
  onBindValidar,
  avisoEquipe,
  officeId,
  showLogo = true,
}: Props) {
  const [cepBuscando, setCepBuscando] = useState(false)
  const [cnpjSubmitted, setCnpjSubmitted] = useState(false)
  const campoRefs = useRef<Record<string, HTMLElement | null>>({})
  const cnpjValidarRef = useRef<(() => boolean) | null>(null)
  const { fieldRefs, trySubmit, hasError, asteriskColor } = useSubmitValidation()

  useEffect(() => {
    if (!highlightCampo) return
    const el = campoRefs.current[highlightCampo]
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.classList.add('ring-2', 'ring-[#D4AF37]')
    const input = el.querySelector('input, textarea, select') as HTMLElement | null
    input?.focus?.()
    const t = setTimeout(() => el.classList.remove('ring-2', 'ring-[#D4AF37]'), 2500)
    return () => clearTimeout(t)
  }, [highlightCampo])

  const validarObrigatorios = useCallback((): boolean => {
    setCnpjSubmitted(true)
    if (cnpjValidarRef.current && !cnpjValidarRef.current()) return false
    fieldRefs.current.nome = campoRefs.current.nome
    return trySubmit({ nome: form.nome })
  }, [form.nome, trySubmit, fieldRefs])

  useEffect(() => {
    onBindValidar?.(validarObrigatorios)
  }, [onBindValidar, validarObrigatorios])

  function handleSalvar() {
    if (!validarObrigatorios()) return
    onSalvar()
  }

  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const inputCls = 'w-full px-4 rounded-xl text-sm outline-none disabled:opacity-70'
  const inputStyle: CSSProperties = {
    height: 48,
    background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.04)',
    border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.08)',
    color: title,
  }
  const labelCls = 'block text-xs font-medium mb-1.5'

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

  return (
    <GlassCard intensity={0.4} style={{ padding: 28 }}>
      <div className="flex items-center gap-2 mb-5">
        <Building2 size={18} color="#D4AF37" />
        <h2 className="font-bold" style={{ color: title }}>
          Escritório
        </h2>
      </div>

      {avisoEquipe ? (
        <p className="text-sm mb-4" style={{ color: muted }}>
          {avisoEquipe}
        </p>
      ) : null}

      <CnpjPrimeiroSection
        cnpj={form.cnpj}
        onCnpjChange={(v) => setField('cnpj', v)}
        onAplicarDados={(dados) => {
          setForm((f) => ({
            ...f,
            nome: dados.nome || f.nome,
            telefone: dados.telefone || f.telefone,
            email_intimacao: dados.email || f.email_intimacao,
            email_comercial: mesmoEmail
              ? dados.email || f.email_comercial
              : f.email_comercial || dados.email || '',
            cep: dados.cep || f.cep,
            logradouro: dados.logradouro || f.logradouro,
            numero: dados.numero || f.numero,
            complemento: dados.complemento || f.complemento,
            bairro: dados.bairro || f.bairro,
            cidade: dados.cidade || f.cidade,
            uf: dados.uf || f.uf,
          }))
        }}
        initiallyExpanded={temDadosEscritorio(form)}
        submitted={cnpjSubmitted}
        readOnly={readOnly}
        isLight={isLight}
        inputCls={inputCls}
        inputStyle={inputStyle}
        labelCls={labelCls}
        validarRef={cnpjValidarRef}
      >
        <div ref={(el) => { campoRefs.current.nome = el; fieldRefs.current.nome = el }}>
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
            disabled={readOnly}
            onChange={(e) => setField('nome', e.target.value)}
          />
          {hasError(form.nome) && (
            <p className="text-[11px] mt-1.5" style={{ color: '#EF4444' }}>
              {FORM_ERROR_MSG}
            </p>
          )}
        </div>

        {showLogo ? (
          <div>
            <label className={labelCls} style={{ color: muted }}>
              Logo do escritório
            </label>
            <p className="text-[11px] mb-2" style={{ color: muted }}>
              Opcional. Arraste, clique ou cole em qualquer lugar do bloco.
            </p>
            {officeId && !readOnly ? (
              <LogoDropField
                mode="office"
                supabase={supabaseBrowser}
                officeId={officeId}
                value={form.logo_url || null}
                onChange={(url) => setField('logo_url', url || '')}
                autoPersist={false}
                isLight={isLight}
                compact
              />
            ) : form.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={form.logo_url}
                alt=""
                className="w-16 h-16 object-contain rounded-xl"
              />
            ) : (
              <p className="text-xs" style={{ color: muted }}>
                {readOnly ? 'Sem logo.' : 'Salve o escritório para enviar a logo.'}
              </p>
            )}
          </div>
        ) : null}

        <div>
          <label className={labelCls} style={{ color: muted }}>
            Descrição curta do escritório
          </label>
          <input
            className={inputCls}
            style={inputStyle}
            value={form.descricao_curta || ''}
            disabled={readOnly}
            maxLength={60}
            placeholder="Ex.: Previdenciário · Lago da Pedra/MA"
            onChange={(e) => setField('descricao_curta', e.target.value.slice(0, 60))}
          />
          <p className="text-[11px] mt-1" style={{ color: muted }}>
            Opcional · até 60 caracteres. Se preenchida, substitui o resumo automático no topo.
            {' '}
            {String(form.descricao_curta || '').length}/60
          </p>
        </div>

        <div>
          <label className={labelCls} style={{ color: muted }}>
            OAB da sociedade (opcional)
          </label>
          <input
            className={inputCls}
            style={inputStyle}
            value={form.oab_sociedade}
            disabled={readOnly}
            placeholder="Ex.: 12345/SP"
            onChange={(e) => setField('oab_sociedade', e.target.value)}
          />
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div ref={(el) => { campoRefs.current.cep = el; campoRefs.current.endereco = el }}>
            <label className={labelCls} style={{ color: muted }}>
              CEP {cepBuscando && <Loader2 size={12} className="inline animate-spin ml-1" />}
            </label>
            <input
              className={inputCls}
              style={inputStyle}
              value={form.cep}
              disabled={readOnly}
              placeholder="00000-000"
              onChange={(e) => void onCepChange(e.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <label className={labelCls} style={{ color: muted }}>
              Logradouro
            </label>
            <input
              className={inputCls}
              style={inputStyle}
              value={form.logradouro}
              disabled={readOnly}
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
              disabled={readOnly}
              onChange={(e) => setField('numero', e.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <label className={labelCls} style={{ color: muted }}>
              Complemento
            </label>
            <input
              className={inputCls}
              style={inputStyle}
              value={form.complemento}
              disabled={readOnly}
              onChange={(e) => setField('complemento', e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls} style={{ color: muted }}>
              Bairro
            </label>
            <input
              className={inputCls}
              style={inputStyle}
              value={form.bairro}
              disabled={readOnly}
              onChange={(e) => setField('bairro', e.target.value)}
            />
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className={labelCls} style={{ color: muted }}>
              Cidade
            </label>
            <input
              className={inputCls}
              style={inputStyle}
              value={form.cidade}
              disabled={readOnly}
              onChange={(e) => setField('cidade', e.target.value)}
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
              disabled={readOnly}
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

        <div ref={(el) => { campoRefs.current.email_intimacao = el }}>
          <label className={labelCls} style={{ color: muted }}>
            E-mail para intimação
          </label>
          <input
            type="email"
            className={inputCls}
            style={inputStyle}
            value={form.email_intimacao}
            disabled={readOnly}
            onChange={(e) => setField('email_intimacao', e.target.value)}
          />
        </div>

        <div>
          <label className={labelCls} style={{ color: muted }}>
            E-mail comercial
          </label>
          <label className="flex items-center gap-2 mb-2 text-xs cursor-pointer" style={{ color: muted }}>
            <input
              type="checkbox"
              checked={mesmoEmail}
              disabled={readOnly}
              onChange={(e) => {
                const checked = e.target.checked
                setMesmoEmail(checked)
                if (checked) setField('email_comercial', form.email_intimacao)
              }}
            />
            Mesmo e-mail de intimação
          </label>
          <input
            type="email"
            className={inputCls}
            style={inputStyle}
            value={mesmoEmail ? form.email_intimacao : form.email_comercial}
            disabled={readOnly || mesmoEmail}
            onChange={(e) => setField('email_comercial', e.target.value)}
          />
        </div>

        <div>
          <label className={labelCls} style={{ color: muted }}>
            Telefone
          </label>
          <input
            className={inputCls}
            style={inputStyle}
            value={form.telefone}
            disabled={readOnly}
            onChange={(e) => setField('telefone', e.target.value)}
          />
        </div>

        {canEdit && !hideSalvar && (
          <button
            type="button"
            onClick={handleSalvar}
            disabled={saving}
            className="btn-gold flex items-center gap-2 px-6 py-3 rounded-xl text-sm mt-2"
          >
            {saving ? (
              <>
                <Loader2 size={16} className="animate-spin" /> Salvando...
              </>
            ) : saved ? (
              <>
                <Check size={16} /> Salvo
              </>
            ) : (
              'Salvar escritório'
            )}
          </button>
        )}
      </CnpjPrimeiroSection>
    </GlassCard>
  )
}

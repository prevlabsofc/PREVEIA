'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Building2, Check, Loader2, Upload } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { mascaraCEP } from '@/lib/formatar-endereco'
import {
  buscarCnpjBrasilApi,
  cnpjSomenteDigitos,
  logoEscritorioUsuario,
  mascaraCNPJ,
} from '@/lib/escritorio'
import { validarCnpj } from '@/lib/pagamentos/validacao'
import { UFS_BRASIL } from '@/lib/estados-brasil'

export type EscritorioFormState = {
  nome: string
  cnpj: string
  oab_sociedade: string
  logo_url: string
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
  uploading: boolean
  onUploadLogo: (file: File) => void
  saving: boolean
  saved: boolean
  onSalvar: () => void
  canEdit: boolean
  /** Esconde o botão Salvar (quando o rodapé sticky da Institucional assume). */
  hideSalvar?: boolean
  highlightCampo?: string | null
}

export function EscritorioForm({
  form,
  setForm,
  setField,
  mesmoEmail,
  setMesmoEmail,
  readOnly,
  isLight,
  uploading,
  onUploadLogo,
  saving,
  saved,
  onSalvar,
  canEdit,
  hideSalvar,
  highlightCampo,
}: Props) {
  const [cnpjBuscando, setCnpjBuscando] = useState(false)
  const [cnpjMsg, setCnpjMsg] = useState('')
  const [cepBuscando, setCepBuscando] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const logoInputRef = useRef<HTMLInputElement>(null)
  const campoRefs = useRef<Record<string, HTMLElement | null>>({})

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
  const lastCnpjBuscado = useRef('')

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
  const logoUrl = logoEscritorioUsuario(form.logo_url)

  async function onCnpjChange(raw: string) {
    const masked = mascaraCNPJ(raw)
    setField('cnpj', masked)
    setCnpjMsg('')
    const digits = cnpjSomenteDigitos(masked)
    if (digits.length === 0) return
    if (digits.length < 14) return
    if (!validarCnpj(digits)) {
      setCnpjMsg('CNPJ inválido.')
      return
    }
    if (digits === lastCnpjBuscado.current) return
    lastCnpjBuscado.current = digits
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
        telefone: data.ddd_telefone_1 || f.telefone,
        email_intimacao: data.email || f.email_intimacao,
        email_comercial: mesmoEmail
          ? data.email || f.email_comercial
          : f.email_comercial || data.email || '',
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

  return (
    <GlassCard intensity={0.4} style={{ padding: 28 }}>
      <div className="flex items-center gap-2 mb-5">
        <Building2 size={18} color="#D4AF37" />
        <h2 className="font-bold" style={{ color: title }}>
          Escritório
        </h2>
      </div>

      <div className="space-y-4">
        <div ref={(el) => { campoRefs.current.nome = el }}>
          <label className={labelCls} style={{ color: muted }}>
            Nome do escritório
          </label>
          <input
            className={inputCls}
            style={inputStyle}
            value={form.nome}
            disabled={readOnly}
            onChange={(e) => setField('nome', e.target.value)}
          />
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className={labelCls} style={{ color: muted }}>
              CNPJ {cnpjBuscando && <Loader2 size={12} className="inline animate-spin ml-1" />}
            </label>
            <input
              className={inputCls}
              style={inputStyle}
              value={form.cnpj}
              disabled={readOnly}
              placeholder="00.000.000/0000-00"
              onChange={(e) => void onCnpjChange(e.target.value)}
            />
            {cnpjMsg && (
              <p className="text-[11px] mt-1" style={{ color: '#D4AF37' }}>
                {cnpjMsg}
              </p>
            )}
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
        </div>

        <div>
          <label className={labelCls} style={{ color: muted }}>
            Logo
          </label>
          <div
            onDragOver={(e) => {
              if (readOnly) return
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              if (readOnly) return
              e.preventDefault()
              setDragOver(false)
              const file = e.dataTransfer.files?.[0]
              if (file) onUploadLogo(file)
            }}
            className="rounded-2xl p-5 flex items-center gap-5 transition-colors"
            style={{
              background: dragOver
                ? 'rgba(212,175,55,0.12)'
                : isLight
                  ? '#F8F8F8'
                  : 'rgba(255,255,255,0.03)',
              border: `1px dashed ${dragOver ? '#D4AF37' : isLight ? '#E0E0E0' : 'rgba(212,175,55,0.25)'}`,
            }}
          >
            <div
              className="w-20 h-20 rounded-2xl flex items-center justify-center overflow-hidden flex-shrink-0"
              style={{ background: '#fff', border: '1px solid rgba(212,175,55,0.25)' }}
            >
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt="Logo do escritório"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              ) : (
                <Upload size={26} color="#D4AF37" strokeWidth={1.75} />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm mb-2" style={{ color: title }}>
                {readOnly
                  ? 'Logo do escritório'
                  : 'Arraste e solte uma imagem ou clique para enviar'}
              </p>
              {!readOnly && (
                <>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      if (f) onUploadLogo(f)
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => logoInputRef.current?.click()}
                    className="btn-gold flex items-center gap-2 px-4 py-2 rounded-xl text-sm"
                  >
                    {uploading ? (
                      <>
                        <Loader2 size={15} className="animate-spin" /> Enviando...
                      </>
                    ) : (
                      <>
                        <Upload size={15} /> Enviar logo
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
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
            onClick={onSalvar}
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
      </div>
    </GlassCard>
  )
}

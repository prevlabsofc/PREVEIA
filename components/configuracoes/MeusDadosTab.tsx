'use client'
import { showToast } from '@/lib/ui/toast'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Check, Image as ImageIcon, Loader2 } from 'lucide-react'
import { SelectCidadeUf } from '@/components/forms/SelectCidadeUf'
import { SelfieField } from '@/components/selfie/SelfieField'
import { LogoDropField } from '@/components/media/LogoDropField'
import { AssinaturaDropField } from '@/components/media/AssinaturaDropField'
import { mascaraCEP } from '@/lib/formatar-endereco'
import { mascaraWhatsApp } from '@/lib/mascaras-contato'
import { mascaraCPF, validarCpf } from '@/lib/validar-form-peticao'
import { buscarEnderecoViaCep } from '@/lib/viacep'
import {
  FORM_ERROR_BORDER,
  FORM_ERROR_MSG,
  useSubmitValidation,
} from '@/lib/ui/form-validation'
import { carregarAssinaturaEscritorio } from '@/lib/assinatura-escritorio'
import { useLawyerProfile } from '@/components/providers/ProfileProvider'
import { emitProfileUpdated } from '@/lib/perfil/profile-events'

type Props = {
  me: Record<string, any>
  form: Record<string, any>
  set: (k: string, v: any) => void
  setForm: React.Dispatch<React.SetStateAction<any>>
  supabase: SupabaseClient
  isLight?: boolean
  highlightCampo?: string | null
  /** Esconde o botão Salvar (quando o rodapé sticky da Institucional assume). */
  hideSalvar?: boolean
  /** Expõe a função salvar para o pai (ex.: Salvar e continuar). */
  onBindSalvar?: (fn: () => Promise<boolean>) => void
  /** Campo de logo (lawyers.logo_url) — só escritório autônomo. */
  showLogo?: boolean
  /** Espelha logo em offices.logo_url (autônomo). */
  mirrorOfficeId?: string | null
}

type OfficeAddr = {
  cep?: string | null
  logradouro?: string | null
  numero?: string | null
  complemento?: string | null
  bairro?: string | null
  cidade?: string | null
  uf?: string | null
}

export function MeusDadosTab({
  me,
  form,
  set,
  setForm,
  supabase,
  isLight,
  highlightCampo,
  hideSalvar,
  onBindSalvar,
  showLogo = false,
  mirrorOfficeId,
}: Props) {
  const { patchLawyer, refreshLawyer } = useLawyerProfile()
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [cpfErro, setCpfErro] = useState<string | null>(null)
  const [emailMsg, setEmailMsg] = useState('')
  const [emailBusy, setEmailBusy] = useState(false)
  const [cepLoading, setCepLoading] = useState(false)
  const [assinaturaPreview, setAssinaturaPreview] = useState<string | null>(null)
  const [officeAddr, setOfficeAddr] = useState<OfficeAddr | null>(null)
  const campoRefs = useRef<Record<string, HTMLElement | null>>({})
  const { submitted, setSubmitted, fieldRefs, trySubmit, hasError, asteriskColor, focusField } =
    useSubmitValidation()

  const mesmoEscritorio = form.endereco_mesmo_escritorio !== false

  useEffect(() => {
    if (!form.signature_url || !me?.id) return
    let cancelled = false
    carregarAssinaturaEscritorio(supabase, me.id, { signatureUrl: form.signature_url }).then(
      (a) => {
        if (!cancelled) setAssinaturaPreview(a?.dataUrl ?? null)
      },
    )
    return () => {
      cancelled = true
    }
  }, [form.signature_url, me?.id, supabase])

  useEffect(() => {
    let cancelled = false
    async function loadOffice() {
      const officeId = me.office_id
      if (officeId && officeId !== me.id) {
        const { data } = await supabase
          .from('offices')
          .select('cep, logradouro, numero, complemento, bairro, cidade, uf')
          .eq('id', officeId)
          .maybeSingle()
        if (!cancelled && data) {
          setOfficeAddr(data)
          return
        }
      }
      // Fallback: dados do próprio perfil / escritório legado
      if (!cancelled) {
        setOfficeAddr({
          cep: me.cep || null,
          logradouro: me.endereco || me.office_address || null,
          numero: null,
          complemento: null,
          bairro: null,
          cidade: me.cidade || null,
          uf: me.estado || me.oab_uf || null,
        })
      }
    }
    void loadOffice()
    return () => {
      cancelled = true
    }
  }, [me, supabase])

  useEffect(() => {
    if (!highlightCampo) return
    const el = campoRefs.current[highlightCampo]
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el.classList.add('ring-2', 'ring-[#D4AF37]')
      const t = setTimeout(() => el.classList.remove('ring-2', 'ring-[#D4AF37]'), 2500)
      return () => clearTimeout(t)
    }
  }, [highlightCampo])

  const copiarEnderecoEscritorio = useCallback(() => {
    if (!officeAddr) return
    setForm((f: any) => ({
      ...f,
      endereco_mesmo_escritorio: true,
      endereco_cep: officeAddr.cep || f.endereco_cep || '',
      endereco_logradouro: officeAddr.logradouro || f.endereco_logradouro || '',
      endereco_numero: officeAddr.numero || f.endereco_numero || '',
      endereco_complemento: officeAddr.complemento || f.endereco_complemento || '',
      endereco_bairro: officeAddr.bairro || f.endereco_bairro || '',
      endereco_cidade: officeAddr.cidade || f.cidade || f.endereco_cidade || '',
      endereco_uf: officeAddr.uf || f.estado || f.endereco_uf || '',
    }))
  }, [officeAddr, setForm])

  async function onCepChange(raw: string) {
    const v = mascaraCEP(raw)
    set('endereco_cep', v)
    const n = v.replace(/\D/g, '')
    if (n.length !== 8) return
    setCepLoading(true)
    const end = await buscarEnderecoViaCep(n)
    setCepLoading(false)
    if (!end) return
    setForm((f: any) => ({
      ...f,
      endereco_cep: end.cep,
      endereco_logradouro: end.logradouro || f.endereco_logradouro,
      endereco_bairro: end.bairro || f.endereco_bairro,
      endereco_cidade: end.cidade || f.endereco_cidade,
      endereco_uf: end.uf || f.endereco_uf,
      // Alinha cidade/estado do perfil se ainda vazios
      cidade: f.cidade || end.cidade,
      estado: f.estado || end.uf,
    }))
  }

  async function alterarEmail() {
    setEmailMsg('')
    const novo = String(form.email || '').trim().toLowerCase()
    if (!novo || !novo.includes('@')) {
      setEmailMsg('Informe um email válido.')
      return
    }
    if (novo === String(me.email || '').trim().toLowerCase()) {
      setEmailMsg('Esse já é o email atual.')
      return
    }
    setEmailBusy(true)
    const { error } = await supabase.auth.updateUser({
      email: novo,
    })
    setEmailBusy(false)
    if (error) {
      setEmailMsg(error.message || 'Não foi possível solicitar a troca de email.')
      return
    }
    setEmailMsg('Enviamos um link de confirmação para o novo email')
  }

  const salvar = useCallback(async (): Promise<boolean> => {
    fieldRefs.current.name = campoRefs.current.name
    fieldRefs.current.cpf = campoRefs.current.cpf
    setSubmitted(true)
    if (!trySubmit({ name: form.name || '', cpf: form.cpf || '' })) {
      return false
    }
    const errCpf = validarCpf(form.cpf || '', { obrigatorio: true })
    if (errCpf) {
      setCpfErro(errCpf)
      focusField('cpf')
      return false
    }
    setCpfErro(null)
    setSaving(true)

    // Colunas reais de produção: cep, endereco, cidade, estado
    // (endereco_* estruturado só após migration — ver _COPIAR_NO_SUPABASE_LAWYERS_COLUNAS_PENDENTES)
    const mesmoEscritorio = form.endereco_mesmo_escritorio !== false
    const cep = mesmoEscritorio && officeAddr
      ? officeAddr.cep || form.endereco_cep
      : form.endereco_cep
    const cidade = mesmoEscritorio && officeAddr
      ? officeAddr.cidade || form.cidade || form.endereco_cidade
      : form.cidade || form.endereco_cidade
    const estado = mesmoEscritorio && officeAddr
      ? officeAddr.uf || form.estado || form.endereco_uf
      : form.estado || form.endereco_uf
    const logradouro = mesmoEscritorio && officeAddr
      ? officeAddr.logradouro || form.endereco_logradouro
      : form.endereco_logradouro
    const numero = mesmoEscritorio && officeAddr
      ? officeAddr.numero || form.endereco_numero
      : form.endereco_numero
    const complemento = mesmoEscritorio && officeAddr
      ? officeAddr.complemento || form.endereco_complemento
      : form.endereco_complemento
    const bairro = mesmoEscritorio && officeAddr
      ? officeAddr.bairro || form.endereco_bairro
      : form.endereco_bairro
    const enderecoLinha = [logradouro, numero, complemento, bairro]
      .map((p) => String(p || '').trim())
      .filter(Boolean)
      .join(', ')

    const payload: Record<string, unknown> = {
      name: form.name,
      whatsapp: form.whatsapp,
      phone: form.whatsapp || form.phone,
      cpf: form.cpf,
      cidade: cidade || form.cidade,
      estado: estado || form.estado,
      cep: cep || null,
      endereco: enderecoLinha || null,
      endereco_mesmo_escritorio: mesmoEscritorio,
      selfie_url: form.selfie_url,
      signature_url: form.signature_url,
      logo_url: form.logo_url || null,
    }

    const { error } = await supabase.from('lawyers').update(payload).eq('id', me.id)
    setSaving(false)
    if (error) {
      showToast('Erro ao salvar: ' + error.message)
      return false
    }
    patchLawyer(payload as Record<string, unknown>)
    emitProfileUpdated()
    void refreshLawyer(true)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    return true
  }, [
    form,
    officeAddr,
    me.id,
    supabase,
    fieldRefs,
    trySubmit,
    setSubmitted,
    focusField,
    patchLawyer,
    refreshLawyer,
  ])

  useEffect(() => {
    onBindSalvar?.(salvar)
  }, [onBindSalvar, salvar])

  const inputCls = 'input-glass w-full px-4 text-sm'
  const labelCls = 'block text-xs font-medium mb-1.5'
  const nomeErro = hasError(form.name)
  const cpfEmptyErro = hasError(form.cpf)
  const cpfShowErro = cpfEmptyErro || (submitted && !!cpfErro)

  return (
    <div className="space-y-5">
      <div ref={(el) => { campoRefs.current.name = el; fieldRefs.current.name = el }}>
        <label className={labelCls} style={{ color: '#bbb' }}>
          Nome completo{' '}
          <span style={{ color: asteriskColor(form.name) }}>*</span>
        </label>
        <input
          value={form.name || ''}
          onChange={(e) => set('name', e.target.value)}
          className={inputCls}
          style={{
            height: 48,
            border: nomeErro ? FORM_ERROR_BORDER : undefined,
          }}
          spellCheck
        />
        {nomeErro && (
          <p className="text-[11px] mt-1.5" style={{ color: '#EF4444' }}>
            {FORM_ERROR_MSG}
          </p>
        )}
      </div>

      <div ref={(el) => { campoRefs.current.cpf = el; fieldRefs.current.cpf = el }}>
        <label className={labelCls} style={{ color: '#bbb' }}>
          CPF{' '}
          <span style={{ color: asteriskColor(form.cpf) }}>*</span>
        </label>
        <input
          value={form.cpf || ''}
          onChange={(e) => {
            const v = mascaraCPF(e.target.value)
            set('cpf', v)
            if (!submitted) {
              setCpfErro(null)
              return
            }
            const digits = v.replace(/\D/g, '')
            if (digits.length === 0) setCpfErro(null)
            else if (digits.length < 11) setCpfErro('CPF deve ter 11 dígitos')
            else setCpfErro(validarCpf(v, { obrigatorio: true }))
          }}
          placeholder="000.000.000-00"
          inputMode="numeric"
          maxLength={14}
          className={inputCls}
          style={{
            height: 48,
            border: cpfShowErro ? FORM_ERROR_BORDER : undefined,
          }}
        />
        {cpfEmptyErro && !cpfErro ? (
          <p className="text-[11px] mt-1.5" style={{ color: '#EF4444' }}>
            {FORM_ERROR_MSG}
          </p>
        ) : submitted && cpfErro ? (
          <p className="text-[11px] mt-1.5" style={{ color: '#EF4444' }}>
            {cpfErro}
          </p>
        ) : null}
      </div>

      <div ref={(el) => { campoRefs.current.email = el }}>
        <label className={labelCls} style={{ color: '#bbb' }}>
          Email
        </label>
        <div className="flex gap-2 flex-col sm:flex-row">
          <input
            type="email"
            value={form.email || ''}
            onChange={(e) => set('email', e.target.value)}
            className={inputCls}
            style={{ height: 48 }}
          />
          <button
            type="button"
            onClick={alterarEmail}
            disabled={emailBusy}
            className="btn-gold flex items-center justify-center gap-2 px-4 rounded-xl text-sm whitespace-nowrap"
            style={{ height: 48, minWidth: 140 }}
          >
            {emailBusy ? (
              <>
                <Loader2 size={15} className="animate-spin" /> Enviando…
              </>
            ) : (
              'Alterar email'
            )}
          </button>
        </div>
        {emailMsg && (
          <p
            className="text-xs mt-1.5"
            style={{
              color: emailMsg.includes('Enviamos') ? '#22C55E' : '#EF4444',
            }}
          >
            {emailMsg}
          </p>
        )}
        <p className="text-[11px] mt-1" style={{ color: isLight ? '#6B7280' : '#666' }}>
          A confirmação atualiza o email da conta. Após clicar no link, o perfil será sincronizado
          automaticamente.
        </p>
      </div>

      <div ref={(el) => { campoRefs.current.whatsapp = el }}>
        <label className={labelCls} style={{ color: '#bbb' }}>
          WhatsApp
        </label>
        <input
          value={form.whatsapp || ''}
          onChange={(e) => set('whatsapp', mascaraWhatsApp(e.target.value))}
          placeholder="(99) 99999-9999"
          inputMode="tel"
          className={inputCls}
          style={{ height: 48 }}
        />
      </div>

      <div ref={(el) => { campoRefs.current.cidade = el }}>
        <SelectCidadeUf
          uf={form.estado || ''}
          cidade={form.cidade || ''}
          onUfChange={(uf) => set('estado', uf)}
          onCidadeChange={(cidade) => set('cidade', cidade)}
          ufLabel="Estado"
          cidadeLabel="Cidade"
        />
      </div>

      <div
        ref={(el) => { campoRefs.current.endereco = el }}
        className="pt-2 space-y-3"
        style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}
      >
        <p className="text-sm font-semibold" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
          Endereço
        </p>
        <p className="text-xs" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
          O endereço é o mesmo do escritório?
        </p>
        <div className="flex gap-2">
          {[
            { v: true, label: 'Sim' },
            { v: false, label: 'Não' },
          ].map((op) => {
            const ativo = mesmoEscritorio === op.v
            return (
              <button
                key={op.label}
                type="button"
                onClick={() => {
                  if (op.v) copiarEnderecoEscritorio()
                  else set('endereco_mesmo_escritorio', false)
                }}
                className="px-4 py-2 rounded-xl text-sm font-medium transition-all"
                style={{
                  background: ativo ? 'rgba(212,175,55,0.15)' : 'rgba(255,255,255,0.03)',
                  border: ativo
                    ? '1px solid rgba(212,175,55,0.4)'
                    : '1px solid rgba(255,255,255,0.1)',
                  color: ativo ? '#D4AF37' : isLight ? '#333' : '#aaa',
                }}
              >
                {op.label}
              </button>
            )
          })}
        </div>

        {mesmoEscritorio ? (
          <div
            className="p-3 rounded-xl text-xs leading-relaxed"
            style={{
              background: isLight ? '#FAFAFA' : 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(212,175,55,0.15)',
              color: isLight ? '#5E5E5E' : '#999',
            }}
          >
            Usando endereço do escritório
            {officeAddr?.cidade || officeAddr?.uf
              ? `: ${[officeAddr?.logradouro, officeAddr?.numero, officeAddr?.bairro, [officeAddr?.cidade, officeAddr?.uf].filter(Boolean).join('/')].filter(Boolean).join(', ')}`
              : ' (cadastre o endereço na aba Escritório se ainda não houver).'}
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label className={labelCls} style={{ color: '#bbb' }}>
                CEP {cepLoading ? '· buscando…' : ''}
              </label>
              <input
                value={form.endereco_cep || ''}
                onChange={(e) => void onCepChange(e.target.value)}
                placeholder="00000-000"
                inputMode="numeric"
                className={inputCls}
                style={{ height: 48 }}
              />
            </div>
            <div>
              <label className={labelCls} style={{ color: '#bbb' }}>
                Rua / Logradouro
              </label>
              <input
                value={form.endereco_logradouro || ''}
                onChange={(e) => set('endereco_logradouro', e.target.value)}
                className={inputCls}
                style={{ height: 48 }}
                spellCheck
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls} style={{ color: '#bbb' }}>
                  Número
                </label>
                <input
                  value={form.endereco_numero || ''}
                  onChange={(e) => set('endereco_numero', e.target.value)}
                  className={inputCls}
                  style={{ height: 48 }}
                />
              </div>
              <div>
                <label className={labelCls} style={{ color: '#bbb' }}>
                  Complemento
                </label>
                <input
                  value={form.endereco_complemento || ''}
                  onChange={(e) => set('endereco_complemento', e.target.value)}
                  className={inputCls}
                  style={{ height: 48 }}
                  spellCheck
                />
              </div>
            </div>
            <div>
              <label className={labelCls} style={{ color: '#bbb' }}>
                Bairro
              </label>
              <input
                value={form.endereco_bairro || ''}
                onChange={(e) => set('endereco_bairro', e.target.value)}
                className={inputCls}
                style={{ height: 48 }}
                spellCheck
              />
            </div>
            <SelectCidadeUf
              uf={form.endereco_uf || form.estado || ''}
              cidade={form.endereco_cidade || ''}
              onUfChange={(uf) => set('endereco_uf', uf)}
              onCidadeChange={(cidade) => set('endereco_cidade', cidade)}
              ufLabel="UF"
              cidadeLabel="Cidade"
            />
          </div>
        )}
      </div>

      {showLogo ? (
        <div
          ref={(el) => { campoRefs.current.logo = el }}
          className="pt-2 space-y-3"
          style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}
        >
          <p className="text-sm font-semibold flex items-center gap-2" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
            <ImageIcon size={16} color="#D4AF37" />
            Logo
          </p>
          <p className="text-xs" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
            Opcional. Aparece no topo das suas petições. Arraste, clique ou cole — salva sozinho.
          </p>
          <LogoDropField
            mode="lawyer"
            supabase={supabase}
            lawyerId={String(me?.id || '')}
            mirrorOfficeId={mirrorOfficeId}
            value={form.logo_url || null}
            onChange={(url) => set('logo_url', url)}
            isLight={isLight}
          />
        </div>
      ) : null}

      <div
        ref={(el) => { campoRefs.current.selfie = el }}
        className="pt-2 space-y-3"
        style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}
      >
        <p className="text-sm font-semibold" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
          Foto de perfil{' '}
          <span className="font-normal text-xs" style={{ color: '#888' }}>(opcional)</span>
        </p>
        <p className="text-xs" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
          Aparece no avatar, no chat, na equipe e no perfil público. Arraste, escolha um arquivo ou
          tire uma selfie.
        </p>
        <SelfieField
          lawyerId={String(me?.id || '')}
          supabase={supabase}
          value={form.selfie_url || null}
          isLight={isLight}
          onChange={(url) => set('selfie_url', url)}
        />
      </div>

      <div
        ref={(el) => { campoRefs.current.assinatura = el }}
        className="pt-2 space-y-3"
        style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}
      >
        <p className="text-sm font-semibold" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
          Assinatura
        </p>
        <p className="text-xs" style={{ color: isLight ? '#5E5E5E' : '#888' }}>
          PNG, JPG ou PDF · até 5 MB. Fundo branco removido automaticamente. Aparece nas petições.
        </p>
        <AssinaturaDropField
          supabase={supabase}
          lawyerId={String(me?.id || '')}
          signatureUrl={form.signature_url}
          previewUrl={assinaturaPreview}
          isLight={isLight}
          onChange={(path, preview) => {
            set('signature_url', path)
            setAssinaturaPreview(preview)
          }}
        />
      </div>

      {!hideSalvar && (
        <button
          type="button"
          onClick={() => void salvar()}
          disabled={saving}
          className="btn-gold flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm mt-2"
        >
          {saving ? (
            <>
              <Loader2 size={15} className="animate-spin" /> Salvando...
            </>
          ) : saved ? (
            <>
              <Check size={15} /> Salvo!
            </>
          ) : (
            'Salvar Alterações'
          )}
        </button>
      )}
    </div>
  )
}

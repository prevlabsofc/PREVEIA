'use client'
import { showToast } from '@/lib/ui/toast'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Check, Loader2, PenTool, Upload } from 'lucide-react'
import { SelectCidadeUf } from '@/components/forms/SelectCidadeUf'
import { mascaraCEP } from '@/lib/formatar-endereco'
import { mascaraWhatsApp } from '@/lib/mascaras-contato'
import { mascaraCPF, validarCpf } from '@/lib/validar-form-peticao'
import { buscarEnderecoViaCep } from '@/lib/viacep'
import {
  ASSINATURA_MAX_BYTES,
  SIGNATURES_BUCKET,
  assinaturaDeBytesPng,
  caminhoAssinaturaStorage,
  carregarAssinaturaEscritorio,
} from '@/lib/assinatura-escritorio'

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
}: Props) {
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [cpfErro, setCpfErro] = useState<string | null>(null)
  const [emailMsg, setEmailMsg] = useState('')
  const [emailBusy, setEmailBusy] = useState(false)
  const [cepLoading, setCepLoading] = useState(false)
  const [assinaturaPreview, setAssinaturaPreview] = useState<string | null>(null)
  const [assinaturaMsg, setAssinaturaMsg] = useState('')
  const [selfiePreview, setSelfiePreview] = useState<string | null>(form.selfie_url || null)
  const [selfieDrag, setSelfieDrag] = useState(false)
  const [officeAddr, setOfficeAddr] = useState<OfficeAddr | null>(null)
  const selfieRef = useRef<HTMLInputElement>(null)
  const signRef = useRef<HTMLInputElement>(null)
  const campoRefs = useRef<Record<string, HTMLElement | null>>({})

  const mesmoEscritorio = form.endereco_mesmo_escritorio !== false

  // Valida CPF já carregado (ex.: valor com 10 dígitos no banco).
  useEffect(() => {
    const raw = String(form.cpf || '').trim()
    if (!raw) {
      setCpfErro(null)
      return
    }
    const digits = raw.replace(/\D/g, '')
    if (digits.length === 0) {
      setCpfErro(null)
      return
    }
    setCpfErro(validarCpf(raw, { obrigatorio: false }))
  }, [form.cpf])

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

  async function uploadSelfie(file: File) {
    if (!me?.id) return
    if (!file.type.startsWith('image/')) {
      showToast('Envie uma imagem (JPG, PNG ou WEBP).')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Arquivo muito grande (máximo 5 MB).')
      return
    }
    setUploading(true)
    const ext = file.name.split('.').pop() || 'jpg'
    const path = `${me.id}/selfie.${ext}`
    const { error } = await supabase.storage.from('selfies').upload(path, file, {
      upsert: true,
      contentType: file.type,
    })
    if (error) {
      setUploading(false)
      showToast('Erro ao enviar selfie: ' + error.message)
      return
    }
    const { data: pub } = supabase.storage.from('selfies').getPublicUrl(path)
    const url = `${pub.publicUrl}?t=${Date.now()}`
    set('selfie_url', url)
    setSelfiePreview(url)
    await supabase.from('lawyers').update({ selfie_url: url }).eq('id', me.id)
    setUploading(false)
  }

  async function uploadAssinatura(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !me) return
    setAssinaturaMsg('')
    if (file.size > ASSINATURA_MAX_BYTES) {
      setAssinaturaMsg('Arquivo muito grande (máximo 3 MB).')
      return
    }
    const assinatura = assinaturaDeBytesPng(new Uint8Array(await file.arrayBuffer()))
    if (!assinatura) {
      setAssinaturaMsg('Envie uma imagem PNG válida.')
      return
    }
    setUploading(true)
    const path = `${me.id}/assinatura.png`
    const { error } = await supabase.storage
      .from(SIGNATURES_BUCKET)
      .upload(path, file, { upsert: true, contentType: 'image/png' })
    if (error) {
      setUploading(false)
      setAssinaturaMsg('Erro ao enviar: ' + error.message)
      return
    }
    const { error: dbErr } = await supabase
      .from('lawyers')
      .update({ signature_url: path })
      .eq('id', me.id)
    setUploading(false)
    if (dbErr) {
      setAssinaturaMsg('Erro ao salvar: ' + dbErr.message)
      return
    }
    set('signature_url', path)
    setAssinaturaPreview(assinatura.dataUrl)
    setAssinaturaMsg('Assinatura salva.')
  }

  async function removerAssinatura() {
    if (!me) return
    if (!confirm('Remover a imagem da assinatura?')) return
    setUploading(true)
    const path = caminhoAssinaturaStorage(form.signature_url)
    if (path) await supabase.storage.from(SIGNATURES_BUCKET).remove([path])
    await supabase.from('lawyers').update({ signature_url: null }).eq('id', me.id)
    set('signature_url', null)
    setAssinaturaPreview(null)
    setAssinaturaMsg('Assinatura removida.')
    setUploading(false)
  }

  const salvar = useCallback(async (): Promise<boolean> => {
    const errCpf = validarCpf(form.cpf || '', { obrigatorio: false })
    if (errCpf && String(form.cpf || '').trim()) {
      setCpfErro(errCpf)
      return false
    }
    setCpfErro(null)
    setSaving(true)

    const payload: Record<string, unknown> = {
      name: form.name,
      whatsapp: form.whatsapp,
      phone: form.whatsapp || form.phone,
      cpf: form.cpf,
      cidade: form.cidade,
      estado: form.estado,
      endereco_mesmo_escritorio: form.endereco_mesmo_escritorio !== false,
      endereco_cep: form.endereco_cep,
      endereco_logradouro: form.endereco_logradouro,
      endereco_numero: form.endereco_numero,
      endereco_complemento: form.endereco_complemento,
      endereco_bairro: form.endereco_bairro,
      endereco_cidade: form.endereco_cidade,
      endereco_uf: form.endereco_uf,
      selfie_url: form.selfie_url,
      signature_url: form.signature_url,
    }

    if (payload.endereco_mesmo_escritorio && officeAddr) {
      payload.endereco_cep = officeAddr.cep || form.endereco_cep
      payload.endereco_logradouro = officeAddr.logradouro || form.endereco_logradouro
      payload.endereco_numero = officeAddr.numero || form.endereco_numero
      payload.endereco_complemento = officeAddr.complemento || form.endereco_complemento
      payload.endereco_bairro = officeAddr.bairro || form.endereco_bairro
      payload.endereco_cidade = officeAddr.cidade || form.cidade || form.endereco_cidade
      payload.endereco_uf = officeAddr.uf || form.estado || form.endereco_uf
    }

    const { error } = await supabase.from('lawyers').update(payload).eq('id', me.id)
    setSaving(false)
    if (error) {
      showToast('Erro ao salvar: ' + error.message)
      return false
    }
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    return true
  }, [form, officeAddr, me.id, supabase])

  useEffect(() => {
    onBindSalvar?.(salvar)
  }, [onBindSalvar, salvar])

  const inputCls = 'input-glass w-full px-4 text-sm'
  const labelCls = 'block text-xs font-medium mb-1.5'

  return (
    <div className="space-y-5">
      <div ref={(el) => { campoRefs.current.name = el }}>
        <label className={labelCls} style={{ color: '#bbb' }}>
          Nome completo
        </label>
        <input
          value={form.name || ''}
          onChange={(e) => set('name', e.target.value)}
          className={inputCls}
          style={{ height: 48 }}
          spellCheck
        />
      </div>

      <div ref={(el) => { campoRefs.current.cpf = el }}>
        <label className={labelCls} style={{ color: '#bbb' }}>
          CPF
        </label>
        <input
          value={form.cpf || ''}
          onChange={(e) => {
            const v = mascaraCPF(e.target.value)
            set('cpf', v)
            const digits = v.replace(/\D/g, '')
            if (digits.length === 0) setCpfErro(null)
            else if (digits.length < 11) setCpfErro('CPF deve ter 11 dígitos')
            else setCpfErro(validarCpf(v, { obrigatorio: true }))
          }}
          onBlur={() => {
            const raw = String(form.cpf || '').trim()
            if (!raw) {
              setCpfErro(null)
              return
            }
            setCpfErro(validarCpf(raw, { obrigatorio: false }))
          }}
          placeholder="000.000.000-00"
          inputMode="numeric"
          maxLength={14}
          className={inputCls}
          style={{
            height: 48,
            borderColor: cpfErro ? '#EF4444' : undefined,
          }}
        />
        {cpfErro && (
          <p className="text-xs mt-1" style={{ color: '#EF4444' }}>
            {cpfErro}
          </p>
        )}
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

      <div
        className="pt-2 space-y-3"
        style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}
      >
        <p className="text-sm font-semibold" style={{ color: isLight ? '#1E1E1E' : '#fff' }}>
          Selfie <span className="font-normal text-xs" style={{ color: '#888' }}>(opcional)</span>
        </p>
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setSelfieDrag(true)
          }}
          onDragLeave={() => setSelfieDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setSelfieDrag(false)
            const file = e.dataTransfer.files?.[0]
            if (file) void uploadSelfie(file)
          }}
          onClick={() => selfieRef.current?.click()}
          className="flex flex-col items-center justify-center cursor-pointer rounded-2xl transition-all"
          style={{
            border: `1px dashed ${selfieDrag ? 'rgba(212,175,55,0.7)' : 'rgba(212,175,55,0.3)'}`,
            background: selfieDrag ? 'rgba(212,175,55,0.08)' : 'rgba(212,175,55,0.03)',
            minHeight: 140,
            padding: 16,
          }}
        >
          {selfiePreview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={selfiePreview}
              alt="Selfie"
              className="w-24 h-24 rounded-full object-cover mb-2"
            />
          ) : (
            <Upload size={22} color="rgba(212,175,55,0.45)" className="mb-2" />
          )}
          <p className="text-xs" style={{ color: '#888' }}>
            {uploading ? 'Enviando…' : 'Arraste e solte ou clique para enviar'}
          </p>
          <input
            ref={selfieRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void uploadSelfie(file)
            }}
          />
        </div>
        {form.selfie_url && (
          <button
            type="button"
            className="text-xs"
            style={{ color: '#888' }}
            onClick={async () => {
              set('selfie_url', null)
              setSelfiePreview(null)
              await supabase.from('lawyers').update({ selfie_url: null }).eq('id', me.id)
            }}
          >
            Remover selfie
          </button>
        )}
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
          PNG com fundo transparente, até 3 MB. Aparece nas petições geradas.
        </p>
        <div className="flex items-center gap-5">
          <div
            className="w-40 h-20 rounded-2xl flex items-center justify-center overflow-hidden flex-shrink-0"
            style={{ background: '#fff', border: '1px solid rgba(212,175,55,0.2)' }}
          >
            {assinaturaPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={assinaturaPreview}
                alt="Assinatura"
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            ) : (
              <PenTool size={28} color="#555" />
            )}
          </div>
          <div className="flex flex-col gap-2">
            <input
              ref={signRef}
              type="file"
              accept="image/png"
              onChange={uploadAssinatura}
              style={{ display: 'none' }}
            />
            <button
              type="button"
              onClick={() => signRef.current?.click()}
              disabled={uploading}
              className="btn-gold flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm"
            >
              {uploading ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Enviando...
                </>
              ) : (
                <>
                  <Upload size={15} /> Enviar Assinatura (PNG)
                </>
              )}
            </button>
            {form.signature_url && (
              <button
                type="button"
                onClick={removerAssinatura}
                disabled={uploading}
                className="block text-xs text-left"
                style={{ color: '#888' }}
              >
                Remover assinatura
              </button>
            )}
          </div>
        </div>
        {assinaturaMsg && (
          <p className="text-xs" style={{ color: isLight ? '#5E5E5E' : '#bbb' }}>
            {assinaturaMsg}
          </p>
        )}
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

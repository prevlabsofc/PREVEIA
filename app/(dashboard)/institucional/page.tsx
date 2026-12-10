'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { motion } from 'framer-motion'
import {
  Building2,
  Check,
  Copy,
  Crown,
  Link2,
  Loader2,
  Plus,
  Upload,
  Users,
} from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { mascaraCEP } from '@/lib/formatar-endereco'
import {
  buscarCnpjBrasilApi,
  cnpjSomenteDigitos,
  legacyToOfficeRole,
  mascaraCNPJ,
  type Office,
  type OfficeMemberRole,
} from '@/lib/escritorio'
import { UFS_BRASIL } from '@/lib/estados-brasil'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

type MemberRow = {
  lawyer_id: string
  role: OfficeMemberRole
  name: string
  email: string
  oab_number: string
  oab_uf: string
}

type FormState = {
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

const emptyForm: FormState = {
  nome: '',
  cnpj: '',
  oab_sociedade: '',
  logo_url: '',
  cep: '',
  logradouro: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  uf: 'SP',
  email_intimacao: '',
  email_comercial: '',
  telefone: '',
}

function officeToForm(o: Office): FormState {
  return {
    nome: o.nome || '',
    cnpj: o.cnpj ? mascaraCNPJ(o.cnpj) : '',
    oab_sociedade: o.oab_sociedade || '',
    logo_url: o.logo_url || '',
    cep: o.cep ? mascaraCEP(o.cep) : '',
    logradouro: o.logradouro || '',
    numero: o.numero || '',
    complemento: o.complemento || '',
    bairro: o.bairro || '',
    cidade: o.cidade || '',
    uf: (o.uf || 'SP').toUpperCase(),
    email_intimacao: o.email_intimacao || '',
    email_comercial: o.email_comercial || '',
    telefone: o.telefone || '',
  }
}

export default function InstitucionalPage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [isLight, setIsLight] = useState(false)
  const [isDono, setIsDono] = useState(false)
  const [officeId, setOfficeId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [mesmoEmail, setMesmoEmail] = useState(true)
  const [members, setMembers] = useState<MemberRow[]>([])
  const [cnpjBuscando, setCnpjBuscando] = useState(false)
  const [cnpjMsg, setCnpjMsg] = useState('')
  const [cepBuscando, setCepBuscando] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [inviteCode, setInviteCode] = useState('')
  const [generating, setGenerating] = useState(false)
  const [copied, setCopied] = useState(false)
  const [meId, setMeId] = useState<string | null>(null)
  const logoInputRef = useRef<HTMLInputElement>(null)
  const lastCnpjBuscado = useRef('')

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.classList.contains('light'))
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return
    setMeId(user.id)

    const { data: me } = await supabase.from('lawyers').select('*').eq('id', user.id).single()
    if (!me) {
      setLoading(false)
      return
    }

    let oid = me.office_id as string | null
    const role = legacyToOfficeRole(me.office_role)
    setIsDono(role === 'dono')

    // Legado: office_id = id do advogado (antes da tabela offices).
    // Também cria se office_id apontar para um id que não existe em offices.
    let precisaCriarOffice = !oid || oid === me.id
    if (oid && oid !== me.id) {
      const { data: officeExiste } = await supabase
        .from('offices')
        .select('id')
        .eq('id', oid)
        .maybeSingle()
      if (!officeExiste) precisaCriarOffice = true
    }

    if (precisaCriarOffice) {
      const { data: office, error } = await supabase
        .from('offices')
        .insert({
          nome: me.office_name || me.name || 'Escritório',
          logo_url: me.logo_url || null,
          email_intimacao: me.email || null,
          email_comercial: me.email || null,
          telefone: me.phone || me.whatsapp || null,
          cidade: me.cidade || me.city || null,
          uf: me.estado || me.oab_uf || null,
          owner_id: me.id,
        })
        .select('*')
        .single()
      if (!error && office) {
        oid = office.id
        await supabase.from('office_members').upsert(
          {
            office_id: office.id,
            lawyer_id: me.id,
            role: 'dono',
          },
          { onConflict: 'office_id,lawyer_id' },
        )
        await supabase
          .from('lawyers')
          .update({ office_id: office.id, office_role: 'owner' })
          .eq('id', me.id)
        setIsDono(true)
      }
    }

    if (!oid) {
      setLoading(false)
      return
    }

    setOfficeId(oid)

    const [{ data: office }, { data: memRows }] = await Promise.all([
      supabase.from('offices').select('*').eq('id', oid).maybeSingle(),
      supabase.from('office_members').select('office_id, lawyer_id, role').eq('office_id', oid),
    ])

    if (office) {
      const f = officeToForm(office as Office)
      setForm(f)
      setMesmoEmail(
        !f.email_comercial ||
          !f.email_intimacao ||
          f.email_comercial.trim().toLowerCase() === f.email_intimacao.trim().toLowerCase(),
      )
      const meuPapel = (memRows || []).find((m) => m.lawyer_id === user.id)
      if (meuPapel) setIsDono(meuPapel.role === 'dono')
    }

    const lawyerIds = (memRows || []).map((m) => m.lawyer_id)
    if (lawyerIds.length > 0) {
      const { data: lawyers } = await supabase
        .from('lawyers')
        .select('id, name, email, oab_number, oab_uf')
        .in('id', lawyerIds)
      const byId = new Map((lawyers || []).map((l) => [l.id, l]))
      setMembers(
        (memRows || []).map((m) => {
          const l = byId.get(m.lawyer_id)
          return {
            lawyer_id: m.lawyer_id,
            role: (m.role === 'dono' ? 'dono' : 'advogado') as OfficeMemberRole,
            name: l?.name || '—',
            email: l?.email || '',
            oab_number: l?.oab_number || '',
            oab_uf: l?.oab_uf || '',
          }
        }),
      )
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  function setField<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm((f) => {
      const next = { ...f, [k]: v }
      if (k === 'email_intimacao' && mesmoEmail) {
        next.email_comercial = String(v)
      }
      return next
    })
  }

  async function onCnpjChange(raw: string) {
    const masked = mascaraCNPJ(raw)
    setField('cnpj', masked)
    setCnpjMsg('')
    const digits = cnpjSomenteDigitos(masked)
    if (digits.length !== 14 || digits === lastCnpjBuscado.current) return
    lastCnpjBuscado.current = digits
    setCnpjBuscando(true)
    try {
      const data = await buscarCnpjBrasilApi(digits)
      if (!data) {
        setCnpjMsg('CNPJ não encontrado na BrasilAPI.')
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

  async function uploadLogo(file: File) {
    if (!officeId || !isDono || !meId) return
    if (!file.type.startsWith('image/')) {
      alert('Envie uma imagem (PNG, JPG, WebP…).')
      return
    }
    setUploading(true)
    const ext = file.name.split('.').pop() || 'png'
    const path = `${meId}/office-logo.${ext}`
    const { error } = await supabase.storage.from('logos').upload(path, file, { upsert: true })
    if (error) {
      setUploading(false)
      alert('Erro no upload: ' + error.message)
      return
    }
    const { data: pub } = supabase.storage.from('logos').getPublicUrl(path)
    const url = `${pub.publicUrl}?t=${Date.now()}`
    setField('logo_url', url)
    await supabase.from('offices').update({ logo_url: url }).eq('id', officeId)
    setUploading(false)
  }

  async function salvar() {
    if (!officeId || !isDono) return
    setSaving(true)
    const emailComercial = mesmoEmail ? form.email_intimacao : form.email_comercial
    const { error } = await supabase
      .from('offices')
      .update({
        nome: form.nome.trim(),
        cnpj: cnpjSomenteDigitos(form.cnpj) || null,
        oab_sociedade: form.oab_sociedade.trim() || null,
        logo_url: form.logo_url || null,
        cep: form.cep.replace(/\D/g, '') || null,
        logradouro: form.logradouro.trim() || null,
        numero: form.numero.trim() || null,
        complemento: form.complemento.trim() || null,
        bairro: form.bairro.trim() || null,
        cidade: form.cidade.trim() || null,
        uf: form.uf.trim().toUpperCase() || null,
        email_intimacao: form.email_intimacao.trim() || null,
        email_comercial: emailComercial.trim() || null,
        telefone: form.telefone.trim() || null,
      })
      .eq('id', officeId)

    // Espelha nome/logo no perfil do dono (compatibilidade com telas legadas)
    if (!error && meId) {
      await supabase
        .from('lawyers')
        .update({
          office_name: form.nome.trim() || null,
        })
        .eq('id', meId)
    }

    setSaving(false)
    if (error) {
      alert('Erro ao salvar: ' + error.message)
      return
    }
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  async function gerarConvite() {
    if (!officeId || !meId || !isDono) return
    setGenerating(true)
    const code = Math.random().toString(36).substring(2, 10).toUpperCase()
    const { error } = await supabase.from('office_invites').insert({
      office_id: officeId,
      code,
      created_by: meId,
    })
    if (!error) setInviteCode(code)
    else alert('Erro ao gerar convite: ' + error.message)
    setGenerating(false)
  }

  function copiarLink() {
    const link = `${window.location.origin}/registro?convite=${inviteCode}`
    void navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const title = isLight ? '#1E1E1E' : '#fff'
  const muted = isLight ? '#5E5E5E' : '#9ca3af'
  const inputCls =
    'w-full px-4 rounded-xl text-sm outline-none disabled:opacity-70'
  const inputStyle: CSSProperties = {
    height: 48,
    background: isLight ? '#F8F8F8' : 'rgba(255,255,255,0.04)',
    border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.08)',
    color: title,
  }
  const labelCls = 'block text-xs font-medium mb-1.5'
  const readOnly = !isDono

  if (loading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div
          className="w-8 h-8 rounded-full border-2 animate-spin"
          style={{ borderColor: '#D4AF37', borderTopColor: 'transparent' }}
        />
      </div>
    )
  }

  return (
    <div className="p-8 max-w-4xl mx-auto" style={{ background: isLight ? '#F8F8F8' : 'transparent' }}>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
        <h1 className="text-3xl font-black mb-1" style={{ color: title }}>
          Dados <span className="text-gradient-gold">Institucionais</span>
        </h1>
        <p style={{ color: muted }}>
          {isDono
            ? 'Gerencie o cadastro do escritório usado no cabeçalho das petições.'
            : 'Visualização do escritório (somente leitura — apenas o dono edita).'}
        </p>
      </motion.div>

      <GlassCard intensity={0.4} style={{ padding: 28 }} className="mb-6">
        <div className="flex items-center gap-2 mb-5">
          <Building2 size={18} color="#D4AF37" />
          <h2 className="font-bold" style={{ color: title }}>
            Escritório
          </h2>
        </div>

        <div className="space-y-4">
          <div>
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

          {/* Logo drag & drop */}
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
                if (file) void uploadLogo(file)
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
                style={{
                  background: '#fff',
                  border: '1px solid rgba(212,175,55,0.25)',
                }}
              >
                {form.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={form.logo_url}
                    alt="Logo do escritório"
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                ) : (
                  <Building2 size={28} color="#999" />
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
                        if (f) void uploadLogo(f)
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

          {/* Endereço */}
          <div className="grid md:grid-cols-3 gap-4">
            <div>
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

          <div>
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

          {isDono && (
            <button
              type="button"
              onClick={() => void salvar()}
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

      {/* Equipe */}
      <GlassCard intensity={0.3} style={{ padding: 28 }}>
        <div className="flex items-center gap-2 mb-5">
          <Users size={18} color="#D4AF37" />
          <h2 className="font-bold" style={{ color: title }}>
            Equipe ({members.length})
          </h2>
        </div>

        <div className="space-y-3 mb-6">
          {members.map((m) => (
            <div
              key={m.lawyer_id}
              className="flex items-center gap-3 p-4 rounded-2xl"
              style={{
                background: isLight ? '#FFFFFF' : 'rgba(255,255,255,0.02)',
                border: isLight ? '1px solid #EDEDED' : '1px solid rgba(255,255,255,0.05)',
              }}
            >
              <div
                className="w-11 h-11 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0"
                style={{
                  background: 'linear-gradient(135deg, #D4AF37, #B8941F)',
                  color: '#000',
                }}
              >
                {m.name
                  ?.split(' ')
                  .map((w) => w[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold truncate" style={{ color: title }}>
                    {m.name}
                  </span>
                  {m.role === 'dono' && <Crown size={13} color="#D4AF37" />}
                </div>
                <div className="text-xs truncate" style={{ color: muted }}>
                  {m.email}
                  {m.oab_number ? ` · OAB/${m.oab_uf} ${m.oab_number}` : ''}
                </div>
              </div>
              <span
                className="text-[10px] px-2.5 py-1 rounded-full font-bold flex-shrink-0"
                style={{
                  background:
                    m.role === 'dono' ? 'rgba(212,175,55,0.12)' : 'rgba(59,130,246,0.12)',
                  color: m.role === 'dono' ? '#D4AF37' : '#3B82F6',
                }}
              >
                {m.role === 'dono' ? 'Dono' : 'Advogado'}
              </span>
            </div>
          ))}
          {members.length === 0 && (
            <p className="text-sm text-center py-6" style={{ color: muted }}>
              Nenhum membro encontrado
            </p>
          )}
        </div>

        {isDono && (
          <div
            className="p-5 rounded-2xl"
            style={{
              background: 'rgba(212,175,55,0.06)',
              border: '1px solid rgba(212,175,55,0.2)',
            }}
          >
            <div className="flex items-center gap-2 mb-2">
              <Link2 size={16} color="#D4AF37" />
              <h3 className="font-bold text-sm" style={{ color: title }}>
                Convidar advogado
              </h3>
            </div>
            <p className="text-xs mb-4" style={{ color: muted }}>
              Gere um link de convite para adicionar advogados ao escritório.
            </p>
            {!inviteCode ? (
              <button
                type="button"
                onClick={() => void gerarConvite()}
                disabled={generating}
                className="btn-gold flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm"
              >
                <Plus size={16} />
                {generating ? 'Gerando...' : 'Convidar advogado'}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <div
                  className="flex-1 p-3 rounded-xl text-sm font-mono truncate"
                  style={{
                    background: 'rgba(0,0,0,0.35)',
                    border: '1px solid rgba(212,175,55,0.2)',
                    color: '#D4AF37',
                  }}
                >
                  {`${typeof window !== 'undefined' ? window.location.origin : ''}/registro?convite=${inviteCode}`}
                </div>
                <button
                  type="button"
                  onClick={copiarLink}
                  className="btn-gold flex items-center gap-2 px-4 py-3 rounded-xl text-sm"
                >
                  {copied ? (
                    <>
                      <Check size={16} /> Copiado!
                    </>
                  ) : (
                    <>
                      <Copy size={16} /> Copiar
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </GlassCard>
    </div>
  )
}

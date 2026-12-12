'use client'

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { LargeModal } from '@/components/ui/LargeModal'
import { CnpjPrimeiroSection } from '@/components/escritorio/CnpjPrimeiroSection'
import { cnpjSomenteDigitos, mascaraCNPJ, type Office } from '@/lib/escritorio'
import { mascaraCEP } from '@/lib/formatar-endereco'
import { buscarEnderecoViaCep } from '@/lib/viacep'
import { showToast } from '@/lib/ui/toast'
import {
  FORM_ERROR_BORDER,
  FORM_ERROR_MSG,
  useSubmitValidation,
} from '@/lib/ui/form-validation'

export type MembroOpcao = {
  lawyer_id: string
  name: string
  email?: string
}

type FormState = {
  nome: string
  cnpj: string
  oab_sociedade: string
  cep: string
  logradouro: string
  numero: string
  complemento: string
  bairro: string
  cidade: string
  uf: string
  telefone: string
  email_intimacao: string
  email_comercial: string
  team_name: string
  gestor_id: string
}

const empty = (): FormState => ({
  nome: '',
  cnpj: '',
  oab_sociedade: '',
  cep: '',
  logradouro: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  uf: '',
  telefone: '',
  email_intimacao: '',
  email_comercial: '',
  team_name: 'Equipe',
  gestor_id: '',
})

function fromOffice(o: Office, gestorId?: string | null): FormState {
  return {
    nome: o.nome || '',
    cnpj: o.cnpj ? mascaraCNPJ(o.cnpj) : '',
    oab_sociedade: o.oab_sociedade || '',
    cep: o.cep ? mascaraCEP(o.cep) : '',
    logradouro: o.logradouro || '',
    numero: o.numero || '',
    complemento: o.complemento || '',
    bairro: o.bairro || '',
    cidade: o.cidade || '',
    uf: o.uf || '',
    telefone: o.telefone || '',
    email_intimacao: o.email_intimacao || '',
    email_comercial: o.email_comercial || '',
    team_name: o.team_name || 'Equipe',
    gestor_id: gestorId || '',
  }
}

type Props = {
  open: boolean
  onClose: () => void
  isLight: boolean
  matriz: Office
  membros: MembroOpcao[]
  editing?: Office | null
  gestorIdInicial?: string | null
  onSaved: () => void
}

export function FilialModal({
  open,
  onClose,
  isLight,
  matriz,
  membros,
  editing,
  gestorIdInicial,
  onSaved,
}: Props) {
  const [form, setForm] = useState<FormState>(() => empty())
  const [saving, setSaving] = useState(false)
  const [cepLoading, setCepLoading] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [cnpjSubmitted, setCnpjSubmitted] = useState(false)
  const cnpjValidarRef = useRef<(() => boolean) | null>(null)
  const { setSubmitted, fieldRefs, trySubmit, hasError, asteriskColor } =
    useSubmitValidation()

  useEffect(() => {
    if (!open) return
    setDirty(false)
    setSubmitted(false)
    setCnpjSubmitted(false)
    if (editing) setForm(fromOffice(editing, gestorIdInicial))
    else setForm(empty())
  }, [open, editing, matriz, gestorIdInicial, setSubmitted])

  const title = editing ? 'Editar filial' : 'Nova filial'
  const muted = isLight ? '#6B7280' : '#999'
  const titleC = isLight ? '#1E1E1E' : '#fff'
  const inputBg = isLight ? '#FFFFFF' : 'rgba(255,255,255,0.04)'
  const inputBorder = isLight ? '1px solid #E8E8E8' : '1px solid rgba(255,255,255,0.1)'
  const inputCls = 'w-full rounded-xl px-3 py-2.5 text-sm outline-none'
  const inputStyle: CSSProperties = { background: inputBg, border: inputBorder, color: titleC }
  const labelCls = 'block text-xs font-medium'
  const initiallyExpanded = Boolean(
    editing ||
      form.nome.trim() ||
      cnpjSomenteDigitos(form.cnpj) ||
      form.cep ||
      form.telefone ||
      form.email_intimacao,
  )

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setDirty(true)
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function onCepBlur() {
    const digits = form.cep.replace(/\D/g, '')
    if (digits.length !== 8) return
    setCepLoading(true)
    try {
      const end = await buscarEnderecoViaCep(digits)
      if (!end) return
      setForm((f) => ({
        ...f,
        cep: end.cep,
        logradouro: end.logradouro || f.logradouro,
        bairro: end.bairro || f.bairro,
        cidade: end.cidade || f.cidade,
        uf: end.uf || f.uf,
        complemento: end.complemento || f.complemento,
      }))
    } finally {
      setCepLoading(false)
    }
  }

  async function salvar() {
    setCnpjSubmitted(true)
    if (cnpjValidarRef.current && !cnpjValidarRef.current()) return
    if (!trySubmit({ nome: form.nome })) return
    setSaving(true)
    try {
      const cnpjDigits = cnpjSomenteDigitos(form.cnpj)
      const payload = {
        nome: form.nome.trim(),
        cnpj: cnpjDigits || null,
        oab_sociedade: form.oab_sociedade || null,
        cep: form.cep || null,
        logradouro: form.logradouro || null,
        numero: form.numero || null,
        complemento: form.complemento || null,
        bairro: form.bairro || null,
        cidade: form.cidade || null,
        uf: form.uf || null,
        telefone: form.telefone || null,
        email_intimacao: form.email_intimacao || null,
        email_comercial: form.email_comercial || null,
        team_name: form.team_name || 'Equipe',
        gestor_id: form.gestor_id || null,
      }

      const res = editing
        ? await fetch(`/api/escritorio/filiais/${editing.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : await fetch('/api/escritorio/filiais', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, matriz_id: matriz.id }),
          })

      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        showToast(data.message || data.error || 'Falha ao salvar', 'erro')
        return
      }
      showToast(editing ? 'Filial atualizada' : 'Filial criada', 'ok')
      onSaved()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const field = (label: string, node: ReactNode) => (
    <label className="block space-y-1">
      <span className={labelCls} style={{ color: muted }}>
        {label}
      </span>
      {node}
    </label>
  )

  return (
    <LargeModal
      open={open}
      onClose={onClose}
      title={title}
      isLight={isLight}
      dirty={dirty}
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm"
            style={{ color: muted }}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void salvar()}
            disabled={saving}
            className="px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2"
            style={{ background: '#D4AF37', color: '#1A1508' }}
          >
            {saving && <Loader2 size={14} className="animate-spin" />}
            Salvar
          </button>
        </div>
      }
    >
      <CnpjPrimeiroSection
        cnpj={form.cnpj}
        onCnpjChange={(v) => set('cnpj', v)}
        onAplicarDados={(dados) => {
          setDirty(true)
          setForm((f) => ({
            ...f,
            nome: dados.nome || f.nome,
            telefone: dados.telefone || f.telefone,
            email_intimacao: dados.email || f.email_intimacao,
            email_comercial: f.email_comercial || dados.email || '',
            cep: dados.cep || f.cep,
            logradouro: dados.logradouro || f.logradouro,
            numero: dados.numero || f.numero,
            complemento: dados.complemento || f.complemento,
            bairro: dados.bairro || f.bairro,
            cidade: dados.cidade || f.cidade,
            uf: dados.uf || f.uf,
          }))
        }}
        initiallyExpanded={initiallyExpanded}
        submitted={cnpjSubmitted}
        isLight={isLight}
        inputCls={inputCls}
        inputStyle={inputStyle}
        labelCls={labelCls}
        validarRef={cnpjValidarRef}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1">
            <span className={labelCls} style={{ color: muted }}>
              Nome da filial{' '}
              <span style={{ color: asteriskColor(form.nome) }}>*</span>
            </span>
            <div ref={(el) => { fieldRefs.current.nome = el }}>
              <input
                className={inputCls}
                style={{
                  ...inputStyle,
                  border: hasError(form.nome) ? FORM_ERROR_BORDER : inputBorder,
                }}
                value={form.nome}
                onChange={(e) => set('nome', e.target.value)}
              />
            </div>
            {hasError(form.nome) && (
              <p className="text-[11px]" style={{ color: '#EF4444' }}>
                {FORM_ERROR_MSG}
              </p>
            )}
          </label>
          {field(
            'OAB da sociedade (opcional)',
            <input
              className={inputCls}
              style={inputStyle}
              value={form.oab_sociedade}
              onChange={(e) => set('oab_sociedade', e.target.value)}
            />,
          )}
          {field(
            'Nome da equipe',
            <input
              className={inputCls}
              style={inputStyle}
              value={form.team_name}
              onChange={(e) => set('team_name', e.target.value)}
            />,
          )}
          {field(
            `CEP ${cepLoading ? '…' : ''}`,
            <input
              className={inputCls}
              style={inputStyle}
              value={form.cep}
              onChange={(e) => set('cep', mascaraCEP(e.target.value))}
              onBlur={() => void onCepBlur()}
            />,
          )}
          {field(
            'Logradouro',
            <input
              className={inputCls}
              style={inputStyle}
              value={form.logradouro}
              onChange={(e) => set('logradouro', e.target.value)}
            />,
          )}
          {field(
            'Número',
            <input
              className={inputCls}
              style={inputStyle}
              value={form.numero}
              onChange={(e) => set('numero', e.target.value)}
            />,
          )}
          {field(
            'Complemento',
            <input
              className={inputCls}
              style={inputStyle}
              value={form.complemento}
              onChange={(e) => set('complemento', e.target.value)}
            />,
          )}
          {field(
            'Bairro',
            <input
              className={inputCls}
              style={inputStyle}
              value={form.bairro}
              onChange={(e) => set('bairro', e.target.value)}
            />,
          )}
          {field(
            'Cidade',
            <input
              className={inputCls}
              style={inputStyle}
              value={form.cidade}
              onChange={(e) => set('cidade', e.target.value)}
            />,
          )}
          {field(
            'UF',
            <input
              className={inputCls}
              style={inputStyle}
              value={form.uf}
              maxLength={2}
              onChange={(e) => set('uf', e.target.value.toUpperCase())}
            />,
          )}
          {field(
            'Telefone',
            <input
              className={inputCls}
              style={inputStyle}
              value={form.telefone}
              onChange={(e) => set('telefone', e.target.value)}
            />,
          )}
          {field(
            'E-mail intimação',
            <input
              className={inputCls}
              style={inputStyle}
              value={form.email_intimacao}
              onChange={(e) => set('email_intimacao', e.target.value)}
            />,
          )}
          {field(
            'E-mail comercial',
            <input
              className={inputCls}
              style={inputStyle}
              value={form.email_comercial}
              onChange={(e) => set('email_comercial', e.target.value)}
            />,
          )}
          {field(
            'Gestor da filial',
            <select
              className={inputCls}
              style={inputStyle}
              value={form.gestor_id}
              onChange={(e) => set('gestor_id', e.target.value)}
            >
              <option value="">Selecionar membro…</option>
              {membros.map((m) => (
                <option key={m.lawyer_id} value={m.lawyer_id}>
                  {m.name || m.email || m.lawyer_id}
                </option>
              ))}
            </select>,
          )}
        </div>
      </CnpjPrimeiroSection>
    </LargeModal>
  )
}

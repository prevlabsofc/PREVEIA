'use client'

import { useEffect, useMemo, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { ChevronDown, ChevronUp, Loader2 } from 'lucide-react'
import { LargeModal } from '@/components/ui/LargeModal'
import { SelfieField } from '@/components/selfie/SelfieField'
import { UFS_BRASIL } from '@/lib/estados-brasil'
import { mascaraCNPJ } from '@/lib/escritorio'
import { mascaraCPF, validarCpf } from '@/lib/validar-form-peticao'
import {
  FORM_ERROR_BORDER,
  FORM_ERROR_MSG,
  useSubmitValidation,
} from '@/lib/ui/form-validation'
import { textoFazParteDoEscritorio } from '@/lib/equipe'
import {
  avaliarCamposPeticao,
  prerequisitosCompletos,
  type CampoPeticaoId,
  type CampoPeticaoMeta,
  type PeticaoPrerequisitosForm,
} from '@/lib/peticao-prerequisitos'
import type { Database } from '@/lib/supabase/database.types'

type Props = {
  open: boolean
  initial: PeticaoPrerequisitosForm
  lawyerId?: string | null
  isLight?: boolean
  saving?: boolean
  error?: string | null
  /** Esconde “Atuo sem sociedade” e trava o nome do escritório. */
  fazParteDeEquipe?: boolean
  officeNomeEquipe?: string | null
  onClose: () => void
  onSalvar: (form: PeticaoPrerequisitosForm) => void | Promise<void>
}

const supabase = createBrowserClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)

function CardCampo({
  meta,
  isLight,
  children,
  destaque,
  hasError,
  asteriskColor,
}: {
  meta: CampoPeticaoMeta
  isLight: boolean
  children: React.ReactNode
  destaque: boolean
  hasError?: boolean
  asteriskColor?: string
}) {
  const borderColor = hasError
    ? '#EF4444'
    : destaque
      ? 'rgba(212,175,55,0.35)'
      : isLight
        ? '#E8E8E8'
        : 'rgba(255,255,255,0.08)'

  return (
    <div
      className="rounded-2xl p-3.5"
      style={{
        background: hasError
          ? isLight
            ? 'rgba(239,68,68,0.04)'
            : 'rgba(239,68,68,0.06)'
          : isLight
            ? destaque
              ? 'rgba(212,175,55,0.08)'
              : '#F8F8F8'
            : destaque
              ? 'rgba(212,175,55,0.08)'
              : 'rgba(255,255,255,0.03)',
        border: `1px solid ${borderColor}`,
      }}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <label
          className="text-sm font-semibold"
          style={{ color: isLight ? '#1E1E1E' : '#eee' }}
        >
          {meta.label}
          {meta.obrigatorio && !meta.dispensado ? (
            <span style={{ color: asteriskColor || (hasError ? '#EF4444' : '#9CA3AF') }}>
              {' '}
              *
            </span>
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
  lawyerId,
  isLight = false,
  saving = false,
  error = null,
  fazParteDeEquipe = false,
  officeNomeEquipe = null,
  onClose,
  onSalvar,
}: Props) {
  const [form, setForm] = useState<PeticaoPrerequisitosForm>(initial)
  const [opcionaisOpen, setOpcionaisOpen] = useState(false)
  const [cpfErro, setCpfErro] = useState<string | null>(null)
  const { submitted, setSubmitted, fieldRefs, trySubmit, hasError, asteriskColor, focusField } =
    useSubmitValidation()
  // Regra 3: campos a mostrar calculados UMA VEZ ao abrir, a partir do estado inicial
  const [visibleCampos, setVisibleCampos] = useState<Set<CampoPeticaoId>>(new Set())

  useEffect(() => {
    if (!open) return
    const base = { ...initial, endereco: { ...initial.endereco } }
    if (fazParteDeEquipe) {
      base.atuo_sem_sociedade = false
      const nome = (officeNomeEquipe || base.nome_escritorio || '').trim()
      if (nome) base.nome_escritorio = nome
    }
    setForm(base)
    setOpcionaisOpen(false)
    setCpfErro(null)
    setSubmitted(false)

    // Regra 3: calcular campos faltantes a partir do estado inicial (apenas uma vez ao abrir)
    const camposIniciais = avaliarCamposPeticao(base)
    setVisibleCampos(
      new Set(
        camposIniciais
          .filter((c) => c.obrigatorio && !c.dispensado && !c.preenchido)
          .map((c) => c.id),
      ),
    )
  }, [open, initial, fazParteDeEquipe, officeNomeEquipe, setSubmitted])

  const dirty = useMemo(() => {
    if (!open) return false
    return JSON.stringify(form) !== JSON.stringify({ ...initial, endereco: { ...initial.endereco } })
  }, [open, form, initial])

  if (!open) return null

  // Se não há campos faltando, o modal não deveria ter aberto — mas por segurança retornamos null
  if (visibleCampos.size === 0 && !saving) return null

  const campos = avaliarCamposPeticao(form)
  const porId = Object.fromEntries(campos.map((c) => [c.id, c])) as Record<
    string,
    CampoPeticaoMeta
  >

  function set<K extends keyof PeticaoPrerequisitosForm>(k: K, v: PeticaoPrerequisitosForm[K]) {
    setForm((f) => ({ ...f, [k]: v }))
  }

  // Erros individuais de campo (só visíveis após submit)
  const nomeErro = visibleCampos.has('nome_advogado') && hasError(form.nome_advogado)
  const cpfEmptyErro = visibleCampos.has('cpf') && hasError(form.cpf)
  const oabErro = visibleCampos.has('oab') && hasError(form.oab_numero)
  const escritorioErro =
    visibleCampos.has('nome_escritorio') &&
    !form.atuo_sem_sociedade &&
    hasError(form.nome_escritorio)
  const cpfFormatErro = submitted && !!cpfErro

  function handleSalvar() {
    const required: Record<string, string> = {}
    if (visibleCampos.has('nome_advogado')) required.nome_advogado = form.nome_advogado
    if (visibleCampos.has('cpf')) required.cpf = form.cpf
    if (visibleCampos.has('oab')) required.oab_numero = form.oab_numero
    if (visibleCampos.has('nome_escritorio') && !form.atuo_sem_sociedade) {
      required.nome_escritorio = form.nome_escritorio
    }
    if (!trySubmit(required)) return

    // CPF inválido (formato) após preenchido
    if (visibleCampos.has('cpf')) {
      const err = validarCpf(form.cpf, { obrigatorio: true })
      if (err) {
        setCpfErro(err)
        focusField('cpf')
        return
      }
    }

    const atual = avaliarCamposPeticao(form)
    if (!prerequisitosCompletos(atual)) return
    void onSalvar(form)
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
    <LargeModal
      open={open}
      onClose={onClose}
      title="Antes da sua primeira petição"
      isLight={isLight}
      dirty={dirty}
      footer={(requestClose) => (
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={requestClose}
            className="h-11 flex-1 rounded-xl px-5 text-sm font-medium sm:flex-initial"
            style={{
              border: isLight ? '1px solid #E0E0E0' : '1px solid rgba(255,255,255,0.12)',
              color: muted,
              background: 'transparent',
            }}
            disabled={saving}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSalvar}
            className="btn-gold flex h-11 flex-[1.4] items-center justify-center gap-2 rounded-xl px-5 text-sm sm:flex-initial"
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
      )}
    >
        <p className="text-xs mb-2" style={{ color: muted }}>
          Preencha os dados essenciais para gerar petições, contratos e procurações.
        </p>
        <p className="text-xs mb-4" style={{ color: muted }}>
          CPF e OAB são obrigatórios para gerar documentos. Use &quot;Salvar e continuar&quot; ou
          &quot;Cancelar&quot; para voltar — o sistema pedirá esses dados novamente ao tentar gerar sem
          preenchê-los.
        </p>

        <div className="space-y-3">
          {/* Regra 3: só exibe campo se estava vazio ao abrir o modal */}
          {visibleCampos.has('nome_advogado') && (
            <CardCampo
              meta={porId.nome_advogado}
              isLight={isLight}
              destaque={!porId.nome_advogado.preenchido}
              hasError={nomeErro}
              asteriskColor={asteriskColor(form.nome_advogado)}
            >
              <div ref={(el) => { fieldRefs.current.nome_advogado = el }}>
                <input
                  className={inputCls}
                  style={{
                    ...inputStyle,
                    border: nomeErro ? FORM_ERROR_BORDER : inputStyle.border,
                  }}
                  value={form.nome_advogado}
                  onChange={(e) => set('nome_advogado', e.target.value)}
                  placeholder="Nome completo"
                  autoComplete="name"
                />
              </div>
              {nomeErro && (
                <p className="text-[11px] mt-1.5" style={{ color: '#EF4444' }}>
                  {FORM_ERROR_MSG}
                </p>
              )}
            </CardCampo>
          )}

          {visibleCampos.has('cpf') && (
            <CardCampo
              meta={porId.cpf}
              isLight={isLight}
              destaque={!porId.cpf.preenchido}
              hasError={cpfEmptyErro || cpfFormatErro}
              asteriskColor={asteriskColor(form.cpf)}
            >
              <div ref={(el) => { fieldRefs.current.cpf = el }}>
                <input
                  className={inputCls}
                  style={{
                    ...inputStyle,
                    border:
                      cpfEmptyErro || cpfFormatErro
                        ? FORM_ERROR_BORDER
                        : inputStyle.border,
                  }}
                  value={form.cpf}
                  onChange={(e) => {
                    const v = mascaraCPF(e.target.value)
                    set('cpf', v)
                    // Só limpa / recalcula formato após tentativa de submit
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
                />
              </div>
              {cpfEmptyErro && !cpfErro ? (
                <p className="text-[11px] mt-1.5" style={{ color: '#EF4444' }}>
                  {FORM_ERROR_MSG}
                </p>
              ) : cpfFormatErro ? (
                <p className="text-[11px] mt-1.5" style={{ color: '#EF4444' }}>
                  {cpfErro}
                </p>
              ) : null}
            </CardCampo>
          )}

          {visibleCampos.has('oab') && (
            <CardCampo
              meta={porId.oab}
              isLight={isLight}
              destaque={!porId.oab.preenchido}
              hasError={oabErro}
              asteriskColor={asteriskColor(form.oab_numero)}
            >
              <div
                ref={(el) => { fieldRefs.current.oab_numero = el }}
                className="grid grid-cols-[1fr_88px] gap-2"
              >
                <input
                  className={inputCls}
                  style={{
                    ...inputStyle,
                    border: oabErro ? FORM_ERROR_BORDER : inputStyle.border,
                  }}
                  value={form.oab_numero}
                  onChange={(e) => set('oab_numero', e.target.value.replace(/\D/g, '').slice(0, 12))}
                  placeholder="Número"
                  inputMode="numeric"
                />
                <select
                  className={inputCls}
                  style={inputStyle}
                  value={form.oab_uf || ''}
                  onChange={(e) => set('oab_uf', e.target.value)}
                >
                  <option value="">Selecione</option>
                  {UFS_BRASIL.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </select>
              </div>
              {oabErro && (
                <p className="text-[11px] mt-1.5" style={{ color: '#EF4444' }}>
                  {FORM_ERROR_MSG}
                </p>
              )}
            </CardCampo>
          )}

          {(visibleCampos.has('nome_escritorio') ||
            (fazParteDeEquipe && Boolean(form.nome_escritorio))) && (
            <CardCampo
              meta={porId.nome_escritorio}
              isLight={isLight}
              destaque={
                !fazParteDeEquipe &&
                !porId.nome_escritorio.preenchido &&
                !form.atuo_sem_sociedade
              }
              hasError={!fazParteDeEquipe && escritorioErro}
              asteriskColor={
                fazParteDeEquipe || form.atuo_sem_sociedade
                  ? '#9CA3AF'
                  : asteriskColor(form.nome_escritorio)
              }
            >
              {!fazParteDeEquipe ? (
                <label className={`${checkCls} mb-2.5`} style={{ color: muted }}>
                  <input
                    type="checkbox"
                    checked={form.atuo_sem_sociedade}
                    onChange={(e) => set('atuo_sem_sociedade', e.target.checked)}
                  />
                  Escritório autônomo (sem equipe)
                </label>
              ) : (
                <p className="text-[11px] mb-2.5" style={{ color: muted }}>
                  {textoFazParteDoEscritorio(officeNomeEquipe || form.nome_escritorio)}
                </p>
              )}
              {fazParteDeEquipe ? (
                <div ref={(el) => { fieldRefs.current.nome_escritorio = el }}>
                  <input
                    className={inputCls}
                    style={inputStyle}
                    value={form.nome_escritorio}
                    readOnly
                    disabled
                    placeholder="Nome do escritório ou sociedade"
                  />
                </div>
              ) : !form.atuo_sem_sociedade ? (
                <>
                  <div ref={(el) => { fieldRefs.current.nome_escritorio = el }}>
                    <input
                      className={inputCls}
                      style={{
                        ...inputStyle,
                        border: escritorioErro ? FORM_ERROR_BORDER : inputStyle.border,
                      }}
                      value={form.nome_escritorio}
                      onChange={(e) => set('nome_escritorio', e.target.value)}
                      placeholder="Nome do escritório ou sociedade"
                    />
                  </div>
                  {escritorioErro && (
                    <p className="text-[11px] mt-1.5" style={{ color: '#EF4444' }}>
                      {FORM_ERROR_MSG}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-[11px]" style={{ color: muted }}>
                  Campo dispensado — o cabeçalho usará seu nome.
                </p>
              )}
            </CardCampo>
          )}
        </div>

        {(!porId.selfie?.preenchido ||
          !porId.telefone?.preenchido ||
          !porId.cnpj_oab_sociedade?.preenchido) && (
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
        )}

        {opcionaisOpen ? (
          <div className="space-y-3 mt-3">
            {/* Regra 3: opcionais também só se ainda vazios */}
            {porId.selfie && lawyerId && !porId.selfie.preenchido ? (
              <CardCampo meta={porId.selfie} isLight={isLight} destaque={false}>
                <SelfieField
                  lawyerId={lawyerId}
                  supabase={supabase}
                  value={form.selfie_url || null}
                  isLight={isLight}
                  compact
                  onChange={(url) => set('selfie_url', url || '')}
                />
              </CardCampo>
            ) : null}
            {porId.telefone && !porId.telefone.preenchido ? (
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
            ) : null}
            {porId.cnpj_oab_sociedade && !porId.cnpj_oab_sociedade.preenchido ? (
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
            ) : null}
          </div>
        ) : null}

        {error ? (
          <p className="text-xs mt-3" style={{ color: '#EF4444' }}>
            {error}
          </p>
        ) : null}

    </LargeModal>
  )
}

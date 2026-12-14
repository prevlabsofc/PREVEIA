'use client'

/**
 * Aba Editar da tela de resultado Seguro-Defeso.
 * Sub-abas: Editar documento (TipTap) | Dados (formulário).
 */

import {
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import dynamic from 'next/dynamic'
import { FormularioSeguroDefeso } from '@/components/agentes/FormularioSeguroDefeso'
import {
  StatusAnimado,
  ETAPAS_GERAR_PETICAO,
} from '@/components/ui/StatusAnimado'
import type { DadosAdvogadoPeticao, EstiloPeticao } from '@/lib/peticao-export'
import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'
import {
  dadosSeguroDefesoDoForm,
  montarConteudoSeguroDefeso,
  serializarConteudoSeguroDefeso,
  validarFormularioSeguroDefeso,
} from '@/lib/seguro-defeso'
import {
  chaveEditorSd,
  documentoEditadoManualmente,
  formSemChavesEditorSd,
  gravarHtmlEditorNoForm,
  htmlEditadoDoForm,
  htmlOriginalDoForm,
  restaurarHtmlGeradoNoForm,
} from '@/lib/seguro-defeso/edicao-manual'
import { montarHtmlPeticao } from '@/lib/montar-html-peticao'
import { showToast } from '@/lib/ui/toast'

const SdDocumentoRichEditor = dynamic(
  () =>
    import('@/components/agentes/SdDocumentoRichEditor').then((m) => ({
      default: m.SdDocumentoRichEditor,
    })),
  {
    ssr: false,
    loading: () => (
      <p className="p-4 text-sm text-black/50">Carregando editor…</p>
    ),
  },
)

type SubAba = 'documento' | 'dados'

type Props = {
  formData: Record<string, string>
  text: string
  onAplicar: (payload: {
    formData: Record<string, string>
    content: string
  }) => Promise<void>
  onFormPatch: (form: Record<string, string>) => Promise<void>
  estilo: EstiloPeticao
  adv: DadosAdvogadoPeticao | null
  isLight?: boolean
  clientId?: string | null
  officeId?: string | null
}

function cloneForm(data: Record<string, string>): Record<string, string> {
  return { ...data }
}

function formsIguais(a: Record<string, string>, b: Record<string, string>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const k of keys) {
    if (String(a[k] ?? '') !== String(b[k] ?? '')) return false
  }
  return true
}

function regenerarTextoSd(
  form: Record<string, string>,
  adv: DadosAdvogadoPeticao | null,
): string {
  const oabNum = String(adv?.oab_number || adv?.oab_sociedade || '').trim()
  const oabUf = String(adv?.oab_uf || '').trim()
  const oab =
    oabNum || oabUf
      ? `OAB${oabUf ? `/${oabUf}` : ''}${oabNum ? ` nº ${oabNum}` : ''}`.trim()
      : ''
  const dados = dadosSeguroDefesoDoForm(form, {
    nomeEscritorio:
      String(adv?.office_name || adv?.name || '').trim() ||
      '[PENDENTE: escritório]',
    localEscritorio: [adv?.cidade, adv?.estado].filter(Boolean).join('/'),
    advogadosAssinatura: adv?.name
      ? [{ nome: String(adv.name), oab }]
      : [],
    percentualHonorarios: null,
  })
  return serializarConteudoSeguroDefeso(montarConteudoSeguroDefeso(dados))
}

function SimNaoSwitch({
  checked,
  onChange,
  label,
  isLight,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  isLight: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="relative inline-flex h-7 w-12 flex-shrink-0 items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37]"
      style={{
        background: checked
          ? '#D4AF37'
          : isLight
            ? '#E5E7EB'
            : 'rgba(255,255,255,0.12)',
      }}
    >
      <span
        className="inline-block h-5 w-5 rounded-full bg-white shadow transition-transform"
        style={{
          transform: checked ? 'translateX(22px)' : 'translateX(4px)',
        }}
      />
    </button>
  )
}

export function SeguroDefesoAbaEditar({
  formData,
  text,
  onAplicar,
  onFormPatch,
  estilo,
  adv,
  isLight = false,
  clientId = null,
  officeId = null,
}: Props) {
  const [subAba, setSubAba] = useState<SubAba>('documento')
  const [draft, setDraft] = useState(() => cloneForm(formData))
  const [baseline, setBaseline] = useState(() => cloneForm(formData))
  const [formErrors, setFormErrors] = useState<Record<string, string | undefined>>(
    {},
  )
  const [aplicando, setAplicando] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [mostrarEstrutura, setMostrarEstrutura] = useState(false)

  useEffect(() => {
    const next = cloneForm(formData)
    setDraft(next)
    setBaseline(next)
    setFormErrors({})
    setStatusMsg(null)
  }, [formData])

  const dirty = !formsIguais(draft, baseline)
  const editadoManual = documentoEditadoManualmente(draft)

  const htmlPeticao = useMemo(() => {
    const editado = htmlEditadoDoForm(draft, 'peticao')
    if (editado) return editado
    return montarHtmlPeticao({
      text,
      adv: adv || {},
      estilo,
      agentType: AGENT_SEGURO_DEFESO,
      comMargens: false,
    })
  }, [draft, text, adv, estilo])

  const border = isLight ? '#E5E7EB' : 'rgba(255,255,255,0.1)'
  const ink = isLight ? '#111827' : '#F5F5F5'
  const muted = isLight ? '#6B7280' : '#9CA3AF'
  const cardBg = isLight ? '#FFFFFF' : '#14120E'

  const setFormData: Dispatch<SetStateAction<Record<string, string>>> = (
    updater,
  ) => {
    setDraft((prev) =>
      typeof updater === 'function' ? updater(prev) : updater,
    )
    setStatusMsg(null)
  }

  function descartar() {
    setDraft(cloneForm(baseline))
    setFormErrors({})
    setStatusMsg(null)
  }

  async function salvarHtmlPeticao(html: string) {
    const next = gravarHtmlEditorNoForm(draft, 'peticao', html)
    setDraft(next)
    setBaseline(cloneForm(next))
    await onFormPatch(next)
  }

  async function restaurarGerada() {
    if (
      !window.confirm(
        'Restaurar a versão gerada original? As edições manuais da petição serão descartadas.',
      )
    ) {
      return
    }
    const next = restaurarHtmlGeradoNoForm(draft, 'peticao')
    setDraft(next)
    setBaseline(cloneForm(next))
    await onFormPatch(next)
    showToast('Versão gerada restaurada.', 'ok')
  }

  async function aplicar() {
    if (editadoManual) {
      const ok = window.confirm(
        'Há edições manuais no documento. Aplicar alterações e regenerar vai sobrescrever essas edições. Continuar?',
      )
      if (!ok) return
    }
    const erros = validarFormularioSeguroDefeso(draft)
    if (Object.keys(erros).length > 0) {
      setFormErrors(erros)
      showToast('Corrija os campos destacados antes de aplicar.', 'erro')
      setSubAba('dados')
      return
    }
    setAplicando(true)
    setStatusMsg(null)
    try {
      const content = regenerarTextoSd(draft, adv)
      const limpo = formSemChavesEditorSd(draft)
      const htmlNovo = montarHtmlPeticao({
        text: content,
        adv: adv || {},
        estilo,
        agentType: AGENT_SEGURO_DEFESO,
        comMargens: false,
      })
      const comOriginal = gravarHtmlEditorNoForm(limpo, 'peticao', htmlNovo, {
        comoOriginal: true,
      })
      delete comOriginal[chaveEditorSd('editado_manualmente')]

      await onAplicar({ formData: comOriginal, content })
      setDraft(comOriginal)
      setBaseline(cloneForm(comOriginal))
      setFormErrors({})
      setStatusMsg('Petição regenerada e salva.')
      setSubAba('documento')
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Falha ao aplicar alterações',
        'erro',
      )
      setStatusMsg('Erro ao regenerar. Tente de novo.')
    } finally {
      setAplicando(false)
    }
  }

  const opcoesToggle: Array<{ key: string; label: string }> = [
    { key: 'houve_recurso', label: 'Houve recurso' },
    { key: 'tem_notificacao_orcamentaria', label: 'Tem notificação orçamentária' },
    { key: 'perfil_compreensao', label: 'Perfil de compreensão' },
  ]

  const tabBtn = (id: SubAba, label: string) => {
    const active = subAba === id
    return (
      <button
        type="button"
        key={id}
        onClick={() => setSubAba(id)}
        className="px-3 py-1.5 rounded-lg text-xs font-semibold"
        style={{
          background: active ? 'rgba(212,175,55,0.2)' : 'transparent',
          color: active ? '#D4AF37' : muted,
          border: active ? '1px solid rgba(212,175,55,0.45)' : '1px solid transparent',
        }}
      >
        {label}
      </button>
    )
  }

  return (
    <div className="flex flex-col h-full min-h-0" data-testid="sd-aba-editar">
      <div
        className="flex-shrink-0 flex flex-wrap items-center gap-2 px-3 pt-2 sm:px-4"
        role="tablist"
        aria-label="Modo de edição"
      >
        {tabBtn('documento', 'Editar documento')}
        {tabBtn('dados', 'Dados')}
        {editadoManual ? (
          <span
            className="ml-auto text-[10px] font-semibold uppercase tracking-wide rounded px-2 py-0.5"
            style={{
              background: 'rgba(212,175,55,0.15)',
              color: '#D4AF37',
            }}
          >
            Editado manualmente
          </span>
        ) : null}
      </div>

      <div className="flex-1 min-h-0 overflow-hidden">
        {subAba === 'documento' ? (
          <SdDocumentoRichEditor
            htmlInicial={htmlPeticao}
            onSave={salvarHtmlPeticao}
            mostrarEstrutura={mostrarEstrutura}
            onMostrarEstruturaChange={setMostrarEstrutura}
            isLight={isLight}
            label="Petição"
            className="h-full"
          />
        ) : (
          <div className="h-full flex flex-col min-h-0">
            <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-3 pb-28">
              {dirty ? (
                <p
                  className="text-xs rounded-lg px-3 py-2"
                  style={{
                    background: 'rgba(212,175,55,0.12)',
                    border: '1px solid rgba(212,175,55,0.35)',
                    color: '#D4AF37',
                  }}
                  role="status"
                >
                  Alterações não salvas — use Aplicar ou Descartar.
                </p>
              ) : null}

              {editadoManual ? (
                <p
                  className="text-xs rounded-lg px-3 py-2"
                  style={{
                    background: 'rgba(185,28,28,0.1)',
                    border: '1px solid rgba(185,28,28,0.35)',
                    color: isLight ? '#991B1B' : '#FCA5A5',
                  }}
                >
                  Regenerar a partir dos dados sobrescreve as edições manuais do
                  documento.
                </p>
              ) : null}

              <div
                className="rounded-2xl p-4"
                style={{ background: cardBg, border: `1px solid ${border}` }}
              >
                <h3
                  className="text-sm font-bold mb-1"
                  style={{ color: '#D4AF37' }}
                >
                  Opções
                </h3>
                <div className="space-y-3">
                  {opcoesToggle.map(({ key, label }) => {
                    const on = String(draft[key] || '').toLowerCase() === 'sim'
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-3"
                      >
                        <span className="text-sm" style={{ color: ink }}>
                          {label}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px]" style={{ color: muted }}>
                            {on ? 'Sim' : 'Não'}
                          </span>
                          <SimNaoSwitch
                            label={label}
                            checked={on}
                            isLight={isLight}
                            onChange={(next) => {
                              setFormData((prev) => ({
                                ...prev,
                                [key]: next ? 'sim' : 'nao',
                              }))
                            }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div
                className="rounded-2xl p-3 sm:p-4 sd-editar-form"
                style={{ background: cardBg, border: `1px solid ${border}` }}
              >
                <FormularioSeguroDefeso
                  isLight={isLight}
                  formData={draft}
                  setFormData={setFormData}
                  formErrors={formErrors}
                  setFormErrors={setFormErrors}
                  selectedClientId={clientId || ''}
                  clientes={[]}
                  onSelecionarCliente={() => {}}
                  showFooter={false}
                  desabilitarRascunho
                  ocultarSecaoCliente
                  officeId={officeId}
                  clientIdParaAnexo={clientId}
                />
              </div>
            </div>

            <footer
              className="flex-shrink-0 flex flex-wrap items-center gap-2 px-4 py-3 border-t"
              style={{
                background: isLight ? '#FFFFFF' : '#111111',
                borderColor: border,
              }}
            >
              {aplicando ? (
                <div className="w-full mb-1">
                  <StatusAnimado
                    ativo
                    etapas={ETAPAS_GERAR_PETICAO}
                    variante="inline"
                  />
                </div>
              ) : null}
              {statusMsg ? (
                <p
                  className="w-full text-xs mb-1"
                  style={{ color: muted }}
                  role="status"
                >
                  {statusMsg}
                </p>
              ) : null}
              <button
                type="button"
                onClick={() => void aplicar()}
                disabled={aplicando || !dirty}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold disabled:opacity-50"
                style={{ background: '#D4AF37', color: '#18213A' }}
              >
                {aplicando ? 'Regenerando…' : 'Aplicar alterações e regenerar'}
              </button>
              <button
                type="button"
                onClick={descartar}
                disabled={aplicando || !dirty}
                className="inline-flex items-center px-4 py-2.5 rounded-xl text-sm font-medium disabled:opacity-50"
                style={{ border: `1px solid ${border}`, color: ink }}
              >
                Descartar
              </button>
              {htmlOriginalDoForm(draft, 'peticao') ? (
                <button
                  type="button"
                  onClick={() => void restaurarGerada()}
                  className="inline-flex items-center px-3 py-2.5 rounded-xl text-xs font-medium"
                  style={{ border: `1px solid ${border}`, color: muted }}
                >
                  Restaurar versão gerada
                </button>
              ) : null}
            </footer>
          </div>
        )}
      </div>
    </div>
  )
}

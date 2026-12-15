'use client'

/**
 * Formulário SM rural — layout pixel-perfect das imagens (tema claro/escuro).
 * Lógica de payload, ViaCEP, subseção, provas, modelos e geração preservada.
 */

import {
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react'
import { FileText } from 'lucide-react'
import {
  StatusAnimado,
  ETAPAS_GERAR_PETICAO,
} from '@/components/ui/StatusAnimado'
import { ESTADOS_BRASIL } from '@/lib/estados-brasil'
import {
  buscarSubsecao,
  formatarSubsecaoUf,
  listarSubsecoesUf,
} from '@/lib/jurisdicao/subsecoes'
import { CamposJurisdicaoOab } from '@/components/peticao/CamposJurisdicaoOab'
import { CampoPosicaoFolhaRosto } from '@/components/peticao/CampoPosicaoFolhaRosto'
import { CHAVE_FORM_POSICAO_FOLHA } from '@/lib/folha-rosto/posicao'
import type { LawyerOab } from '@/lib/lawyer-oabs'
import { formatarEnderecoAutorPeticao, mascaraCEP } from '@/lib/formatar-endereco'
import { flexionarAtividadeTimeline } from '@/lib/peticao-sm-rural'
import { avisoNomeSexoIncompativel } from '@/lib/aviso-nome-sexo'
import {
  avisoPrescricaoQuinquenal,
  validarFormularioSm,
  validarNb,
  validarNomeCrianca,
  validarPeriodoSegurado,
  mascaraCPF,
  LABELS_ESTADO_CIVIL,
  ESTADOS_CIVIS_SM,
  type ErrosFormSm,
} from '@/lib/validar-form-peticao'
import type { EstiloPeticao } from '@/lib/peticao-export'
import { toDateInputValue } from '@/lib/to-date-input'
import { getModelosByAgente } from '@/lib/modelos-peticao'
import {
  FormSection,
  FormField,
  ProvasChecklist,
  EstiloFormatacao,
  CampoTextoLongo,
} from '@/components/ia/peticao/form'
import {
  ClienteCombobox,
  type ClienteComboboxHandle,
} from '@/components/clientes/ClienteCombobox'
import { CampoSexoParteAutoraSm } from '@/components/agentes/CampoSexoParteAutoraSm'
import {
  CAMPO_AFASTAMENTO_GESTACAO,
  CAMPO_DATA_RECURSO,
  CAMPO_FORMA_TRABALHO,
  CAMPO_HISTORICO_FATOS,
  CAMPO_HOUVE_RECURSO,
  CAMPO_INSTRUCOES_PETICAO,
  CAMPO_MOTIVO_INDEFERIMENTO,
  CAMPO_OBSERVACOES_CLIENTE,
  CAMPO_PERIODO_ATIVIDADE_RURAL,
  CAMPO_PROTOCOLO_RECURSO,
  CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL,
  LABEL_AFASTAMENTO_GESTACAO,
  LABEL_DATA_RECURSO,
  LABEL_FORMA_TRABALHO,
  LABEL_HISTORICO_FATOS,
  LABEL_INSTRUCOES_PETICAO,
  LABEL_MOTIVO_INDEFERIMENTO,
  LABEL_OBSERVACOES_CLIENTE,
  LABEL_PERIODO_ATIVIDADE_RURAL,
  LABEL_PROTOCOLO_RECURSO,
  LABEL_TRABALHO_FORA_ATIVIDADE_RURAL,
  TITULO_SECAO_ATIVIDADE_RURAL,
  TITULO_SECAO_COMPLEMENTOS,
  TITULO_SECAO_CRIANCA,
  TITULO_SECAO_PROCESSO_ADMIN,
  chaveEstadoSugestao,
  lerAfastamentoGestacao,
  lerEstadoSugestao,
  lerPeriodoAtividadeRural,
  lerTrabalhoForaAtividadeRural,
  sugestaoCampoSm,
  validarAfastamentoGestacao,
  validarTrabalhoForaAtividadeRural,
  type EstadoSugestaoCampo,
} from '@/lib/agentes/sm-rural-campos'
import {
  chaveModeloTextoCampo,
  sugestaoEfetivaCampo,
  patchRestaurarSugestao,
} from '@/lib/modelos-preenchimento/sugestao-campo'
import { aplicarCorrecaoEmForm } from '@/lib/agentes/auto-corrigir-campo'
import { BarraPendenciasSm } from '@/components/agentes/BarraPendenciasSm'
import {
  SecaoAnexarExtras,
  useSecaoAnexar,
} from '@/components/agentes/SecaoAnexarClip'

function chaveProfissao(v: string): string {
  const s = v.toLowerCase()
  if (/pescador/.test(s)) return 'pescador'
  if (/extrativista/.test(s)) return 'extrativista'
  if (/agricultor/.test(s)) return 'agricultor'
  return ''
}

function labelProfissao(chave: string, sexo: string): string {
  const fem = sexo === 'feminino'
  if (chave === 'pescador') return fem ? 'Pescadora artesanal' : 'Pescador artesanal'
  if (chave === 'extrativista') return 'Extrativista'
  if (chave === 'agricultor') return fem ? 'Agricultora' : 'Agricultor'
  return ''
}

export type FormularioSmRuralProps = {
  isLight: boolean
  formData: Record<string, string>
  setFormData: Dispatch<SetStateAction<Record<string, string>>>
  formErrors: ErrosFormSm
  setFormErrors: Dispatch<SetStateAction<ErrosFormSm>>
  provas: string[]
  setProvas: Dispatch<SetStateAction<string[]>>
  provasOpcoes: string[]
  contexto: string
  setContexto: Dispatch<SetStateAction<string>>
  observacoesCliente: string
  setObservacoesCliente: Dispatch<SetStateAction<string>>
  imagensPreview: string[]
  handleImagemUpload: (e: React.ChangeEvent<HTMLInputElement>) => void
  removerImagem: (i: number) => void
  estiloPeticao: EstiloPeticao
  setEstiloPeticao: Dispatch<SetStateAction<EstiloPeticao>>
  corPeticao: string
  setCorPeticao: Dispatch<SetStateAction<string>>
  cepLoading: boolean
  cepErro?: string | null
  atualizarEnderecoAutor: (patch: Record<string, string>) => void
  subsecaoManual: boolean
  setSubsecaoManual: Dispatch<SetStateAction<boolean>>
  selectedClientId: string
  clientes: { id: string; name: string; cpf?: string | null }[]
  onSelecionarCliente: (clienteId: string) => void
  optionStyle?: CSSProperties
  abaixoCliente?: ReactNode
  /** OABs do advogado para seleção na petição. */
  oabs?: LawyerOab[]
  /** Tipo do agente para carregar modelos (default SM rural). */
  agentType?: string
  onSalvarRascunho?: () => void
  onGerar?: () => void
  gerando?: boolean
  progressoLabel?: string
  showFooter?: boolean
  geracaoBloqueada?: boolean
  clienteSexoCadastro?: string | null
  /** Anexos por seção (opcional). */
  documentId?: string | null
  officeId?: string | null
  /** Correções aplicadas (para Desfazer na geração). */
  onRegistrarCorrecao?: (c: { campo: string; antes: string; depois: string }) => void
}

export function FormularioSmRural({
  isLight,
  formData,
  setFormData,
  formErrors,
  setFormErrors,
  provas,
  setProvas,
  provasOpcoes,
  contexto,
  setContexto,
  observacoesCliente,
  setObservacoesCliente,
  imagensPreview,
  handleImagemUpload,
  removerImagem,
  estiloPeticao,
  setEstiloPeticao,
  corPeticao,
  setCorPeticao,
  cepLoading,
  cepErro = null,
  atualizarEnderecoAutor,
  subsecaoManual,
  setSubsecaoManual,
  selectedClientId,
  clientes: _clientes,
  onSelecionarCliente,
  optionStyle,
  abaixoCliente,
  oabs = [],
  agentType = 'salario-maternidade-rural',
  onSalvarRascunho,
  onGerar,
  gerando = false,
  progressoLabel: _progressoLabel,
  showFooter = true,
  geracaoBloqueada = false,
  clienteSexoCadastro,
  documentId = null,
  officeId = null,
  onRegistrarCorrecao,
}: FormularioSmRuralProps) {
  void _clientes
  const avisoSexo = avisoNomeSexoIncompativel(
    formData.nome || '',
    formData.sexo_parte_autora || '',
  )
  const profKey = chaveProfissao(
    formData.profession || formData.profissao || formData.atividade || '',
  )
  const clienteSelectRef = useRef<ClienteComboboxHandle>(null)
  const modelos = getModelosByAgente(agentType)
  const [modeloId, setModeloIdState] = useState(formData._modelo_id || '')
  const [avisoCorrecao, setAvisoCorrecao] = useState<{
    campo: string
    antes: string
    depois: string
  } | null>(null)
  const avisoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  function setModeloId(id: string) {
    setModeloIdState(id)
    const m = modelos.find(x => x.id === id)
    setFormData(p => ({ ...p, _modelo_id: id }))
    if (m) setContexto(m.descricao)
    else if (!id) setContexto('')
  }

  const limparOutrasProvas = useCallback(() => {
    setFormData(p =>
      (p.outras_provas || '').trim() ? { ...p, outras_provas: '' } : p,
    )
  }, [setFormData])

  function setCampo(patch: Record<string, string>) {
    setFormData(p => ({ ...p, ...patch }))
  }

  function setEstadoSugestao(campo: string, estado: EstadoSugestaoCampo) {
    setFormData(p => ({ ...p, [chaveEstadoSugestao(campo)]: estado }))
  }

  function sugestaoUi(campo: string): string {
    return sugestaoEfetivaCampo(formData, campo, sugestaoCampoSm(campo))
  }

  function restaurarSugestao(campo: string) {
    const s = sugestaoUi(campo)
    if (!s && !formData[chaveModeloTextoCampo(campo)]) return
    if (campo === CAMPO_HISTORICO_FATOS) {
      setContexto(s)
      setCampo(patchRestaurarSugestao(formData, 'contexto', s))
    } else if (campo === CAMPO_OBSERVACOES_CLIENTE) {
      setObservacoesCliente(s)
      setCampo(patchRestaurarSugestao(formData, 'observacoes_cliente', s))
    } else {
      setCampo(patchRestaurarSugestao(formData, campo, s))
    }
    setEstadoSugestao(campo, 'intacta')
  }

  function blurComAutoCorrecao(
    campo: string,
    valor: string,
    depois?: (v: string) => void,
  ) {
    const corr = aplicarCorrecaoEmForm(formData, campo, valor)
    if (corr) {
      setCampo({ [campo]: corr.depois })
      onRegistrarCorrecao?.(corr)
      if (avisoTimerRef.current) clearTimeout(avisoTimerRef.current)
      setAvisoCorrecao(corr)
      avisoTimerRef.current = setTimeout(() => setAvisoCorrecao(null), 4000)
      depois?.(corr.depois)
    } else {
      depois?.(valor)
    }
  }

  const patchForm = useCallback(
    (patch: Record<string, string>) => {
      setFormData(p => ({ ...p, ...patch }))
    },
    [setFormData],
  )

  const anexMae = useSecaoAnexar({
    secao: 'mae',
    formData,
    onFormDataChange: patchForm,
    documentId,
    clientId: selectedClientId || null,
    officeId,
  })
  const anexEnd = useSecaoAnexar({
    secao: 'endereco',
    formData,
    onFormDataChange: patchForm,
    documentId,
    clientId: selectedClientId || null,
    officeId,
  })
  const anexAtiv = useSecaoAnexar({
    secao: 'atividade_rural',
    formData,
    onFormDataChange: patchForm,
    documentId,
    clientId: selectedClientId || null,
    officeId,
  })
  const anexCrianca = useSecaoAnexar({
    secao: 'crianca',
    formData,
    onFormDataChange: patchForm,
    documentId,
    clientId: selectedClientId || null,
    officeId,
  })
  const anexProc = useSecaoAnexar({
    secao: 'processo',
    formData,
    onFormDataChange: patchForm,
    documentId,
    clientId: selectedClientId || null,
    officeId,
  })
  const anexComp = useSecaoAnexar({
    secao: 'complementos',
    formData,
    onFormDataChange: (patch) => {
      if (patch.contexto != null) setContexto(patch.contexto)
      if (patch.observacoes_cliente != null) {
        setObservacoesCliente(patch.observacoes_cliente)
      }
      const rest = { ...patch }
      delete rest.contexto
      delete rest.observacoes_cliente
      if (Object.keys(rest).length) patchForm(rest)
    },
    documentId,
    clientId: selectedClientId || null,
    officeId,
  })

  function focarCampoLocal(campo: string) {
    const el = document.querySelector(`[data-field="${campo}"]`)
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      const focusable = el.matches('input, textarea, select')
        ? el
        : el.querySelector('input, textarea, select')
      if (focusable instanceof HTMLElement) focusable.focus()
    }
  }

  const optStyle: CSSProperties = optionStyle ?? (isLight
    ? { background: '#FFFFFF', color: '#18213A' }
    : { background: '#121212', color: '#FFFFFF' })

  const errBorder = (has?: string): CSSProperties | undefined =>
    has ? { borderColor: '#ef4444', borderWidth: 1 } : undefined

  void abaixoCliente

  return (
    <div className="peticao-form form-sm-rural">
      {/* MODELO DA PETIÇÃO */}
      <FormSection title="Modelo da petição">
        <FormField label="Modelo de petição — opcional">
          <select
            className="input-glass w-full"
            value={modeloId}
            onChange={e => setModeloId(e.target.value)}
          >
            <option value="" style={optStyle}>
              Selecionar modelo
            </option>
            {modelos.map(m => (
              <option key={m.id} value={m.id} style={optStyle}>
                {m.label.replace(/^[^\wÀ-ú]+/, '').trim() || m.label}
              </option>
            ))}
          </select>
        </FormField>
      </FormSection>

      {/* INFORMAÇÕES DA MÃE */}
      <FormSection title="Informações da mãe" onAnexar={anexMae.abrirPicker}>
        <SecaoAnexarExtras
          uploading={anexMae.uploading}
          progresso={anexMae.progresso}
          inputEl={anexMae.inputEl}
          uiConflito={anexMae.uiConflito}
        />
        <div className="peticao-form-grid-cliente">
          <FormField label="Cliente" required>
            <ClienteCombobox
              ref={clienteSelectRef}
              value={selectedClientId}
              onChange={(id) => onSelecionarCliente(id)}
              className="input-glass w-full"
              isLight={isLight}
              allowNone
              noneLabel="Sem cliente cadastrado — usar nome manual"
              allowCreate
            />
          </FormField>
          <button
            type="button"
            className="peticao-btn-outline-gold"
            onClick={() => {
              clienteSelectRef.current?.open()
            }}
          >
            Selecionar cliente cadastrado
          </button>
        </div>

        {selectedClientId ? (
          <p className="peticao-form-help" style={{ color: '#22C55E', marginTop: -6 }}>
            Cliente vinculado — dados preenchidos automaticamente
          </p>
        ) : null}

        <div className="peticao-form-grid-3">
          <FormField label="Nome completo" required error={formErrors.nome}>
            <input
              type="text"
              placeholder="Maria da Silva"
              className="input-glass w-full"
              value={formData.nome || ''}
              onChange={e => {
                setCampo({ nome: e.target.value })
                setFormErrors(p => ({
                  ...p,
                  nome: e.target.value.trim() ? undefined : 'Informe o nome completo',
                }))
              }}
              style={errBorder(formErrors.nome)}
              spellCheck={true}
            />
          </FormField>
          <FormField label="CPF" required error={formErrors.cpf}>
            <input
              type="text"
              placeholder="000.000.000-00"
              className="input-glass w-full"
              value={formData.cpf || ''}
              onChange={e => setCampo({ cpf: mascaraCPF(e.target.value) })}
              onBlur={e => {
                const erros = validarFormularioSm(
                  { ...formData, cpf: e.target.value },
                  { rural: true, agentType },
                )
                setFormErrors(p => ({ ...p, cpf: erros.cpf }))
              }}
              style={errBorder(formErrors.cpf)}
              inputMode="numeric"
              spellCheck={false}
            />
          </FormField>
          <FormField label="Data de nascimento" required error={formErrors.data_nascimento}>
            <input
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              className="input-glass w-full"
              value={toDateInputValue(formData.data_nascimento)}
              onChange={e => setCampo({ data_nascimento: e.target.value })}
              onBlur={e => {
                const erros = validarFormularioSm(
                  { ...formData, data_nascimento: e.target.value },
                  { rural: true, agentType },
                )
                setFormErrors(p => ({ ...p, data_nascimento: erros.data_nascimento }))
              }}
              style={errBorder(formErrors.data_nascimento)}
            />
          </FormField>
        </div>

        <div className="peticao-form-grid-3">
          <FormField label="RG (opcional)">
            <input
              type="text"
              placeholder="Opcional — omitido da peça se vazio"
              className="input-glass w-full"
              value={formData.rg || ''}
              onChange={e => setCampo({ rg: e.target.value })}
              spellCheck={false}
            />
          </FormField>
          <FormField label="Estado civil" required error={formErrors.estado_civil}>
            <select
              className="input-glass w-full"
              value={formData.estado_civil || ''}
              onChange={e => {
                const v = e.target.value
                setCampo({ estado_civil: v })
                setFormErrors(p => ({
                  ...p,
                  estado_civil: v ? undefined : 'Informe o estado civil',
                }))
              }}
              style={errBorder(formErrors.estado_civil)}
            >
              <option value="" style={optStyle}>Selecione</option>
              {ESTADOS_CIVIS_SM.map(k => (
                <option key={k} value={k} style={optStyle}>{LABELS_ESTADO_CIVIL[k]}</option>
              ))}
            </select>
          </FormField>
          <CampoSexoParteAutoraSm
            formData={formData}
            setFormData={setFormData}
            formErrors={formErrors}
            setFormErrors={setFormErrors}
            optStyle={optStyle}
            selectedClientId={selectedClientId}
            clienteSexoCadastro={clienteSexoCadastro}
            selectStyle={errBorder(formErrors.sexo_parte_autora)}
            onFlexionarProfissao={v => {
              const chave = chaveProfissao(
                formData.profession || formData.profissao || formData.atividade || '',
              )
              const label = chave ? labelProfissao(chave, v) : ''
              if (label) {
                return {
                  atividade: label,
                  profession: label,
                  profissao: label,
                }
              }
              return {
                atividade: flexionarAtividadeTimeline(
                  formData.atividade || formData.profession || formData.ocupacao || '',
                  v,
                ),
                profession: flexionarAtividadeTimeline(
                  formData.profession || formData.atividade || '',
                  v,
                ),
                profissao: flexionarAtividadeTimeline(
                  formData.profissao || formData.profession || formData.atividade || '',
                  v,
                ),
              }
            }}
          />
          {avisoSexo ? (
            <p className="peticao-form-help" style={{ color: '#D9A21B' }}>{avisoSexo}</p>
          ) : null}
        </div>

        <FormField label="Profissão / tipo de atividade" required error={formErrors.profissao}>
          <select
            className="input-glass w-full"
            value={profKey}
            onChange={e => {
              const chave = e.target.value
              const label = labelProfissao(chave, formData.sexo_parte_autora || 'feminino')
              setCampo({
                profession: label,
                profissao: label,
                atividade: label,
              })
              setFormErrors(p => ({
                ...p,
                profissao: label ? undefined : 'Informe a profissão / tipo de atividade',
              }))
            }}
            style={errBorder(formErrors.profissao)}
          >
            <option value="" style={optStyle}>Selecione</option>
            <option value="agricultor" style={optStyle}>
              {formData.sexo_parte_autora === 'masculino' ? 'Agricultor' : 'Agricultora'}
            </option>
            <option value="pescador" style={optStyle}>
              {formData.sexo_parte_autora === 'masculino'
                ? 'Pescador artesanal'
                : 'Pescadora artesanal'}
            </option>
            <option value="extrativista" style={optStyle}>Extrativista</option>
          </select>
        </FormField>
      </FormSection>

      {/* ENDEREÇO */}
      <FormSection title="Endereço" onAnexar={anexEnd.abrirPicker}>
        <SecaoAnexarExtras
          uploading={anexEnd.uploading}
          progresso={anexEnd.progresso}
          inputEl={anexEnd.inputEl}
          uiConflito={anexEnd.uiConflito}
        />
        <p className="peticao-form-help" style={{ marginTop: -8 }}>
          Competência territorial do JEF pelo domicílio da autora — não use a cidade do escritório.
        </p>
        <div className="peticao-form-grid-2">
          <FormField
            label="CEP"
            help={cepLoading ? 'Buscando CEP…' : cepErro || undefined}
          >
            <input
              type="text"
              placeholder="00000-000"
              className="input-glass w-full"
              value={formData.autor_cep || ''}
              onChange={e => {
                const v = mascaraCEP(e.target.value)
                setCampo({ autor_cep: v })
              }}
              aria-busy={cepLoading}
            />
          </FormField>
          <FormField label="Número">
            <input
              type="text"
              placeholder="123 ou s/n"
              className="input-glass w-full"
              value={formData.autor_numero || ''}
              onChange={e => atualizarEnderecoAutor({ autor_numero: e.target.value })}
              spellCheck={true}
            />
          </FormField>
        </div>

        <FormField label="Logradouro" required error={formErrors.autor_logradouro}>
          <input
            type="text"
            placeholder="Rua, estrada, povoado…"
            className="input-glass w-full"
            value={formData.autor_logradouro || ''}
            onChange={e => {
              atualizarEnderecoAutor({ autor_logradouro: e.target.value })
              setFormErrors(p => ({
                ...p,
                autor_logradouro: e.target.value.trim()
                  ? undefined
                  : 'Informe o logradouro / endereço',
              }))
            }}
            style={errBorder(formErrors.autor_logradouro)}
            spellCheck={true}
          />
        </FormField>

        <div className="peticao-form-grid-2">
          <FormField label="Bairro / comunidade / povoado">
            <input
              type="text"
              placeholder="Comunidade, povoado ou bairro"
              className="input-glass w-full"
              value={formData.autor_bairro || ''}
              onChange={e => atualizarEnderecoAutor({ autor_bairro: e.target.value })}
              spellCheck={true}
            />
          </FormField>
          <FormField label="Zona">
            <select
              className="input-glass w-full"
              value={formData.autor_zona || 'rural'}
              onChange={e => atualizarEnderecoAutor({ autor_zona: e.target.value })}
            >
              <option value="rural" style={optStyle}>Rural</option>
              <option value="urbana" style={optStyle}>Urbana</option>
            </select>
          </FormField>
        </div>

        <div className="peticao-form-grid-2">
          <FormField label="Município" required error={formErrors.autor_municipio}>
            <input
              type="text"
              placeholder="Lago da Pedra"
              className="input-glass w-full"
              value={formData.autor_municipio || ''}
              onChange={e => {
                atualizarEnderecoAutor({ autor_municipio: e.target.value })
                setFormErrors(p => ({
                  ...p,
                  autor_municipio: e.target.value.trim()
                    ? undefined
                    : 'Informe o município',
                }))
              }}
              style={errBorder(formErrors.autor_municipio)}
              spellCheck={true}
            />
          </FormField>
          <FormField label="UF" required error={formErrors.autor_uf}>
            <select
              className="input-glass w-full"
              value={formData.autor_uf || ''}
              onChange={e => {
                atualizarEnderecoAutor({ autor_uf: e.target.value })
                setFormErrors(p => ({
                  ...p,
                  autor_uf: e.target.value ? undefined : 'Informe a UF',
                }))
              }}
              style={errBorder(formErrors.autor_uf)}
            >
              <option value="" style={optStyle}>Selecione</option>
              {ESTADOS_BRASIL.map(e => (
                <option key={e.sigla} value={e.sigla} style={optStyle}>
                  {e.sigla} — {e.nome}
                </option>
              ))}
            </select>
          </FormField>
        </div>

        <CamposJurisdicaoOab
          form={formData}
          onChange={(patch) => setCampo(patch)}
          oabs={oabs}
          ufCliente={formData.autor_uf}
          subsecaoSemMapeamento={
            Boolean(formData.autor_municipio && formData.autor_uf) &&
            !buscarSubsecao(formData.autor_municipio || '', formData.autor_uf || '')
          }
          optionStyle={optStyle}
          className="mb-3 space-y-3"
        />

        <FormField
          label="Subseção judiciária competente"
          required
          error={formErrors.subsecao_judiciaria}
          help={
            formErrors.subsecao_judiciaria
              ? undefined
              : 'Definida pelo domicílio da parte autora. Confira antes de gerar.'
          }
        >
          <select
            className="input-glass w-full"
            value={
              subsecaoManual
                ? '__manual__'
                : formData.subsecao_judiciaria &&
                    listarSubsecoesUf(formData.autor_uf || '').includes(
                      formatarSubsecaoUf(
                        formData.subsecao_judiciaria,
                        formData.autor_uf || '',
                      ),
                    )
                  ? formatarSubsecaoUf(
                      formData.subsecao_judiciaria,
                      formData.autor_uf || '',
                    )
                  : formData.subsecao_judiciaria
                    ? '__manual__'
                    : ''
            }
            onChange={e => {
              const v = e.target.value
              if (v === '__manual__') {
                setSubsecaoManual(true)
                return
              }
              setSubsecaoManual(false)
              setFormData(p => {
                const next: Record<string, string> = {
                  ...p,
                  subsecao_judiciaria: v,
                }
                next.endereco = formatarEnderecoAutorPeticao(next)
                return next
              })
              setFormErrors(p => ({
                ...p,
                subsecao_judiciaria: v
                  ? undefined
                  : 'Informe a subseção judiciária competente para este município.',
              }))
            }}
            style={errBorder(formErrors.subsecao_judiciaria)}
          >
            <option value="" style={optStyle}>Selecione</option>
            {listarSubsecoesUf(formData.autor_uf || '').map(s => (
              <option key={s} value={s} style={optStyle}>{s}</option>
            ))}
            <option value="__manual__" style={optStyle}>Outra (digitar)</option>
          </select>
          {(subsecaoManual ||
            !buscarSubsecao(
              formData.autor_municipio || '',
              formData.autor_uf || '',
            )) && (
            <input
              type="text"
              placeholder="Ex.: Bacabal/MA"
              className="input-glass w-full"
              style={{ marginTop: 8 }}
              value={formData.subsecao_judiciaria || ''}
              onChange={e => {
                const v = e.target.value
                setSubsecaoManual(true)
                setCampo({ subsecao_judiciaria: v })
                setFormErrors(p => ({
                  ...p,
                  subsecao_judiciaria: v.trim()
                    ? undefined
                    : 'Informe a subseção judiciária competente para este município.',
                }))
              }}
              spellCheck={true}
            />
          )}
        </FormField>
      </FormSection>

      {/* ATIVIDADE RURAL — coluna única, gap 16px; sem periodo_segurado_especial */}
      <FormSection
        title={TITULO_SECAO_ATIVIDADE_RURAL}
        onAnexar={anexAtiv.abrirPicker}
        className="secao-atividade-rural-coluna"
      >
        <SecaoAnexarExtras
          uploading={anexAtiv.uploading}
          progresso={anexAtiv.progresso}
          inputEl={anexAtiv.inputEl}
          uiConflito={anexAtiv.uiConflito}
        />
        <p className="peticao-form-help" style={{ marginTop: -8 }}>
          Descreva o exercício rural da segurada especial no período de carência.
        </p>
        <div className="secao-atividade-rural-stack">
          <FormField
            label={LABEL_PERIODO_ATIVIDADE_RURAL}
            required
            error={formErrors.periodo_segurado}
            fieldKey={CAMPO_PERIODO_ATIVIDADE_RURAL}
          >
            <CampoTextoLongo
              value={lerPeriodoAtividadeRural(formData)}
              sugestao={sugestaoUi(CAMPO_PERIODO_ATIVIDADE_RURAL)}
              estadoSugestao={lerEstadoSugestao(formData, CAMPO_PERIODO_ATIVIDADE_RURAL)}
              onSugestaoEstadoChange={est =>
                setEstadoSugestao(CAMPO_PERIODO_ATIVIDADE_RURAL, est)
              }
              onRestaurarSugestao={() =>
                restaurarSugestao(CAMPO_PERIODO_ATIVIDADE_RURAL)
              }
              onChange={e =>
                setCampo({ [CAMPO_PERIODO_ATIVIDADE_RURAL]: e.target.value })
              }
              onBlur={e => {
                blurComAutoCorrecao(CAMPO_PERIODO_ATIVIDADE_RURAL, e.target.value, v => {
                  const msg = validarPeriodoSegurado(v)
                  setFormErrors(p => ({
                    ...p,
                    periodo_segurado: msg || undefined,
                  }))
                })
              }}
              style={errBorder(formErrors.periodo_segurado)}
              spellCheck={true}
              aria-label={LABEL_PERIODO_ATIVIDADE_RURAL}
            />
          </FormField>
          <FormField
            label={LABEL_AFASTAMENTO_GESTACAO}
            required
            error={formErrors.afastamento_gestacao}
            fieldKey={CAMPO_AFASTAMENTO_GESTACAO}
          >
            <CampoTextoLongo
              value={lerAfastamentoGestacao(formData)}
              sugestao={sugestaoUi(CAMPO_AFASTAMENTO_GESTACAO)}
              estadoSugestao={lerEstadoSugestao(formData, CAMPO_AFASTAMENTO_GESTACAO)}
              onSugestaoEstadoChange={est =>
                setEstadoSugestao(CAMPO_AFASTAMENTO_GESTACAO, est)
              }
              onRestaurarSugestao={() =>
                restaurarSugestao(CAMPO_AFASTAMENTO_GESTACAO)
              }
              onChange={e =>
                setCampo({ [CAMPO_AFASTAMENTO_GESTACAO]: e.target.value })
              }
              onBlur={e => {
                blurComAutoCorrecao(CAMPO_AFASTAMENTO_GESTACAO, e.target.value, v => {
                  const msg = validarAfastamentoGestacao(v)
                  setFormErrors(p => ({
                    ...p,
                    afastamento_gestacao: msg || undefined,
                  }))
                })
              }}
              style={errBorder(formErrors.afastamento_gestacao)}
              spellCheck={true}
              aria-label={LABEL_AFASTAMENTO_GESTACAO}
            />
          </FormField>
          <FormField
            label={LABEL_FORMA_TRABALHO}
            fieldKey={CAMPO_FORMA_TRABALHO}
          >
            <CampoTextoLongo
              value={formData[CAMPO_FORMA_TRABALHO] || ''}
              sugestao={sugestaoUi(CAMPO_FORMA_TRABALHO)}
              estadoSugestao={lerEstadoSugestao(formData, CAMPO_FORMA_TRABALHO)}
              onSugestaoEstadoChange={est =>
                setEstadoSugestao(CAMPO_FORMA_TRABALHO, est)
              }
              onRestaurarSugestao={() => restaurarSugestao(CAMPO_FORMA_TRABALHO)}
              onChange={e => setCampo({ [CAMPO_FORMA_TRABALHO]: e.target.value })}
              onBlur={e =>
                blurComAutoCorrecao(CAMPO_FORMA_TRABALHO, e.target.value)
              }
              spellCheck={true}
              aria-label={LABEL_FORMA_TRABALHO}
            />
          </FormField>
          <FormField
            label={LABEL_TRABALHO_FORA_ATIVIDADE_RURAL}
            required
            error={formErrors.trabalho_fora_atividade_rural}
            fieldKey={CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL}
          >
            <CampoTextoLongo
              value={lerTrabalhoForaAtividadeRural(formData)}
              sugestao={sugestaoUi(CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL)}
              estadoSugestao={lerEstadoSugestao(
                formData,
                CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL,
              )}
              onSugestaoEstadoChange={est =>
                setEstadoSugestao(CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL, est)
              }
              onRestaurarSugestao={() =>
                restaurarSugestao(CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL)
              }
              onChange={e =>
                setCampo({
                  [CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL]: e.target.value,
                })
              }
              onBlur={e => {
                blurComAutoCorrecao(
                  CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL,
                  e.target.value,
                  v => {
                    const msg = validarTrabalhoForaAtividadeRural(v)
                    setFormErrors(p => ({
                      ...p,
                      trabalho_fora_atividade_rural: msg || undefined,
                    }))
                  },
                )
              }}
              style={errBorder(formErrors.trabalho_fora_atividade_rural)}
              spellCheck={true}
              aria-label={LABEL_TRABALHO_FORA_ATIVIDADE_RURAL}
            />
          </FormField>
        </div>
      </FormSection>

      {/* INFORMAÇÕES DA CRIANÇA */}
      <FormSection title={TITULO_SECAO_CRIANCA} onAnexar={anexCrianca.abrirPicker}>
        <SecaoAnexarExtras
          uploading={anexCrianca.uploading}
          progresso={anexCrianca.progresso}
          inputEl={anexCrianca.inputEl}
          uiConflito={anexCrianca.uiConflito}
        />
        <div className="peticao-form-grid-2">
          <FormField label="Nome completo" required error={formErrors.nome_crianca}>
            <input
              type="text"
              placeholder="João da Silva"
              className="input-glass w-full"
              value={formData.nome_crianca || ''}
              onChange={e => setCampo({ nome_crianca: e.target.value })}
              onBlur={e => {
                const msg = validarNomeCrianca(e.target.value)
                setFormErrors(p => ({ ...p, nome_crianca: msg || undefined }))
              }}
              style={errBorder(formErrors.nome_crianca)}
              spellCheck={true}
            />
          </FormField>
          <FormField
            label="Data de nascimento"
            required
            error={formErrors.data_nascimento_crianca}
            fieldKey="data_nascimento_crianca"
          >
            <input
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              className="input-glass w-full"
              value={toDateInputValue(formData.data_nascimento_crianca)}
              onChange={e => setCampo({ data_nascimento_crianca: e.target.value })}
              onBlur={e => {
                const erros = validarFormularioSm(
                  { ...formData, data_nascimento_crianca: e.target.value },
                  { rural: true, agentType },
                )
                setFormErrors(p => ({
                  ...p,
                  data_nascimento_crianca: erros.data_nascimento_crianca,
                  data_requerimento: erros.data_requerimento,
                  sexo_parte_autora: erros.sexo_parte_autora,
                }))
              }}
              style={errBorder(formErrors.data_nascimento_crianca)}
            />
          </FormField>
        </div>
        <div className="peticao-form-grid-2">
          <FormField label="CPF da criança (opcional)" error={formErrors.cpf_crianca}>
            <input
              type="text"
              placeholder="000.000.000-00"
              className="input-glass w-full"
              value={formData.cpf_crianca || ''}
              onChange={e => setCampo({ cpf_crianca: mascaraCPF(e.target.value) })}
              onBlur={e => {
                blurComAutoCorrecao('cpf_crianca', e.target.value, v => {
                  const erros = validarFormularioSm(
                    { ...formData, cpf_crianca: v },
                    { rural: true, agentType },
                  )
                  setFormErrors(p => ({ ...p, cpf_crianca: erros.cpf_crianca }))
                })
              }}
              style={errBorder(formErrors.cpf_crianca)}
              inputMode="numeric"
              spellCheck={false}
            />
          </FormField>
          <FormField label="Sexo da criança">
            <select
              className="input-glass w-full"
              value={formData.sexo_crianca || ''}
              onChange={e => setCampo({ sexo_crianca: e.target.value })}
            >
              <option value="" style={optStyle}>Não informado</option>
              <option value="masculino" style={optStyle}>Masculino</option>
              <option value="feminino" style={optStyle}>Feminino</option>
            </select>
          </FormField>
        </div>
      </FormSection>

      {/* INFORMAÇÕES DO PROCESSO ADMINISTRATIVO */}
      <FormSection
        title={TITULO_SECAO_PROCESSO_ADMIN}
        onAnexar={anexProc.abrirPicker}
      >
        <SecaoAnexarExtras
          uploading={anexProc.uploading}
          progresso={anexProc.progresso}
          inputEl={anexProc.inputEl}
          uiConflito={anexProc.uiConflito}
        />
        <div className="peticao-form-grid-2">
          <FormField label="NB (número do benefício)" error={formErrors.nb} fieldKey="nb">
            <input
              type="text"
              placeholder="232.919.244-9"
              className="input-glass w-full"
              value={formData.nb || ''}
              onChange={e => {
                const v = e.target.value.replace(/[^\d.\-]/g, '')
                setCampo({ nb: v })
              }}
              onBlur={e => {
                const msg = validarNb(e.target.value)
                setFormErrors(p => ({ ...p, nb: msg || undefined }))
              }}
              style={errBorder(formErrors.nb)}
              inputMode="numeric"
              spellCheck={false}
            />
          </FormField>
          <FormField
            label={LABEL_MOTIVO_INDEFERIMENTO}
            required
            fieldKey={CAMPO_MOTIVO_INDEFERIMENTO}
          >
            <CampoTextoLongo
              value={formData[CAMPO_MOTIVO_INDEFERIMENTO] || ''}
              sugestao={sugestaoUi(CAMPO_MOTIVO_INDEFERIMENTO)}
              estadoSugestao={lerEstadoSugestao(
                formData,
                CAMPO_MOTIVO_INDEFERIMENTO,
              )}
              onSugestaoEstadoChange={est =>
                setEstadoSugestao(CAMPO_MOTIVO_INDEFERIMENTO, est)
              }
              onRestaurarSugestao={() =>
                restaurarSugestao(CAMPO_MOTIVO_INDEFERIMENTO)
              }
              onChange={e =>
                setCampo({ [CAMPO_MOTIVO_INDEFERIMENTO]: e.target.value })
              }
              onBlur={e =>
                blurComAutoCorrecao(CAMPO_MOTIVO_INDEFERIMENTO, e.target.value)
              }
              spellCheck={true}
              aria-label={LABEL_MOTIVO_INDEFERIMENTO}
            />
          </FormField>
        </div>
        <div className="peticao-form-grid-2">
          <FormField
            label="Data do requerimento"
            required
            error={formErrors.data_requerimento}
            fieldKey="data_requerimento"
          >
            <input
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              className="input-glass w-full"
              value={toDateInputValue(formData.data_requerimento)}
              onChange={e => setCampo({ data_requerimento: e.target.value })}
              onBlur={e => {
                const erros = validarFormularioSm(
                  { ...formData, data_requerimento: e.target.value },
                  { rural: true, agentType },
                )
                setFormErrors(p => ({
                  ...p,
                  data_requerimento: erros.data_requerimento,
                  data_indeferimento: erros.data_indeferimento,
                }))
              }}
              style={errBorder(formErrors.data_requerimento)}
            />
          </FormField>
          <FormField
            label="Data do indeferimento"
            required
            error={formErrors.data_indeferimento}
            fieldKey="data_indeferimento"
          >
            <input
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              className="input-glass w-full"
              value={toDateInputValue(formData.data_indeferimento)}
              onChange={e => setCampo({ data_indeferimento: e.target.value })}
              onBlur={e => {
                const erros = validarFormularioSm(
                  { ...formData, data_indeferimento: e.target.value },
                  { rural: true, agentType },
                )
                setFormErrors(p => ({
                  ...p,
                  data_requerimento: erros.data_requerimento,
                  data_indeferimento: erros.data_indeferimento,
                }))
              }}
              style={errBorder(formErrors.data_indeferimento)}
            />
          </FormField>
        </div>
        <div className="peticao-form-grid-2">
          <FormField
            label={LABEL_PROTOCOLO_RECURSO}
            fieldKey={CAMPO_PROTOCOLO_RECURSO}
          >
            <input
              type="text"
              placeholder="Nº do protocolo do recurso"
              className="input-glass w-full"
              value={formData[CAMPO_PROTOCOLO_RECURSO] || ''}
              onChange={e => {
                const v = e.target.value
                const patch: Record<string, string> = {
                  [CAMPO_PROTOCOLO_RECURSO]: v,
                }
                if (v.trim() || (formData[CAMPO_DATA_RECURSO] || '').trim()) {
                  patch[CAMPO_HOUVE_RECURSO] = 'sim'
                }
                setCampo(patch)
              }}
              spellCheck={false}
            />
          </FormField>
          <FormField label={LABEL_DATA_RECURSO} fieldKey={CAMPO_DATA_RECURSO}>
            <input
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              className="input-glass w-full"
              value={toDateInputValue(formData[CAMPO_DATA_RECURSO])}
              onChange={e => {
                const v = e.target.value
                const patch: Record<string, string> = {
                  [CAMPO_DATA_RECURSO]: v,
                }
                if (
                  v.trim() ||
                  (formData[CAMPO_PROTOCOLO_RECURSO] || '').trim()
                ) {
                  patch[CAMPO_HOUVE_RECURSO] = 'sim'
                }
                setCampo(patch)
              }}
            />
          </FormField>
        </div>
        {avisoPrescricaoQuinquenal(formData.data_indeferimento || '') ? (
          <div
            className="rounded-lg px-3 py-2 text-[12px] leading-snug"
            style={{
              background: 'rgba(217,162,27,0.12)',
              border: '1px solid rgba(217,162,27,0.45)',
              color: '#D9A21B',
            }}
            role="alert"
          >
            {avisoPrescricaoQuinquenal(formData.data_indeferimento || '')}
          </div>
        ) : null}
      </FormSection>

      {/* PROVAS */}
      <FormSection title="Provas">
        <ProvasChecklist
          provas={provas}
          setProvas={setProvas}
          provasOpcoes={provasOpcoes}
          imagensPreview={imagensPreview}
          handleImagemUpload={handleImagemUpload}
          removerImagem={removerImagem}
          outrasProvas={formData.outras_provas}
          onLimparOutrasProvas={limparOutrasProvas}
        />
      </FormSection>

      {/* COMPLEMENTOS — ordem: Histórico; Instruções; Observações (última) */}
      <FormSection
        title={TITULO_SECAO_COMPLEMENTOS}
        onAnexar={anexComp.abrirPicker}
      >
        <SecaoAnexarExtras
          uploading={anexComp.uploading}
          progresso={anexComp.progresso}
          inputEl={anexComp.inputEl}
          uiConflito={anexComp.uiConflito}
        />
        <FormField
          label={LABEL_HISTORICO_FATOS}
          help="A IA usa estas informações para escrever a petição. Quanto mais detalhe, mais a peça reflete a realidade do cliente."
          fieldKey={CAMPO_HISTORICO_FATOS}
        >
          <CampoTextoLongo
            value={contexto}
            sugestao={sugestaoUi(CAMPO_HISTORICO_FATOS)}
            estadoSugestao={lerEstadoSugestao(formData, CAMPO_HISTORICO_FATOS)}
            onSugestaoEstadoChange={est =>
              setEstadoSugestao(CAMPO_HISTORICO_FATOS, est)
            }
            onRestaurarSugestao={() => restaurarSugestao(CAMPO_HISTORICO_FATOS)}
            onChange={e => {
              setContexto(e.target.value)
              setCampo({ [CAMPO_HISTORICO_FATOS]: e.target.value })
            }}
            onBlur={e =>
              blurComAutoCorrecao(CAMPO_HISTORICO_FATOS, e.target.value, v => {
                setContexto(v)
                setCampo({ [CAMPO_HISTORICO_FATOS]: v })
              })
            }
            spellCheck={true}
            aria-label={LABEL_HISTORICO_FATOS}
          />
        </FormField>
        <FormField
          label={LABEL_INSTRUCOES_PETICAO}
          help="Orientações específicas que você quer que a IA siga ao redigir."
          fieldKey={CAMPO_INSTRUCOES_PETICAO}
        >
          <CampoTextoLongo
            value={formData[CAMPO_INSTRUCOES_PETICAO] || ''}
            sugestao={sugestaoUi(CAMPO_INSTRUCOES_PETICAO)}
            estadoSugestao={lerEstadoSugestao(formData, CAMPO_INSTRUCOES_PETICAO)}
            onSugestaoEstadoChange={est =>
              setEstadoSugestao(CAMPO_INSTRUCOES_PETICAO, est)
            }
            onRestaurarSugestao={() =>
              restaurarSugestao(CAMPO_INSTRUCOES_PETICAO)
            }
            onChange={e =>
              setCampo({ [CAMPO_INSTRUCOES_PETICAO]: e.target.value })
            }
            onBlur={e =>
              blurComAutoCorrecao(CAMPO_INSTRUCOES_PETICAO, e.target.value)
            }
            spellCheck={true}
            aria-label={LABEL_INSTRUCOES_PETICAO}
          />
        </FormField>
        <FormField
          label={LABEL_OBSERVACOES_CLIENTE}
          help="Fica salvo na ficha do cliente e não entra na petição. Útil para quem for atender depois."
          fieldKey={CAMPO_OBSERVACOES_CLIENTE}
        >
          <CampoTextoLongo
            value={observacoesCliente}
            sugestao={sugestaoUi(CAMPO_OBSERVACOES_CLIENTE)}
            estadoSugestao={lerEstadoSugestao(
              formData,
              CAMPO_OBSERVACOES_CLIENTE,
            )}
            onSugestaoEstadoChange={est =>
              setEstadoSugestao(CAMPO_OBSERVACOES_CLIENTE, est)
            }
            onRestaurarSugestao={() =>
              restaurarSugestao(CAMPO_OBSERVACOES_CLIENTE)
            }
            onChange={e => {
              setObservacoesCliente(e.target.value)
              setCampo({ [CAMPO_OBSERVACOES_CLIENTE]: e.target.value })
            }}
            onBlur={e =>
              blurComAutoCorrecao(
                CAMPO_OBSERVACOES_CLIENTE,
                e.target.value,
                v => {
                  setObservacoesCliente(v)
                  setCampo({ [CAMPO_OBSERVACOES_CLIENTE]: v })
                },
              )
            }
            spellCheck={true}
            aria-label={LABEL_OBSERVACOES_CLIENTE}
          />
        </FormField>
      </FormSection>

      {/* FOLHA DE ROSTO */}
      <FormSection title="Folha de rosto">
        <CampoPosicaoFolhaRosto
          value={formData[CHAVE_FORM_POSICAO_FOLHA]}
          onChange={(posicao) => setCampo({ [CHAVE_FORM_POSICAO_FOLHA]: posicao })}
        />
      </FormSection>

      {/* ESTILO DE FORMATAÇÃO */}
      <FormSection title="Estilo de formatação">
        <EstiloFormatacao
          estilo={estiloPeticao}
          onEstilo={setEstiloPeticao}
          cor={corPeticao}
          onCor={setCorPeticao}
        />
      </FormSection>

      {avisoCorrecao ? (
        <div className="aviso-auto-correcao" role="status">
          <span>
            Corrigimos automaticamente “{avisoCorrecao.antes.slice(0, 40)}
            {avisoCorrecao.antes.length > 40 ? '…' : ''}”.
          </span>
          <button
            type="button"
            onClick={() => {
              setCampo({ [avisoCorrecao.campo]: avisoCorrecao.antes })
              if (
                avisoCorrecao.campo === CAMPO_HISTORICO_FATOS ||
                avisoCorrecao.campo === 'contexto'
              ) {
                setContexto(avisoCorrecao.antes)
              }
              if (avisoCorrecao.campo === CAMPO_OBSERVACOES_CLIENTE) {
                setObservacoesCliente(avisoCorrecao.antes)
              }
              setAvisoCorrecao(null)
            }}
          >
            Desfazer
          </button>
        </div>
      ) : null}

      <BarraPendenciasSm
        formData={{
          ...formData,
          contexto,
          observacoes_cliente: observacoesCliente,
        }}
        contexto={contexto}
        observacoesCliente={observacoesCliente}
        isLight={isLight}
        onFocarCampo={focarCampoLocal}
      />

      {showFooter ? (
        <div className="peticao-form-footer">
          <button
            type="button"
            className="peticao-btn-secondary"
            onClick={onSalvarRascunho}
          >
            Salvar rascunho
          </button>
          {gerando ? (
            <StatusAnimado ativo etapas={ETAPAS_GERAR_PETICAO} variante="inline" />
          ) : (
            <button
              type="button"
              className="peticao-btn-primary"
              onClick={onGerar}
              disabled={geracaoBloqueada}
              aria-disabled={geracaoBloqueada}
              data-testid="sm-gerar-peticao"
            >
              <FileText size={16} strokeWidth={2} />
              Gerar Petição
            </button>
          )}
        </div>
      ) : (
        <div className="pb-6" aria-hidden />
      )}
    </div>
  )
}

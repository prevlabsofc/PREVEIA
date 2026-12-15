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
  CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL,
  LABEL_AFASTAMENTO_GESTACAO,
  LABEL_TRABALHO_FORA_ATIVIDADE_RURAL,
  PLACEHOLDER_AFASTAMENTO_GESTACAO,
  PLACEHOLDER_TRABALHO_FORA_ATIVIDADE_RURAL,
  lerAfastamentoGestacao,
  lerTrabalhoForaAtividadeRural,
  validarAfastamentoGestacao,
  validarTrabalhoForaAtividadeRural,
} from '@/lib/agentes/sm-rural-campos'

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
      <FormSection title="Informações da mãe">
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
      <FormSection title="Endereço">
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

      {/* ATIVIDADE RURAL */}
      <FormSection title="Atividade rural">
        <FormField
          label="Período de atividade rural"
          required
          error={formErrors.periodo_segurado}
          fieldKey="periodo_segurado"
        >
          <CampoTextoLongo
            variante="curto"
            placeholder="Ex.: 01/2018 até atualmente"
            value={formData.periodo_segurado || ''}
            onChange={e => setCampo({ periodo_segurado: e.target.value })}
            onBlur={e => {
              const msg = validarPeriodoSegurado(e.target.value)
              setFormErrors(p => ({ ...p, periodo_segurado: msg || undefined }))
            }}
            style={errBorder(formErrors.periodo_segurado)}
            spellCheck={true}
          />
        </FormField>
        <FormField
          label={LABEL_AFASTAMENTO_GESTACAO}
          required
          error={formErrors.afastamento_gestacao}
          fieldKey={CAMPO_AFASTAMENTO_GESTACAO}
        >
          <CampoTextoLongo
            variante="curto"
            placeholder={PLACEHOLDER_AFASTAMENTO_GESTACAO}
            value={lerAfastamentoGestacao(formData)}
            onChange={e =>
              setCampo({ [CAMPO_AFASTAMENTO_GESTACAO]: e.target.value })
            }
            onBlur={e => {
              const msg = validarAfastamentoGestacao(e.target.value)
              setFormErrors(p => ({
                ...p,
                afastamento_gestacao: msg || undefined,
              }))
            }}
            style={errBorder(formErrors.afastamento_gestacao)}
            spellCheck={true}
          />
        </FormField>
        <FormField label="Período de segurado especial">
          <CampoTextoLongo
            variante="curto"
            placeholder="Ex.: 01/2018 a 12/2025"
            value={formData.periodo_segurado_especial || ''}
            onChange={e => setCampo({ periodo_segurado_especial: e.target.value })}
            spellCheck={true}
          />
        </FormField>
        <FormField label="Forma de exercício">
          <CampoTextoLongo
            variante="curto"
            placeholder="Ex.: regime de economia familiar"
            value={formData.forma_exercicio || ''}
            onChange={e => setCampo({ forma_exercicio: e.target.value })}
            spellCheck={true}
          />
        </FormField>
        <FormField
          label={LABEL_TRABALHO_FORA_ATIVIDADE_RURAL}
          required
          error={formErrors.trabalho_fora_atividade_rural}
          fieldKey={CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL}
        >
          <CampoTextoLongo
            variante="curto"
            placeholder={PLACEHOLDER_TRABALHO_FORA_ATIVIDADE_RURAL}
            value={lerTrabalhoForaAtividadeRural(formData)}
            onChange={e =>
              setCampo({ [CAMPO_TRABALHO_FORA_ATIVIDADE_RURAL]: e.target.value })
            }
            onBlur={e => {
              const msg = validarTrabalhoForaAtividadeRural(e.target.value)
              setFormErrors(p => ({
                ...p,
                trabalho_fora_atividade_rural: msg || undefined,
              }))
            }}
            style={errBorder(formErrors.trabalho_fora_atividade_rural)}
            spellCheck={true}
          />
        </FormField>
      </FormSection>

      {/* INFORMAÇÕES DO FILHO */}
      <FormSection title="Informações do filho">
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
                const erros = validarFormularioSm(
                  { ...formData, cpf_crianca: e.target.value },
                  { rural: true, agentType },
                )
                setFormErrors(p => ({ ...p, cpf_crianca: erros.cpf_crianca }))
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

      {/* INFORMAÇÕES DO PROCESSO */}
      <FormSection title="Informações do processo">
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
          <FormField label="Motivo do indeferimento INSS" required fieldKey="motivo_inss">
            <input
              type="text"
              placeholder="Ex: Falta de período de carência"
              className="input-glass w-full"
              value={formData.motivo_inss || ''}
              onChange={e => setCampo({ motivo_inss: e.target.value })}
              spellCheck={true}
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

      {/* COMPLEMENTOS */}
      <FormSection title="Complementos">
        <FormField
          label="Observações sobre o cliente"
          help="Fica salvo na ficha do cliente e não entra na petição. Útil para quem for atender depois."
        >
          <textarea
            placeholder="Ex.: telefone do filho para recado, ponto de referência da casa, prefere ser contatado à tarde."
            className="input-glass w-full"
            value={observacoesCliente}
            onChange={e => setObservacoesCliente(e.target.value)}
            spellCheck={true}
          />
        </FormField>
        <FormField
          label="Histórico e contexto do caso"
          help="A IA usa estas informações para escrever a petição. Quanto mais detalhe, mais a peça reflete a realidade do cliente."
        >
          <textarea
            placeholder="Opcional — informação relevante sobre o caso (ex.: trabalha na roça desde criança, INSS negou por falta de prova…)"
            className="input-glass w-full"
            value={contexto}
            onChange={e => setContexto(e.target.value)}
            spellCheck={true}
          />
        </FormField>
        <FormField
          label="Instruções para a petição"
          help="Orientações específicas que você quer que a IA siga ao redigir."
        >
          <textarea
            placeholder="Ex.: destacar que os documentos rurais estão no nome do pai e explicar que ela faz parte do mesmo núcleo familiar."
            className="input-glass w-full"
            value={formData.extras || ''}
            onChange={e => setCampo({ extras: e.target.value })}
            spellCheck={true}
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

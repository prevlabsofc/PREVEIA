'use client'

/**
 * Formulário genérico de petição (todos os agentes exceto SM rural).
 * Mesmo shell visual de FormularioSmRural — FormSection / FormField / ProvasChecklist / EstiloFormatacao.
 */

import {
  useCallback,
  useEffect,
  useRef,
  type CSSProperties,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { FileText, Upload } from 'lucide-react'
import {
  StatusAnimado,
  ETAPAS_GERAR_PETICAO,
} from '@/components/ui/StatusAnimado'
import { SeletorModelo } from '@/components/SeletorModelo'
import {
  FormSection,
  FormField,
  ProvasChecklist,
  EstiloFormatacao,
} from '@/components/ia/peticao/form'
import { CamposJurisdicaoOab } from '@/components/peticao/CamposJurisdicaoOab'
import { CampoPosicaoFolhaRosto } from '@/components/peticao/CampoPosicaoFolhaRosto'
import { CHAVE_FORM_POSICAO_FOLHA } from '@/lib/folha-rosto/posicao'
import { ClienteCombobox } from '@/components/clientes/ClienteCombobox'
import { getModelosByAgente } from '@/lib/modelos-peticao'
import { SeletorAtividadeSeguradoEspecial } from '@/components/agentes/SeletorAtividadeSeguradoEspecial'
import {
  isAgenteSeguradoEspecialRural,
  lerAtividadeSeguradoEspecial,
  normalizarFormAtividadeSeguradoEspecial,
  patchFormPorAtividade,
  provasOpcoesPorAtividade,
  type AtividadeSeguradoEspecial,
} from '@/lib/agentes/atividade-segurado-especial'
import {
  avisoPrescricaoQuinquenal,
  validarFormularioSm,
  validarNb,
  validarNomeCrianca,
  validarPeriodoSegurado,
  type ErrosFormSm,
} from '@/lib/validar-form-peticao'
import type { LawyerOab } from '@/lib/lawyer-oabs'
import type { EstiloPeticao } from '@/lib/peticao-export'
import { CampoSexoParteAutoraSm } from '@/components/agentes/CampoSexoParteAutoraSm'
import { RegrasElegibilidadeResumo } from '@/components/peticao/RegrasElegibilidadeResumo'
import type { ResultadoRegras } from '@/lib/peticoes/regras-elegibilidade'
import {
  CAMPO_AFASTAMENTO_GESTACAO,
  LABEL_AFASTAMENTO_GESTACAO,
  PLACEHOLDER_AFASTAMENTO_GESTACAO,
  lerAfastamentoGestacao,
} from '@/lib/agentes/sm-rural-campos'

export type FormularioAgenteGenericoProps = {
  agentKey: string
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
  imagensPreview: string[]
  handleImagemUpload: (e: React.ChangeEvent<HTMLInputElement>) => void
  removerImagem: (i: number) => void
  estiloPeticao: EstiloPeticao
  setEstiloPeticao: Dispatch<SetStateAction<EstiloPeticao>>
  corPeticao: string
  setCorPeticao: Dispatch<SetStateAction<string>>
  selectedClientId: string
  clientes: { id: string; name: string; cpf?: string | null }[]
  onSelecionarCliente: (clienteId: string) => void
  /** OABs do advogado para seleção na petição (mesmo bloco do SM rural). */
  oabs?: LawyerOab[]
  optionStyle?: CSSProperties
  onGerar: () => void
  gerando?: boolean
  progressoLabel?: string
  /** Quando false, o rodapé fica no shell do modal (fora da área rolável). */
  showFooter?: boolean
  geracaoBloqueada?: boolean
  clienteSexoCadastro?: string | null
  regrasResultado?: ResultadoRegras | null
  onGerarMesmoAssim?: () => void
  onFocarCampoRegra?: (campo: string) => void
}

export function FormularioAgenteGenerico({
  agentKey,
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
  imagensPreview,
  handleImagemUpload,
  removerImagem,
  estiloPeticao,
  setEstiloPeticao,
  corPeticao,
  setCorPeticao,
  selectedClientId,
  clientes: _clientes,
  onSelecionarCliente,
  oabs = [],
  optionStyle,
  onGerar,
  gerando = false,
  progressoLabel: _progressoLabel,
  showFooter = true,
  geracaoBloqueada = false,
  regrasResultado = null,
  onGerarMesmoAssim,
  onFocarCampoRegra,
  clienteSexoCadastro,
}: FormularioAgenteGenericoProps) {
  void _clientes
  const isSm = agentKey.includes('salario-maternidade')
  const isPensao = agentKey.startsWith('pensao-morte')
  const isIncapacidade =
    agentKey === 'auxilio-incapacidade' || agentKey === 'apos-invalidez'
  const isBpc = agentKey.startsWith('bpc-')
  const isSeRural = isAgenteSeguradoEspecialRural(agentKey)
  const mostraProvas =
    agentKey.includes('rural') ||
    agentKey.includes('pescador') ||
    agentKey.includes('maternidade')
  const temModelos = !isSeRural && getModelosByAgente(agentKey).length > 0
  const atividadeSe = lerAtividadeSeguradoEspecial(formData)
  const migracaoFeitaRef = useRef(false)

  useEffect(() => {
    if (!isSeRural || migracaoFeitaRef.current) return
    migracaoFeitaRef.current = true
    setFormData(prev => normalizarFormAtividadeSeguradoEspecial(prev, agentKey))
  }, [agentKey, isSeRural, setFormData])

  const optStyle: CSSProperties =
    optionStyle ??
    (isLight
      ? { background: '#FFFFFF', color: '#18213A' }
      : { background: '#121212', color: '#FFFFFF' })

  const limparOutrasProvas = useCallback(() => {
    setFormData(p =>
      (p.outras_provas || '').trim() ? { ...p, outras_provas: '' } : p,
    )
  }, [setFormData])

  function escolherAtividade(atividade: AtividadeSeguradoEspecial) {
    setFormData(p => ({
      ...p,
      ...patchFormPorAtividade(p, atividade, p.sexo_parte_autora || p.sexo),
    }))
    const novas = provasOpcoesPorAtividade(atividade)
    setProvas(prev => prev.filter(x => novas.includes(x)))
  }

  const provasLista = isSeRural
    ? provasOpcoesPorAtividade(atividadeSe || 'agricultor')
    : provasOpcoes

  return (
    <div className="peticao-form form-agente-generico">
      {regrasResultado ? (
        <RegrasElegibilidadeResumo
          resultado={regrasResultado}
          isLight={isLight}
          gerando={gerando}
          onFocarCampo={onFocarCampoRegra}
          onGerarMesmoAssim={onGerarMesmoAssim}
        />
      ) : null}

      {isSeRural ? (
        <SeletorAtividadeSeguradoEspecial
          value={atividadeSe}
          onChange={escolherAtividade}
          isLight={isLight}
        />
      ) : null}

      <FormSection title="Cliente">
        <FormField
          label="Cliente"
          required
          help={
            selectedClientId
              ? 'Cliente vinculado — dados preenchidos automaticamente'
              : 'Informe o nome do cliente no campo abaixo se ainda não estiver cadastrado'
          }
        >
          <ClienteCombobox
            value={selectedClientId}
            onChange={(id) => onSelecionarCliente(id)}
            className="input-glass w-full"
            isLight={isLight}
            allowNone
            noneLabel="Sem cliente cadastrado — usar nome manual"
            allowCreate
          />
        </FormField>

        <div className="peticao-form-grid-2">
          <FormField label="Nome do cliente" required>
            <input
              type="text"
              placeholder="Maria da Silva"
              className="input-glass w-full"
              value={formData.nome || ''}
              onChange={e => setFormData(p => ({ ...p, nome: e.target.value }))}
              spellCheck={true}
            />
          </FormField>
          <FormField label="CPF do cliente" required>
            <input
              type="text"
              placeholder="000.000.000-00"
              className="input-glass w-full"
              value={formData.cpf || ''}
              onChange={e => setFormData(p => ({ ...p, cpf: e.target.value }))}
              spellCheck={true}
            />
          </FormField>
        </div>

        <CamposJurisdicaoOab
          form={formData}
          onChange={patch => setFormData(p => ({ ...p, ...patch }))}
          oabs={oabs}
          ufCliente={formData.autor_uf || formData.estado || formData.uf || ''}
          optionStyle={optStyle}
          className="mb-1 space-y-3"
        />

        <div className="peticao-form-grid-2">
          <FormField label="Data de nascimento">
            <input
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              className="input-glass w-full"
              data-field="data_nascimento"
              value={formData.data_nascimento || ''}
              onChange={e =>
                setFormData(p => ({ ...p, data_nascimento: e.target.value }))
              }
            />
          </FormField>
          <FormField label="DER / data do requerimento">
            <input
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              className="input-glass w-full"
              data-field="data_requerimento"
              value={formData.data_requerimento || formData.der || ''}
              onChange={e =>
                setFormData(p => ({
                  ...p,
                  data_requerimento: e.target.value,
                  der: e.target.value,
                }))
              }
            />
          </FormField>
        </div>
      </FormSection>

      {isPensao ? (
        <FormSection title="Pensão por morte">
          <FormField
            label="Data do óbito"
            required
            error={(formErrors as Record<string, string | undefined>).data_obito}
          >
            <input
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              className="input-glass w-full"
              data-field="data_obito"
              value={formData.data_obito || ''}
              onChange={e =>
                setFormData(p => ({ ...p, data_obito: e.target.value }))
              }
            />
          </FormField>
          <FormField label="Vínculo do dependente">
            <input
              type="text"
              placeholder="Ex.: cônjuge, filho(a), companheiro(a)"
              className="input-glass w-full"
              data-field="vinculo_dependente"
              value={formData.vinculo_dependente || ''}
              onChange={e =>
                setFormData(p => ({
                  ...p,
                  vinculo_dependente: e.target.value,
                }))
              }
            />
          </FormField>
        </FormSection>
      ) : null}

      {isIncapacidade ? (
        <FormSection title="Incapacidade">
          <FormField
            label="Data de início da incapacidade (DII)"
            required
            error={(formErrors as Record<string, string | undefined>).dii}
          >
            <input
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              className="input-glass w-full"
              data-field="dii"
              value={formData.dii || formData.data_inicio_incapacidade || ''}
              onChange={e =>
                setFormData(p => ({
                  ...p,
                  dii: e.target.value,
                  data_inicio_incapacidade: e.target.value,
                }))
              }
            />
          </FormField>
          <FormField label="Data de filiação (opcional)">
            <input
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              className="input-glass w-full"
              data-field="data_filiacao"
              value={formData.data_filiacao || ''}
              onChange={e =>
                setFormData(p => ({ ...p, data_filiacao: e.target.value }))
              }
            />
          </FormField>
        </FormSection>
      ) : null}

      {isBpc ? (
        <FormSection title="Renda familiar (BPC/LOAS)">
          <div className="peticao-form-grid-2">
            <FormField label="Renda familiar total (R$)">
              <input
                type="text"
                placeholder="Ex.: 1500,00"
                className="input-glass w-full"
                data-field="renda_familiar"
                value={formData.renda_familiar || ''}
                onChange={e =>
                  setFormData(p => ({ ...p, renda_familiar: e.target.value }))
                }
              />
            </FormField>
            <FormField label="Pessoas no núcleo">
              <input
                type="number"
                min={1}
                className="input-glass w-full"
                data-field="qtd_nucleo"
                value={formData.qtd_nucleo || ''}
                onChange={e =>
                  setFormData(p => ({ ...p, qtd_nucleo: e.target.value }))
                }
              />
            </FormField>
          </div>
        </FormSection>
      ) : null}

      {temModelos ? (
        <FormSection title="Modelo da petição">
          <SeletorModelo
            agentType={agentKey}
            onSelect={desc => setContexto(desc)}
            isLight={isLight}
          />
        </FormSection>
      ) : null}

      {isSm && (
        <>
          <FormSection title="Parte autora">
            <CampoSexoParteAutoraSm
              formData={formData}
              setFormData={setFormData}
              formErrors={formErrors}
              setFormErrors={setFormErrors}
              optStyle={optStyle}
              selectedClientId={selectedClientId}
              clienteSexoCadastro={clienteSexoCadastro}
              selectStyle={
                formErrors.sexo_parte_autora
                  ? { borderColor: '#ef4444', borderWidth: 1 }
                  : undefined
              }
            />
          </FormSection>

          <FormSection title="Informações do filho">
            <FormField label="Sexo da criança">
              <select
                className="input-glass w-full"
                value={formData.sexo_crianca || ''}
                onChange={e =>
                  setFormData(p => ({ ...p, sexo_crianca: e.target.value }))
                }
              >
                <option value="" style={optStyle}>
                  Não informado
                </option>
                <option value="masculino" style={optStyle}>
                  Masculino
                </option>
                <option value="feminino" style={optStyle}>
                  Feminino
                </option>
              </select>
            </FormField>
            <div className="peticao-form-grid-2">
              <FormField
                label="Nome da criança"
                required
                error={formErrors.nome_crianca}
              >
                <input
                  type="text"
                  placeholder="João da Silva"
                  className="input-glass w-full"
                  value={formData.nome_crianca || ''}
                  onChange={e => {
                    const v = e.target.value
                    setFormData(p => ({ ...p, nome_crianca: v }))
                  }}
                  onBlur={e => {
                    const msg = validarNomeCrianca(e.target.value)
                    setFormErrors(p => ({
                      ...p,
                      nome_crianca: msg || undefined,
                    }))
                  }}
                  style={
                    formErrors.nome_crianca
                      ? { borderColor: '#ef4444', borderWidth: 1 }
                      : undefined
                  }
                  spellCheck={true}
                />
              </FormField>
              <FormField
                label="Data de nascimento da criança"
                required
                error={formErrors.data_nascimento_crianca}
              >
                <input
                  type="date"
                  min="1900-01-01"
                  max="2100-12-31"
                  className="input-glass w-full"
                  value={formData.data_nascimento_crianca || ''}
                  onChange={e =>
                    setFormData(p => ({
                      ...p,
                      data_nascimento_crianca: e.target.value,
                    }))
                  }
                  onBlur={e => {
                    setFormData(p => ({
                      ...p,
                      data_nascimento_crianca: e.target.value,
                    }))
                    const erros = validarFormularioSm(
                      {
                        ...formData,
                        data_nascimento_crianca: e.target.value,
                      },
                      { agentType: agentKey },
                    )
                    setFormErrors(p => ({
                      ...p,
                      data_nascimento_crianca: erros.data_nascimento_crianca,
                      data_requerimento: erros.data_requerimento,
                      sexo_parte_autora: erros.sexo_parte_autora,
                    }))
                  }}
                  style={
                    formErrors.data_nascimento_crianca
                      ? { borderColor: '#ef4444', borderWidth: 1 }
                      : undefined
                  }
                />
              </FormField>
            </div>
          </FormSection>

          <FormSection title="Atividade rural">
            <FormField
              label="Período de atividade rural"
              required
              error={formErrors.periodo_segurado}
            >
              <input
                type="text"
                placeholder="Ex.: 01/2018 até atualmente"
                className="input-glass w-full"
                value={formData.periodo_segurado || ''}
                onChange={e =>
                  setFormData(p => ({
                    ...p,
                    periodo_segurado: e.target.value,
                  }))
                }
                onBlur={e => {
                  const msg = validarPeriodoSegurado(e.target.value)
                  setFormErrors(p => ({
                    ...p,
                    periodo_segurado: msg || undefined,
                  }))
                }}
                style={
                  formErrors.periodo_segurado
                    ? { borderColor: '#ef4444', borderWidth: 1 }
                    : undefined
                }
                spellCheck={true}
              />
            </FormField>
            <FormField label={LABEL_AFASTAMENTO_GESTACAO}>
              <input
                type="text"
                placeholder={PLACEHOLDER_AFASTAMENTO_GESTACAO}
                className="input-glass w-full"
                value={lerAfastamentoGestacao(formData)}
                onChange={e =>
                  setFormData(p => ({
                    ...p,
                    [CAMPO_AFASTAMENTO_GESTACAO]: e.target.value,
                  }))
                }
                spellCheck={true}
              />
            </FormField>
            <FormField label="Forma de trabalho">
              <input
                type="text"
                placeholder="Ex.: regime de economia familiar"
                className="input-glass w-full"
                value={formData.forma_exercicio || ''}
                onChange={e =>
                  setFormData(p => ({
                    ...p,
                    forma_exercicio: e.target.value,
                  }))
                }
                spellCheck={true}
              />
            </FormField>
          </FormSection>

          <FormSection title="Informações do processo">
            <FormField label="NB (número do benefício)" error={formErrors.nb}>
              <input
                type="text"
                placeholder="232.919.244-9"
                className="input-glass w-full"
                value={formData.nb || ''}
                onChange={e => {
                  const v = e.target.value.replace(/[^\d.\-]/g, '')
                  setFormData(p => ({ ...p, nb: v }))
                }}
                onBlur={e => {
                  const msg = validarNb(e.target.value)
                  setFormErrors(p => ({ ...p, nb: msg || undefined }))
                }}
                style={
                  formErrors.nb
                    ? { borderColor: '#ef4444', borderWidth: 1 }
                    : undefined
                }
                inputMode="numeric"
                spellCheck={false}
              />
            </FormField>
            <div className="peticao-form-grid-2">
              <FormField
                label="Data do requerimento"
                required
                error={formErrors.data_requerimento}
              >
                <input
                  type="date"
                  min="1900-01-01"
                  max="2100-12-31"
                  className="input-glass w-full"
                  value={formData.data_requerimento || ''}
                  onChange={e =>
                    setFormData(p => ({
                      ...p,
                      data_requerimento: e.target.value,
                    }))
                  }
                  onBlur={e => {
                    setFormData(p => ({
                      ...p,
                      data_requerimento: e.target.value,
                    }))
                    const erros = validarFormularioSm(
                      {
                        ...formData,
                        data_requerimento: e.target.value,
                      },
                      { agentType: agentKey },
                    )
                    setFormErrors(p => ({
                      ...p,
                      data_requerimento: erros.data_requerimento,
                      data_indeferimento: erros.data_indeferimento,
                    }))
                  }}
                  style={
                    formErrors.data_requerimento
                      ? { borderColor: '#ef4444', borderWidth: 1 }
                      : undefined
                  }
                />
              </FormField>
              <FormField
                label="Data do indeferimento"
                required
                error={formErrors.data_indeferimento}
              >
                <input
                  type="date"
                  min="1900-01-01"
                  max="2100-12-31"
                  className="input-glass w-full"
                  value={formData.data_indeferimento || ''}
                  onChange={e =>
                    setFormData(p => ({
                      ...p,
                      data_indeferimento: e.target.value,
                    }))
                  }
                  onBlur={e => {
                    setFormData(p => ({
                      ...p,
                      data_indeferimento: e.target.value,
                    }))
                    const erros = validarFormularioSm(
                      {
                        ...formData,
                        data_indeferimento: e.target.value,
                      },
                      { agentType: agentKey },
                    )
                    setFormErrors(p => ({
                      ...p,
                      data_requerimento: erros.data_requerimento,
                      data_indeferimento: erros.data_indeferimento,
                    }))
                  }}
                  style={
                    formErrors.data_indeferimento
                      ? { borderColor: '#ef4444', borderWidth: 1 }
                      : undefined
                  }
                />
              </FormField>
            </div>
            <FormField label="Motivo do indeferimento INSS" required>
              <input
                type="text"
                placeholder="Ex: Falta de período de carência"
                className="input-glass w-full"
                value={formData.motivo_inss || ''}
                onChange={e =>
                  setFormData(p => ({ ...p, motivo_inss: e.target.value }))
                }
                spellCheck={true}
              />
            </FormField>
            {avisoPrescricaoQuinquenal(formData.data_indeferimento || '') ? (
              <div
                className="rounded-lg px-3 py-2 text-[11px] leading-snug"
                style={{
                  background: 'rgba(234,179,8,0.15)',
                  border: '1px solid rgba(234,179,8,0.55)',
                  color: '#CA8A04',
                }}
                role="alert"
              >
                {avisoPrescricaoQuinquenal(formData.data_indeferimento || '')}
              </div>
            ) : null}
          </FormSection>
        </>
      )}

      {mostraProvas ? (
        <FormSection title="Provas">
          <ProvasChecklist
            provas={provas}
            setProvas={setProvas}
            provasOpcoes={provasLista}
            imagensPreview={imagensPreview}
            handleImagemUpload={handleImagemUpload}
            removerImagem={removerImagem}
            outrasProvas={formData.outras_provas}
            onLimparOutrasProvas={limparOutrasProvas}
          />
        </FormSection>
      ) : (
        <FormSection title="Anexos">
          <FormField label="Anexar imagens de prova (opcional)">
            <label className="peticao-btn-outline-gold peticao-provas-upload-btn inline-flex items-center gap-2 cursor-pointer">
              <Upload size={14} />
              Selecionar imagens
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleImagemUpload}
              />
            </label>
            {imagensPreview.length > 0 && (
              <div className="peticao-provas-thumbs mt-2">
                {imagensPreview.map((src, i) => (
                  <div key={i} className="peticao-provas-thumb">
                    <img src={src} alt={`prova-${i}`} />
                    <button
                      type="button"
                      onClick={() => removerImagem(i)}
                      aria-label="Remover imagem"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </FormField>
        </FormSection>
      )}

      <FormSection title="Complementos">
        <FormField label="Histórico e contexto do caso">
          <textarea
            placeholder="Opcional — informação relevante sobre o caso (não envie o texto do placeholder)"
            className="input-glass w-full"
            value={contexto}
            onChange={e => setContexto(e.target.value)}
            spellCheck={true}
          />
        </FormField>
        <FormField
          label="O que mais você quer na petição?"
          help="A IA vai incluir essas instruções específicas na petição"
        >
          <textarea
            placeholder="Ex: Incluir pedido de tutela de urgência, citar ADI 2110, enfatizar trabalho em regime de economia familiar, mencionar laudos específicos..."
            className="input-glass w-full"
            value={formData.extras || ''}
            onChange={e =>
              setFormData(p => ({ ...p, extras: e.target.value }))
            }
            spellCheck={true}
          />
        </FormField>
      </FormSection>

      <FormSection title="Folha de rosto">
        <CampoPosicaoFolhaRosto
          value={formData[CHAVE_FORM_POSICAO_FOLHA]}
          onChange={(posicao) =>
            setFormData((p) => ({ ...p, [CHAVE_FORM_POSICAO_FOLHA]: posicao }))
          }
        />
      </FormSection>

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

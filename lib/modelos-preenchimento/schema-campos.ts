/**
 * Classificação de campos do formulário por peça (modelo de preenchimento).
 * Na dúvida: dado do cliente (não salva).
 */

import { GRUPOS_AGENTES } from '@/lib/agentes/catalogo'
import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'
import {
  CAMPOS_ESCRITA_SM_RURAL,
  type CampoEscritaSmMeta,
} from '@/lib/agentes/sm-rural-campos'
import { CAMPOS_FORMULARIO_SD } from '@/lib/seguro-defeso/schema-chat'
import { CHAVE_FORM_POSICAO_FOLHA } from '@/lib/folha-rosto/posicao'

export type SalvavelEmModelo = false | 'texto' | 'marcacao'

export type CampoModeloPreenchimentoMeta = {
  key: string
  label: string
  salvavelEmModelo: SalvavelEmModelo
}

/** Chaves internas / metadados do runtime — nunca persistir. */
export const PREFIXO_CHAVE_INTERNA = '_'

const CAMPOS_CLIENTE_GLOBAL = new Set([
  'nome',
  'nome_completo',
  'cpf',
  'rg',
  'nb',
  'nis',
  'data_nascimento',
  'nascimento',
  'estado_civil',
  'sexo',
  'sexo_parte_autora',
  'sexo_autor',
  'sexo_crianca',
  'nascido_a',
  'autor_cep',
  'autor_logradouro',
  'autor_numero',
  'autor_bairro',
  'autor_zona',
  'autor_municipio',
  'autor_uf',
  'autor_complemento',
  'endereco',
  'endereco_completo',
  'email',
  'telefone',
  'autor_email',
  'autor_telefone',
  'nome_crianca',
  'data_nascimento_crianca',
  'data_parto',
  'data_requerimento',
  'der',
  'data_indeferimento',
  'data_obito',
  'data_recurso',
  'data_decisao_recursal',
  'data_extrato_portal',
  'data_fim_vinculo',
  'data_retorno',
  'data_filiacao',
  'dii',
  'data_inicio_incapacidade',
  'protocolo',
  'protocolo_recurso',
  'numero_recurso',
  'periodo_segurado',
  'periodo_segurado_especial',
  'periodos_beneficios_anteriores',
  'valor_causa',
  'renda_familiar',
  'qtd_nucleo',
  'entrevista_integral',
  'oab_number',
  'oab_uf',
  'trf',
  'tribunal',
  'colonia',
  'numero_rgp',
  'municipio_comunidade',
  'nacionalidade',
  'profissao',
  'profession',
  'profissao_sd',
  'atividade',
  'ocupacao',
  'descricao_caso',
  'resumo_caso',
])

const SM_ESCRITA_SALVAVEL: Record<string, SalvavelEmModelo> = {
  periodo_segurado: false,
  afastamento_gestacao: 'texto',
  forma_exercicio: 'texto',
  trabalho_fora_atividade_rural: 'texto',
  motivo_inss: 'texto',
  contexto: 'texto',
  extras: 'texto',
  observacoes_cliente: 'texto',
}

const SM_MARCACOES: CampoModeloPreenchimentoMeta[] = [
  { key: 'houve_recurso', label: 'Houve recurso', salvavelEmModelo: 'marcacao' },
  {
    key: 'profession',
    label: 'Atividade (agricultor/pescador/extrativista)',
    salvavelEmModelo: 'marcacao',
  },
  {
    key: CHAVE_FORM_POSICAO_FOLHA,
    label: 'Posição da folha de rosto',
    salvavelEmModelo: 'marcacao',
  },
  {
    key: 'subsecao_judiciaria',
    label: 'Subseção judiciária',
    salvavelEmModelo: 'marcacao',
  },
  { key: '_provas', label: 'Provas marcadas', salvavelEmModelo: 'marcacao' },
  {
    key: '_estilo_peticao',
    label: 'Estilo de formatação',
    salvavelEmModelo: 'marcacao',
  },
  { key: '_cor_peticao', label: 'Cor do documento', salvavelEmModelo: 'marcacao' },
  {
    key: 'outras_provas',
    label: 'Outras provas (texto livre)',
    salvavelEmModelo: 'texto',
  },
]

const SD_SALVAVEL: Record<string, SalvavelEmModelo> = {
  nome: false,
  nacionalidade: false,
  estado_civil: false,
  profissao: false,
  nascido_a: false,
  nascimento: false,
  rg: false,
  cpf: false,
  endereco_completo: false,
  protocolo: false,
  der: false,
  numero_recurso: false,
  data_recurso: false,
  data_decisao_recursal: false,
  data_indeferimento: false,
  data_extrato_portal: false,
  periodos_beneficios_anteriores: false,
  colonia: false,
  numero_rgp: false,
  municipio_comunidade: false,
  entrevista_integral: false,
  subsecao_judiciaria: 'marcacao',
  houve_recurso: 'marcacao',
  variante_33: 'marcacao',
  variante_34: 'marcacao',
  tem_notificacao_orcamentaria: 'marcacao',
  percentual_honorarios: 'marcacao',
  perfil_escolaridade: 'marcacao',
  poderes_procuracao: 'marcacao',
  perfil_compreensao: 'marcacao',
  folha_rosto_posicao: 'marcacao',
  teses_individualizadas: 'texto',
  sintese_respostas_favoraveis: 'texto',
  sintese_indeferimentos: 'texto',
}

const GENERICO_TEXTO: CampoModeloPreenchimentoMeta[] = [
  { key: 'motivo_inss', label: 'Motivo do indeferimento', salvavelEmModelo: 'texto' },
  { key: 'forma_exercicio', label: 'Forma de trabalho', salvavelEmModelo: 'texto' },
  {
    key: 'afastamento_gestacao',
    label: 'Afastamento na gestação',
    salvavelEmModelo: 'texto',
  },
  {
    key: 'trabalho_fora_atividade_rural',
    label: 'Trabalho fora da atividade rural',
    salvavelEmModelo: 'texto',
  },
  { key: 'contexto', label: 'Histórico / contexto do caso', salvavelEmModelo: 'texto' },
  { key: 'extras', label: 'Instruções para a petição', salvavelEmModelo: 'texto' },
  {
    key: 'observacoes_cliente',
    label: 'Observações sobre o cliente',
    salvavelEmModelo: 'texto',
  },
  { key: 'outras_provas', label: 'Outras provas', salvavelEmModelo: 'texto' },
  { key: 'descricao_caso', label: 'Descrição do caso', salvavelEmModelo: 'texto' },
]

const GENERICO_MARCACAO: CampoModeloPreenchimentoMeta[] = [
  { key: 'houve_recurso', label: 'Houve recurso', salvavelEmModelo: 'marcacao' },
  { key: 'vinculo_dependente', label: 'Vínculo do dependente', salvavelEmModelo: 'marcacao' },
  {
    key: CHAVE_FORM_POSICAO_FOLHA,
    label: 'Posição da folha de rosto',
    salvavelEmModelo: 'marcacao',
  },
  {
    key: 'subsecao_judiciaria',
    label: 'Subseção judiciária',
    salvavelEmModelo: 'marcacao',
  },
  { key: '_provas', label: 'Provas marcadas', salvavelEmModelo: 'marcacao' },
  {
    key: '_estilo_peticao',
    label: 'Estilo de formatação',
    salvavelEmModelo: 'marcacao',
  },
  { key: '_cor_peticao', label: 'Cor do documento', salvavelEmModelo: 'marcacao' },
]

function metaSmRural(): CampoModeloPreenchimentoMeta[] {
  const escrita: CampoModeloPreenchimentoMeta[] = CAMPOS_ESCRITA_SM_RURAL.map(
    (c: CampoEscritaSmMeta) => ({
      key: c.key,
      label: c.label,
      salvavelEmModelo: SM_ESCRITA_SALVAVEL[c.key] ?? false,
    }),
  )
  return [...escrita, ...SM_MARCACOES]
}

function metaSeguroDefeso(): CampoModeloPreenchimentoMeta[] {
  return CAMPOS_FORMULARIO_SD.map(c => ({
    key: c.key,
    label: c.label,
    salvavelEmModelo: SD_SALVAVEL[c.key] ?? false,
  }))
}

function metaGenerico(): CampoModeloPreenchimentoMeta[] {
  const keys = new Set<string>()
  const out: CampoModeloPreenchimentoMeta[] = []
  for (const c of [...GENERICO_TEXTO, ...GENERICO_MARCACAO]) {
    if (keys.has(c.key)) continue
    keys.add(c.key)
    out.push(c)
  }
  for (const k of CAMPOS_CLIENTE_GLOBAL) {
    if (keys.has(k)) continue
    out.push({
      key: k,
      label: k.replace(/_/g, ' '),
      salvavelEmModelo: false,
    })
  }
  return out
}

const META_POR_TIPO = new Map<string, CampoModeloPreenchimentoMeta[]>()

function ensureBuilt() {
  if (META_POR_TIPO.size > 0) return
  for (const g of GRUPOS_AGENTES) {
    for (const a of g.agentes) {
      if (a.key === 'salario-maternidade-rural') {
        META_POR_TIPO.set(a.key, metaSmRural())
      } else if (a.key === AGENT_SEGURO_DEFESO) {
        META_POR_TIPO.set(a.key, metaSeguroDefeso())
      } else {
        META_POR_TIPO.set(a.key, metaGenerico())
      }
    }
  }
}

export function listarCamposModeloPreenchimento(
  tipoPeca: string,
): CampoModeloPreenchimentoMeta[] {
  ensureBuilt()
  return META_POR_TIPO.get(tipoPeca)?.slice() ?? metaGenerico()
}

export function metaCampoModelo(
  tipoPeca: string,
  key: string,
): CampoModeloPreenchimentoMeta | undefined {
  return listarCamposModeloPreenchimento(tipoPeca).find(c => c.key === key)
}

export function chaveSalvavelEmModelo(
  tipoPeca: string,
  key: string,
): SalvavelEmModelo {
  if (key.startsWith(PREFIXO_CHAVE_INTERNA) && key !== '_provas' && key !== '_estilo_peticao' && key !== '_cor_peticao') {
    return false
  }
  const meta = metaCampoModelo(tipoPeca, key)
  if (meta) return meta.salvavelEmModelo
  if (CAMPOS_CLIENTE_GLOBAL.has(key)) return false
  return false
}

export function ehChaveDadoCliente(key: string, tipoPeca: string): boolean {
  if (key.startsWith(PREFIXO_CHAVE_INTERNA) && !['_provas', '_estilo_peticao', '_cor_peticao'].includes(key)) {
    return true
  }
  return chaveSalvavelEmModelo(tipoPeca, key) === false
}

/** Nome sugerido ao salvar modelo. */
export function nomeSugeridoModelo(tipoPeca: string): string {
  ensureBuilt()
  for (const g of GRUPOS_AGENTES) {
    const a = g.agentes.find(x => x.key === tipoPeca)
    if (a) return `${a.nome} – padrão do escritório`
  }
  return 'Peça – padrão do escritório'
}

export function todosTiposPeca(): string[] {
  ensureBuilt()
  return [...META_POR_TIPO.keys()]
}
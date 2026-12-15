/**
 * Esquema dos campos do formulário Seguro-Defeso para a tool do chat:
 * rótulos, opções/exemplos e JSON Schema Anthropic (sem PII).
 */

import { z } from 'zod'
import {
  limparValorLinhaUnicaSd,
  sanitizarCamposLinhaUnicaSd,
  valorPatchParaString,
} from '@/lib/seguro-defeso/normalizar-campos-chat'

export type CampoFormularioSdMeta = {
  key: string
  /** Rótulo do formulário (UI) — nunca nome interno. */
  label: string
  /** Opções válidas (select) ou exemplos sugeridos (texto livre). */
  opcoes?: string[]
  /** Descrição curta para a tool. */
  descricao?: string
  /** Tipo no JSON Schema Anthropic. */
  tipo?: 'string' | 'entrevista' | 'teses'
  /** Modelo de preenchimento do formulário. */
  salvavelEmModelo?: false | 'texto' | 'marcacao'
}

/** Metadados alinhados ao FormularioSeguroDefeso (rótulos da UI). */
export const CAMPOS_FORMULARIO_SD: CampoFormularioSdMeta[] = [
  { key: 'nome', label: 'Nome' },
  { key: 'nacionalidade', label: 'Nacionalidade' },
  { key: 'estado_civil', label: 'Estado civil' },
  { key: 'profissao', label: 'Profissão' },
  { key: 'nascido_a', label: 'Gênero', opcoes: ['nascido', 'nascida'] },
  { key: 'nascimento', label: 'Nascimento', descricao: 'DD/MM/AAAA' },
  { key: 'rg', label: 'RG' },
  { key: 'cpf', label: 'CPF' },
  { key: 'endereco_completo', label: 'Endereço completo' },
  { key: 'subsecao_judiciaria', label: 'Subseção judiciária/UF' },
  { key: 'protocolo', label: 'Protocolo' },
  { key: 'der', label: 'DER', descricao: 'DD/MM/AAAA' },
  { key: 'houve_recurso', label: 'Houve recurso', opcoes: ['sim', 'não'] },
  { key: 'numero_recurso', label: 'Nº do recurso' },
  { key: 'data_recurso', label: 'Data do recurso', descricao: 'DD/MM/AAAA' },
  {
    key: 'data_decisao_recursal',
    label: 'Data da decisão recursal',
    descricao: 'DD/MM/AAAA',
  },
  {
    key: 'data_indeferimento',
    label: 'Data do indeferimento',
    descricao: 'DD/MM/AAAA',
  },
  {
    key: 'data_extrato_portal',
    label: 'Data do extrato do Portal',
    descricao: 'DD/MM/AAAA',
  },
  {
    key: 'periodos_beneficios_anteriores',
    label: 'Benefícios anteriores',
    opcoes: ['nenhum'],
    descricao: 'Períodos ou "nenhum"',
  },
  { key: 'colonia', label: 'Colônia' },
  { key: 'numero_rgp', label: 'Nº do RGP' },
  { key: 'municipio_comunidade', label: 'Município/comunidade' },
  {
    key: 'variante_33',
    label: 'Território (variante 3.3)',
    opcoes: ['A', 'B'],
  },
  {
    key: 'variante_34',
    label: 'Vínculos (variante 3.4)',
    opcoes: ['A', 'B'],
  },
  {
    key: 'tem_notificacao_orcamentaria',
    label: 'Notificação orçamentária',
    opcoes: ['sim', 'não'],
  },
  {
    key: 'percentual_honorarios',
    label: 'Percentual de honorários',
    opcoes: ['30'],
  },
  {
    key: 'entrevista_integral',
    label: 'Entrevista',
    tipo: 'entrevista',
    descricao: 'Texto literal ou lista {pergunta,resposta}',
  },
  {
    key: 'teses_individualizadas',
    label: 'Teses individualizadas',
    tipo: 'teses',
    descricao:
      'Array de strings (uma tese por item), sem rótulo "Tese 1:". Texto puro.',
  },
  {
    key: 'sintese_respostas_favoraveis',
    label: 'Síntese das respostas favoráveis',
    descricao: 'Obrigatório — respostas favoráveis da entrevista (não confundir com síntese dos indeferimentos).',
  },
  {
    key: 'perfil_escolaridade',
    label: 'Escolaridade',
    opcoes: [
      'ensino fundamental incompleto',
      'ensino fundamental completo',
      'ensino médio incompleto',
      'ensino médio completo',
      'analfabetismo',
      'analfabetismo funcional',
    ],
  },
  {
    key: 'poderes_procuracao',
    label: 'Poderes da procuração',
    opcoes: [
      'com cláusula ad judicia et extra',
      'ad judicia',
      'ad judicia et extra',
    ],
  },
  {
    key: 'sintese_indeferimentos',
    label: 'Síntese dos indeferimentos',
    descricao:
      'Opcional (folha de rosto). Se vazio, o sistema preenche a partir da data do indeferimento. NÃO confundir com «síntese das respostas favoráveis». NÃO alarmar se ausente.',
  },
  {
    key: 'perfil_compreensao',
    label: 'Perfil de compreensão',
    opcoes: ['sim', 'não'],
  },
  {
    key: 'folha_rosto_posicao',
    label: 'Folha de rosto',
    opcoes: ['capa', 'separada'],
    descricao:
      'capa = na primeira página da petição; separada = arquivo à parte (padrão)',
  },
]

const META_POR_CHAVE = new Map(
  CAMPOS_FORMULARIO_SD.map((c) => [c.key, c] as const),
)

export function labelCampoFormularioSd(campo: string): string {
  const meta = META_POR_CHAVE.get(campo)
  if (meta) return meta.label
  return campo.replace(/_/g, ' ')
}

export function opcoesCampoFormularioSd(campo: string): string[] {
  return META_POR_CHAVE.get(campo)?.opcoes?.slice() || []
}

/** Normaliza form_data/rascunho da tool: listas (entrevista) → texto. */
export function normalizarRecordFormDataToolSd(
  raw: unknown,
): Record<string, string | number | boolean | null> | null {
  if (raw == null) return null
  if (typeof raw !== 'object' || Array.isArray(raw)) return null
  const out: Record<string, string | number | boolean | null> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v == null) {
      out[k] = null
      continue
    }
    if (typeof v === 'string') {
      out[k] = limparValorLinhaUnicaSd(k, v)
      continue
    }
    if (typeof v === 'number' || typeof v === 'boolean') {
      out[k] = v
      continue
    }
    const s = valorPatchParaString(v)
    out[k] = typeof s === 'string' ? limparValorLinhaUnicaSd(k, s) : s
  }
  const asStrings: Record<string, string> = {}
  for (const [k, v] of Object.entries(out)) {
    if (typeof v === 'string') asStrings[k] = v
  }
  const { form: limpo } = sanitizarCamposLinhaUnicaSd(asStrings)
  for (const [k, v] of Object.entries(limpo)) {
    out[k] = v
  }
  return out
}

const valorCampoAposNorm = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
])

const recordFormDataSd = z.preprocess(
  (raw) => normalizarRecordFormDataToolSd(raw) ?? raw,
  z.record(z.string(), valorCampoAposNorm).optional().nullable(),
)

export const schemaGerarPeticaoSeguroDefeso = z.object({
  form_data: recordFormDataSd.describe(
    'Campos do formulário Seguro-Defeso (snake_case). entrevista_integral: texto ou lista {pergunta,resposta}. teses_individualizadas: array de strings (uma tese por item, sem "Tese N:"). escolaridade→perfil_escolaridade; poderes→poderes_procuracao; beneficios_anteriores→periodos_beneficios_anteriores (só períodos AAAA/AAAA; parcelas em numero_parcelas_ciclo_anterior; "nenhum" se primeiro pedido). Datas DD/MM/AAAA; sim/não. Não inventar valores.',
  ),
  rascunho: recordFormDataSd.describe(
    'Rascunho já extraído nesta conversa (mesclar com form_data).',
  ),
  cliente_id: z.string().optional().nullable(),
  cliente_nome: z.string().optional().nullable(),
})

export type InputGerarPeticaoSeguroDefesoSchema = z.infer<
  typeof schemaGerarPeticaoSeguroDefeso
>

function propriedadeJsonCampo(c: CampoFormularioSdMeta): Record<string, unknown> {
  if (c.tipo === 'entrevista') {
    return {
      description: c.descricao || c.label,
      anyOf: [
        { type: 'string' },
        {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              pergunta: { type: 'string' },
              resposta: { type: 'string' },
            },
          },
        },
      ],
    }
  }
  if (c.tipo === 'teses') {
    return {
      description: c.descricao || c.label,
      anyOf: [
        { type: 'string' },
        {
          type: 'array',
          items: { type: 'string' },
          description: 'Uma tese por item, sem prefixo "Tese N:"',
        },
      ],
    }
  }
  const descParts = [c.label, c.descricao].filter(Boolean)
  if (c.opcoes?.length) {
    descParts.push(`opções/exemplos: ${c.opcoes.join(' | ')}`)
  }
  const prop: Record<string, unknown> = {
    type: 'string',
    description: descParts.join(' — '),
  }
  // Enum só para conjuntos fechados (sim/não, A/B, nascido/nascida).
  const enumFechado =
    c.opcoes &&
    c.opcoes.length > 0 &&
    c.opcoes.length <= 3 &&
    c.opcoes.every((o) =>
      /^(sim|não|nao|nascido|nascida|A|B|30)$/i.test(o),
    )
  if (enumFechado) {
    prop.enum = c.opcoes
  }
  return prop
}

/** JSON Schema Anthropic derivado do esquema do formulário. */
export function inputSchemaAnthropicSeguroDefeso(): Record<string, unknown> {
  const propertiesForm: Record<string, unknown> = {}
  for (const c of CAMPOS_FORMULARIO_SD) {
    propertiesForm[c.key] = propriedadeJsonCampo(c)
  }
  return {
    type: 'object',
    properties: {
      form_data: {
        type: 'object',
        description:
          'Campos snake_case do formulário. Entrevista pode ser texto ou lista {pergunta,resposta}.',
        properties: propertiesForm,
        additionalProperties: { type: ['string', 'number', 'boolean', 'null'] },
      },
      rascunho: {
        type: 'object',
        description: 'Rascunho desta conversa',
        additionalProperties: { type: ['string', 'number', 'boolean', 'null'] },
      },
      cliente_id: { type: ['string', 'null'] },
      cliente_nome: { type: ['string', 'null'] },
    },
    additionalProperties: false,
  }
}

export type ProblemaValidacaoCampo = {
  path: string
  label: string
  mensagem: string
}

/** Traduz issues Zod em rótulos do formulário (sem valores). */
export function problemasValidacaoSeguroDefeso(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string; code?: string }>,
): ProblemaValidacaoCampo[] {
  return issues.map((issue) => {
    const parts = issue.path.map(String)
    const path = parts.join('.') || '(raiz)'
    const campo =
      parts[0] === 'form_data' || parts[0] === 'rascunho'
        ? parts[1] || parts[0]
        : parts[0] || ''
    const label = campo ? labelCampoFormularioSd(campo) : 'Dados'
    let mensagem = issue.message
    if (/invalid input/i.test(mensagem) || mensagem === 'Invalid input') {
      if (campo === 'entrevista_integral') {
        mensagem = 'esperado texto'
      } else if (campo) {
        mensagem = 'obrigatório ou formato inválido'
      } else {
        mensagem = 'formato inválido'
      }
    }
    return { path, label, mensagem }
  })
}

export function mensagemClienteValidacaoSd(
  problemas: ProblemaValidacaoCampo[],
): string {
  if (!problemas.length) return 'Dados inválidos.'
  const itens = problemas.map((p) => `${p.label} (${p.mensagem})`)
  return `Faltam ou estão inválidos: ${itens.join(', ')}`
}

/**
 * Esquema dos campos SM para a tool do chat (derivado do formulário).
 */

import { z } from 'zod'

export type CampoFormularioSmMeta = {
  key: string
  label: string
  opcoes?: string[]
  descricao?: string
}

export const CAMPOS_FORMULARIO_SM: CampoFormularioSmMeta[] = [
  {
    key: 'agente',
    label: 'Tipo de peca',
    opcoes: [
      'salario-maternidade-rural',
      'salario-maternidade-ci',
      'salario-maternidade-facultativa',
      'salario-maternidade-clt',
    ],
  },
  { key: 'nome', label: 'Nome da parte autora' },
  { key: 'cpf', label: 'CPF' },
  { key: 'data_nascimento', label: 'Data de nascimento', descricao: 'DD/MM/AAAA' },
  {
    key: 'sexo_parte_autora',
    label: 'Sexo da parte autora',
    opcoes: ['feminino', 'masculino'],
  },
  { key: 'estado_civil', label: 'Estado civil' },
  {
    key: 'atividade_segurado_especial',
    label: 'Atividade do segurado especial',
    opcoes: ['agricultor', 'pescador'],
    descricao: 'Agricultor(a) ou Pescador(a) artesanal — chips no chat',
  },
  { key: 'profissao', label: 'Profissao / atividade' },
  { key: 'nome_crianca', label: 'Nome da crianca' },
  {
    key: 'data_nascimento_crianca',
    label: 'Nascimento da crianca',
    descricao: 'DD/MM/AAAA',
  },
  {
    key: 'sexo_crianca',
    label: 'Sexo da crianca',
    opcoes: ['feminino', 'masculino'],
  },
  { key: 'nb', label: 'NB' },
  {
    key: 'data_requerimento',
    label: 'Data do requerimento',
    descricao: 'DD/MM/AAAA',
  },
  {
    key: 'data_indeferimento',
    label: 'Data do indeferimento',
    descricao: 'DD/MM/AAAA',
  },
  { key: 'motivo_inss', label: 'Motivo do indeferimento' },
  { key: 'periodo_segurado', label: 'Periodo de atividade rural' },
  { key: 'afastamento_gestacao', label: 'Afastamento na gestacao' },
  {
    key: 'trabalho_fora_atividade_rural',
    label: 'Trabalho fora da atividade rural',
  },
  { key: 'forma_exercicio', label: 'Forma de trabalho' },
  { key: 'protocolo_recurso', label: 'Protocolo do recurso' },
  { key: 'data_recurso', label: 'Data do recurso', descricao: 'DD/MM/AAAA' },
  {
    key: 'houve_recurso',
    label: 'Houve recurso',
    opcoes: ['sim', 'nao'],
  },
  {
    key: 'folha_rosto_posicao',
    label: 'Folha de rosto',
    opcoes: ['capa', 'separada'],
  },
]

const META = new Map(CAMPOS_FORMULARIO_SM.map((c) => [c.key, c] as const))

export function labelCampoFormularioSm(campo: string): string {
  return META.get(campo)?.label || campo.replace(/_/g, ' ')
}

export function opcoesCampoFormularioSm(campo: string): string[] {
  return META.get(campo)?.opcoes?.slice() || []
}

export const schemaGerarPeticaoSalarioMaternidade = z.object({
  agente: z
    .string()
    .optional()
    .nullable()
    .describe('Chave: salario-maternidade-rural | ci | facultativa | clt'),
  form_data: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))
    .optional()
    .nullable(),
  rascunho: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))
    .optional()
    .nullable(),
  cliente_id: z.string().optional().nullable(),
  cliente_nome: z.string().optional().nullable(),
  fatos: z.string().optional().nullable(),
})

export type InputGerarPeticaoSalarioMaternidadeSchema = z.infer<
  typeof schemaGerarPeticaoSalarioMaternidade
>

export function inputSchemaAnthropicSalarioMaternidade(): Record<
  string,
  unknown
> {
  const propertiesForm: Record<string, unknown> = {}
  for (const c of CAMPOS_FORMULARIO_SM) {
    const desc = [c.label, c.descricao].filter(Boolean).join(' — ')
    const prop: Record<string, unknown> = {
      type: 'string',
      description: desc,
    }
    if (c.opcoes && c.opcoes.length > 0 && c.opcoes.length <= 6) {
      prop.enum = c.opcoes
    }
    propertiesForm[c.key] = prop
  }
  return {
    type: 'object',
    properties: {
      agente: {
        type: ['string', 'null'],
        description: 'Chave do agente SM',
      },
      form_data: {
        type: 'object',
        properties: propertiesForm,
        additionalProperties: {
          type: ['string', 'number', 'boolean', 'null'],
        },
      },
      rascunho: {
        type: 'object',
        additionalProperties: {
          type: ['string', 'number', 'boolean', 'null'],
        },
      },
      cliente_id: { type: ['string', 'null'] },
      cliente_nome: { type: ['string', 'null'] },
      fatos: { type: ['string', 'null'] },
    },
    additionalProperties: false,
  }
}

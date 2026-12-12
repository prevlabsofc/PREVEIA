/**
 * Extração (MODELO_AUX / Haiku): dados do cliente + resumos dos anexos → JSON.
 * Dados sensíveis viram campos estruturados; a redação usará placeholders.
 */

import Anthropic from '@anthropic-ai/sdk'
import { MODELO_AUX } from '@/lib/ia/modelos'
import { headersCacheEstendido } from '@/lib/ia/cache'
import { usageDeRespostaAnthropic } from '@/lib/ia/usage'
import type { ExtracaoPeticao } from './tipos'

const SYSTEM_EXTRACAO = `Você extrai dados estruturados de processos previdenciários brasileiros.
Responda APENAS com JSON válido (sem markdown) no formato:
{
  "cliente": {
    "nome": string|null,
    "cpf": string|null,
    "nb": string|null,
    "endereco": string|null,
    "der": string|null,
    "dib": string|null,
    "data_nascimento": string|null,
    "estado_civil": string|null,
    "profissao": string|null,
    "nacionalidade": string|null,
    "rg": string|null,
    "sexo": string|null,
    "beneficio": string|null,
    "motivo_indeferimento": string|null,
    "valor_causa": string|null,
    "extras": {}
  },
  "anexos": [{ "titulo": string, "resumo": string, "tipo": string|null }],
  "fatosBrutos": ["fato objetivo 1", "..."]
}
Não invente fatos. Se não estiver nos dados, use null ou omita.
Temperatura conceitual: baixa — só extração.`

function parseExtracao(raw: string): ExtracaoPeticao {
  const limpo = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
  try {
    const obj = JSON.parse(limpo) as Partial<ExtracaoPeticao>
    return {
      cliente: (obj.cliente && typeof obj.cliente === 'object'
        ? obj.cliente
        : {}) as ExtracaoPeticao['cliente'],
      anexos: Array.isArray(obj.anexos)
        ? obj.anexos.map((a) => ({
            titulo: String(a?.titulo || ''),
            resumo: String(a?.resumo || ''),
            tipo: a?.tipo != null ? String(a.tipo) : null,
          }))
        : [],
      fatosBrutos: Array.isArray(obj.fatosBrutos)
        ? obj.fatosBrutos.map((f) => String(f || '').trim()).filter(Boolean)
        : [],
    }
  } catch {
    return { cliente: {}, anexos: [], fatosBrutos: [] }
  }
}

export async function extrairDadosPeticao(opts: {
  anthropic: Anthropic
  formJson: string
  resumosAnexos?: string
}): Promise<{
  extracao: ExtracaoPeticao
  usage: ReturnType<typeof usageDeRespostaAnthropic>
}> {
  const user = [
    'DADOS DO FORMULÁRIO / CASO:',
    opts.formJson,
    opts.resumosAnexos
      ? `\nRESUMOS DE ANEXOS:\n${opts.resumosAnexos}`
      : '',
  ]
    .filter(Boolean)
    .join('\n')

  const result = await opts.anthropic.messages.create(
    {
      model: MODELO_AUX,
      max_tokens: 2000,
      temperature: 0,
      system: SYSTEM_EXTRACAO,
      messages: [{ role: 'user', content: user }],
    },
    { headers: headersCacheEstendido() },
  )

  const raw =
    result.content
      .filter((b) => b.type === 'text')
      .map((b) => ('text' in b ? b.text : ''))
      .join('') || ''

  return {
    extracao: parseExtracao(raw),
    usage: usageDeRespostaAnthropic(result.usage),
  }
}

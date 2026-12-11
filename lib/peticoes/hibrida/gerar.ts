/**
 * Geração híbrida SM rural: blocos fixos + IA só em fatos/argumentação/ajustes pedidos.
 */

import Anthropic from '@anthropic-ai/sdk'
import { MODELO_PRINCIPAL } from '@/lib/ia/models'
import { blocoCacheavel, headersCacheEstendido } from '@/lib/ia/cache'
import {
  montarPeticaoHibrida,
  RESUMO_BLOCOS_FIXOS_PARA_IA,
  type BlocosIaHibrida,
} from '@/lib/peticoes/hibrida/blocos-sm-rural'
import type { GeracaoTiming } from '@/lib/gerar-documento-claude'

const SYSTEM_HIBRIDA = `Você redige PARTES de uma petição de salário-maternidade rural (segurada especial).
${RESUMO_BLOCOS_FIXOS_PARA_IA}

Responda APENAS com JSON válido (sem markdown):
{
  "sinteseFatos": "texto completo da seção de fatos/quadro fático",
  "argumentacao": "argumentação aplicada aos fatos (sem repetir fundamentação genérica já fixa)",
  "ajustesPedidos": "complementos aos pedidos padrão (NB, datas, valor da causa, etc.)",
  "ajustesBlocosFixos": [{"bloco":"nome","texto":"...","motivo":"por que o caso foge do padrão"}]
}
ajustesBlocosFixos é opcional — só se o caso exigir complementar bloco fixo.`

function parseIa(raw: string): BlocosIaHibrida {
  const limpo = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
  try {
    const obj = JSON.parse(limpo) as Partial<BlocosIaHibrida>
    return {
      sinteseFatos: String(obj.sinteseFatos || '').trim() || '(fatos não gerados)',
      argumentacao: String(obj.argumentacao || '').trim() || '(argumentação não gerada)',
      ajustesPedidos: String(obj.ajustesPedidos || '').trim(),
      ajustesBlocosFixos: Array.isArray(obj.ajustesBlocosFixos)
        ? obj.ajustesBlocosFixos.map((a) => ({
            bloco: String(a.bloco || ''),
            texto: String(a.texto || ''),
            motivo: String(a.motivo || ''),
          }))
        : undefined,
    }
  } catch {
    return {
      sinteseFatos: limpo.slice(0, 8000) || '(fatos)',
      argumentacao: '',
      ajustesPedidos: '',
    }
  }
}

export async function gerarPeticaoHibridaSmRural(
  anthropic: Anthropic,
  vars: Record<string, string>,
  formDataJson: string,
  onDelta?: (text: string) => void,
): Promise<{ text: string; timing: GeracaoTiming; ia: BlocosIaHibrida }> {
  const t0 = Date.now()
  const stream = anthropic.messages.stream(
    {
      model: MODELO_PRINCIPAL,
      max_tokens: 8000,
      system: [blocoCacheavel(SYSTEM_HIBRIDA)],
      messages: [
        {
          role: 'user',
          content: `DADOS DO CASO:\n${formDataJson}\n\nVARIÁVEIS JÁ PREENCHIDAS NOS BLOCOS FIXOS:\n${JSON.stringify(vars)}\n\nGere o JSON das partes IA agora.`,
        },
      ],
    },
    { headers: headersCacheEstendido() },
  )

  let raw = ''
  stream.on('text', (d: string) => {
    raw += d
  })
  const final = await stream.finalMessage()
  if (!raw && Array.isArray(final.content)) {
    raw = final.content
      .filter((b) => b.type === 'text')
      .map((b) => ('text' in b ? b.text : ''))
      .join('')
  }

  const ia = parseIa(raw)
  const text = montarPeticaoHibrida({ vars, ia })
  // Emite o texto montado de uma vez (preview)
  onDelta?.(text)

  const usage = final.usage as {
    input_tokens?: number
    output_tokens?: number
    cache_creation_input_tokens?: number
    cache_read_input_tokens?: number
  }

  return {
    text,
    ia,
    timing: {
      ttftMs: null,
      totalIaMs: Date.now() - t0,
      inputTokens: usage?.input_tokens ?? 0,
      outputTokens: usage?.output_tokens ?? 0,
      cacheCreationTokens: usage?.cache_creation_input_tokens ?? 0,
      cacheReadTokens: usage?.cache_read_input_tokens ?? 0,
      continuacoes: 0,
    },
  }
}

export function varsHibridaDeForm(
  form: Record<string, unknown>,
  adv: Record<string, unknown> | null,
): Record<string, string> {
  const s = (...keys: string[]) => {
    for (const k of keys) {
      const v = form[k]
      if (v != null && String(v).trim()) return String(v).trim()
    }
    return ''
  }
  const hoje = new Date().toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const cidade = String(adv?.cidade || adv?.city || '')
  const uf = String(adv?.oab_uf || adv?.estado || '')
  return {
    subsecao: s('subsecao_judiciaria', 'subsecao') || `${s('autor_municipio', 'municipio', 'cidade')}/${s('autor_uf', 'uf', 'estado')}`,
    nome_autor: s('nome', 'nome_completo', 'name'),
    nacionalidade: s('nacionalidade') || 'brasileira',
    estado_civil: s('estado_civil', 'estadoCivil') || 'estado civil não informado',
    profissao: s('profissao', 'profession') || 'trabalhadora rural',
    cpf: s('cpf'),
    endereco_completo: s('endereco') || `${s('autor_logradouro', 'logradouro')}, ${s('autor_municipio', 'municipio')}/${s('autor_uf', 'uf')}`,
    endereco_escritorio: String(adv?.endereco || adv?.office_address || ''),
    local_data: `${cidade && uf ? `${cidade}/${uf}` : uf || '[Local]'}, ${hoje}`,
    nome_advogado: String(adv?.name || ''),
    oab_uf: String(adv?.oab_uf || ''),
    oab_numero: String(adv?.oab_number || ''),
  }
}

/**
 * Detecção de variáveis em petição modelo via Claude.
 * Identifica dados que mudam entre clientes (nome, CPF, NB, datas, juízo…).
 */

import Anthropic from '@anthropic-ai/sdk'
import { MODELO_RAPIDO } from '@/lib/ia/models'
import type { VariavelModeloPessoal } from './tipos'
import { VARIATEIS_MODELO } from '@/lib/modelos/variaveis'

const CANONICAS = VARIATEIS_MODELO.map((v) => v.chave).join(', ')

export const PROMPT_DETECTAR_VARIAVEIS = `Você analisa uma petição jurídica brasileira usada como MODELO do advogado.
Sua tarefa: listar TODOS os trechos que são DADOS VARIÁVEIS (mudam de cliente para cliente / processo para processo).

Inclua tipicamente: nome da parte, CPF, RG, endereço, datas (nascimento, parto, requerimento, indeferimento), NB, valores, benefício, juízo/vara/comarca, município, nome da criança, nome do advogado/OAB se personalizados no texto, número de processo.

NÃO marque: fundamentos legais genéricos (artigos de lei), jurisprudência citada, estrutura da peça, pedidos padronizados sem dados numéricos pessoais.

Responda APENAS com JSON válido (sem markdown):
{
  "variaveis": [
    {
      "chave": "snake_case_sem_acento",
      "rotulo": "rótulo amigável em PT-BR",
      "valor_exemplo": "texto EXATO como aparece no documento (copie literalmente)",
      "origem": "cliente|processo|advogado|manual",
      "mapa_canonico": "chave do catálogo canônico se houver, senão null"
    }
  ]
}

Catálogo canônico (use mapa_canonico quando couber): ${CANONICAS}

Regras:
- valor_exemplo DEVE ser substring literal do texto enviado (para substituição fiel).
- Prefira chaves CURTAS LGPD quando couber: nome, cpf, nb, endereco, der, valor_causa, comarca, vara, data_nascimento.
- Alternativas longas (cliente_nome, cliente_cpf…) só se ambíguo.
- Se o mesmo dado aparecer várias vezes com o mesmo texto, liste UMA vez.
- Máximo 40 variáveis.
- Português BR.`

function parseJson(raw: string): Record<string, unknown> | null {
  const limpo = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '')
  try {
    return JSON.parse(limpo) as Record<string, unknown>
  } catch {
    const m = limpo.match(/\{[\s\S]*\}/)
    if (!m) return null
    try {
      return JSON.parse(m[0]) as Record<string, unknown>
    } catch {
      return null
    }
  }
}

function slugChave(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'campo'
}

function normalizarLista(raw: unknown, textoFonte: string): VariavelModeloPessoal[] {
  if (!Array.isArray(raw)) return []
  const vistos = new Set<string>()
  const out: VariavelModeloPessoal[] = []

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const o = item as Record<string, unknown>
    let chave = slugChave(String(o.chave || o.rotulo || 'campo'))
    const valor = String(o.valor_exemplo || '').trim()
    if (valor.length < 2) continue
    // Só aceita se o trecho existir no texto (tolerando espaços)
    if (!textoFonte.includes(valor) && !textoFonte.replace(/\s+/g, ' ').includes(valor.replace(/\s+/g, ' '))) {
      continue
    }
    let unique = chave
    let n = 2
    while (vistos.has(unique)) {
      unique = `${chave}_${n++}`
    }
    vistos.add(unique)
    out.push({
      chave: unique,
      rotulo: String(o.rotulo || unique).trim() || unique,
      valor_exemplo: valor,
      origem: String(o.origem || 'manual'),
      mapa_canonico: o.mapa_canonico ? String(o.mapa_canonico) : null,
    })
    if (out.length >= 40) break
  }
  return out
}

/** Heurística sem IA — CPF, datas, NB — fallback se a API falhar. */
export function detectarVariaveisHeuristica(texto: string): VariavelModeloPessoal[] {
  const out: VariavelModeloPessoal[] = []
  const add = (chave: string, rotulo: string, valor: string, origem: string, mapa?: string) => {
    if (!valor || out.some((v) => v.valor_exemplo === valor)) return
    out.push({ chave, rotulo, valor_exemplo: valor, origem, mapa_canonico: mapa || null })
  }

  const cpfs = texto.match(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g) || []
  cpfs.slice(0, 3).forEach((v, i) =>
    add(i === 0 ? 'cliente_cpf' : `cpf_${i + 1}`, i === 0 ? 'CPF do cliente' : `CPF ${i + 1}`, v, 'cliente', 'cpf_cliente'),
  )

  const nbs = texto.match(/\bNB[:\s]*(\d{7,15})\b/gi) || []
  nbs.slice(0, 2).forEach((m, i) => {
    const num = m.replace(/\D/g, '')
    add(i === 0 ? 'nb' : `nb_${i + 1}`, 'NB', num.length >= 7 ? (m.match(/\d{7,15}/)?.[0] || num) : m, 'processo')
  })

  const datas = texto.match(/\b\d{1,2}\/\d{1,2}\/\d{4}\b/g) || []
  datas.slice(0, 8).forEach((v, i) =>
    add(`data_${i + 1}`, `Data ${i + 1}`, v, 'processo'),
  )

  const valores = texto.match(/R\$\s*[\d.]+(?:,\d{2})?/g) || []
  valores.slice(0, 4).forEach((v, i) =>
    add(i === 0 ? 'valor_causa' : `valor_${i + 1}`, i === 0 ? 'Valor da causa' : `Valor ${i + 1}`, v, 'processo', 'valor_causa'),
  )

  return out
}

export async function detectarVariaveisComIa(texto: string): Promise<VariavelModeloPessoal[]> {
  const clip = texto.slice(0, 28000)
  if (!process.env.ANTHROPIC_API_KEY) {
    return detectarVariaveisHeuristica(clip)
  }

  try {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
    const res = await anthropic.messages.create({
      model: MODELO_RAPIDO,
      max_tokens: 2500,
      temperature: 0,
      messages: [
        {
          role: 'user',
          content: `${PROMPT_DETECTAR_VARIAVEIS}\n\n--- TEXTO DO MODELO ---\n${clip}`,
        },
      ],
    })
    const raw = res.content
      .filter((b) => b.type === 'text')
      .map((b) => (b as { type: 'text'; text: string }).text)
      .join('\n')
    const json = parseJson(raw)
    const lista = normalizarLista(json?.variaveis, clip)
    if (lista.length) return lista
    return detectarVariaveisHeuristica(clip)
  } catch {
    return detectarVariaveisHeuristica(clip)
  }
}

/** Aplica renomeações confirmadas pelo advogado (chave/rótulo). */
export function aplicarConfirmacaoVariaveis(
  detectadas: VariavelModeloPessoal[],
  confirmadas: VariavelModeloPessoal[],
): VariavelModeloPessoal[] {
  if (!confirmadas?.length) return detectadas
  return confirmadas
    .map((c) => {
      const base = detectadas.find(
        (d) => d.chave === c.chave || d.valor_exemplo === c.valor_exemplo,
      )
      return {
        ...base,
        ...c,
        chave: slugChave(c.chave || base?.chave || 'campo'),
        valor_exemplo: c.valor_exemplo || base?.valor_exemplo || '',
        rotulo: c.rotulo || base?.rotulo || c.chave,
      }
    })
    .filter((v) => (v.valor_exemplo || '').length >= 2)
}

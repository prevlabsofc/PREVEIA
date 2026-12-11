/**
 * Prompt e parsing da revisão jurídica/linguística do modelo pessoal.
 * Server-only (não importar em Client Components).
 */

import { randomUUID } from 'crypto'
import {
  MSG_REVISAO_SEM_PROBLEMAS,
  type GravidadeRevisaoModelo,
  type ItemRevisaoModelo,
  type ResultadoRevisaoModelo,
} from './revisao-tipos'

export const PROMPT_REVISAO_MODELO = `Você é revisor jurídico sênior de petições previdenciárias e cíveis no Brasil (Marple).
Revise o MODELO de peça abaixo ANTES de o advogado salvá-lo/cloná-lo.

Responda APENAS com JSON válido (sem markdown), neste formato:
{
  "itens": [
    {
      "gravidade": "erro" | "atencao" | "forma",
      "trecho": "trecho literal curto do modelo (copie do texto)",
      "problema": "o que está errado em UMA frase",
      "sugestao": "texto pronto para substituir o trecho (ou o trecho corrigido)",
      "motivo": "motivo curto",
      "incerto": false
    }
  ]
}

Classificação de gravidade:
- "erro" (vermelho): pode prejudicar a peça. Exemplos: artigo de lei revogado ou número errado; base legal desatualizada pós-Reforma da Previdência (EC 103/2019); prazo ou carência errados; pedido incompatível com o benefício; competência/juízo errado (JEF x Justiça Estadual); qualificação da parte incompleta (CPC art. 319); falta de pedido de justiça gratuita; valor da causa ausente; contradição entre fatos e pedidos.
- "atencao" (amarelo): jurisprudência sem fonte ou que pode estar superada; súmula citada sem número; dado de outro cliente esquecido no modelo; data antiga fixa no texto; campo que deveria variar mas está fixo; tese jurídica duvidosa.
- "forma" (cinza): erros de português, digitação, concordância; numeração de itens pulada; formatação inconsistente.

Regras obrigatórias:
1. NÃO invente problemas. Se não encontrar nada relevante, retorne {"itens":[]}.
2. Quando NÃO tiver certeza (tese jurídica, entendimento de tribunal, se súmula foi cancelada), use gravidade "atencao", incerto=true, comece o problema com "Atenção — confira:" e explique a dúvida SEM afirmar que está errado.
3. "trecho" deve ser cópia fiel (ou quase) do texto analisado, para permitir substituição.
4. "sugestao" deve ser texto pronto utilizável (não meta-instrução).
5. Máximo 20 itens; priorize erros, depois atenção, depois forma.
6. Português brasileiro. Não corrija sozinho — só aponte.`

function extrairJsonBruto(texto: string): unknown | null {
  const limpo = texto.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '')
  try {
    return JSON.parse(limpo)
  } catch {
    /* fallthrough */
  }
  const m = limpo.match(/\{[\s\S]*\}/)
  if (!m) return null
  try {
    return JSON.parse(m[0].replace(/[\x00-\x1F\x7F]/g, ' '))
  } catch {
    return null
  }
}

function normalizarGravidade(raw: unknown): GravidadeRevisaoModelo {
  const s = String(raw || '').toLowerCase().trim()
  if (s === 'erro' || s === 'error' || s === 'critico' || s === 'crítico') return 'erro'
  if (s === 'forma' || s === 'form' || s === 'estilo' || s === 'portugues' || s === 'português') {
    return 'forma'
  }
  return 'atencao'
}

export function parseRespostaRevisaoModelo(textoIa: string): ResultadoRevisaoModelo {
  const bruto = extrairJsonBruto(textoIa)
  const itensRaw =
    bruto && typeof bruto === 'object' && Array.isArray((bruto as { itens?: unknown }).itens)
      ? ((bruto as { itens: unknown[] }).itens)
      : []

  const itens: ItemRevisaoModelo[] = []
  for (let i = 0; i < itensRaw.length && itens.length < 20; i++) {
    const row = itensRaw[i]
    if (!row || typeof row !== 'object') continue
    const o = row as Record<string, unknown>
    const problema = String(o.problema || o.mensagem || '').trim()
    if (!problema) continue
    let incerto = Boolean(o.incerto)
    let gravidade = normalizarGravidade(o.gravidade)
    const problemaNorm = problema.toLowerCase().startsWith('atenção — confira')
      || problema.toLowerCase().startsWith('atencao — confira')
      || problema.toLowerCase().startsWith('atenção - confira')
      ? problema
      : problema

    if (incerto && gravidade === 'erro') gravidade = 'atencao'
    if (
      !incerto &&
      (problemaNorm.toLowerCase().includes('atenção — confira') ||
        problemaNorm.toLowerCase().includes('atencao — confira') ||
        problemaNorm.toLowerCase().includes('confira:'))
    ) {
      incerto = true
      if (gravidade === 'erro') gravidade = 'atencao'
    }

    itens.push({
      id: randomUUID(),
      gravidade,
      trecho: String(o.trecho || '').trim().slice(0, 800),
      problema: (incerto && !problemaNorm.toLowerCase().startsWith('atenção')
        ? `Atenção — confira: ${problema}`
        : problema
      ).slice(0, 500),
      sugestao: String(o.sugestao || o.correcao || '').trim().slice(0, 1200),
      motivo: String(o.motivo || '').trim().slice(0, 400),
      incerto,
      status: 'pendente',
      ordem: i,
    })
  }

  // Ordena: erro → atenção → forma
  const peso = { erro: 0, atencao: 1, forma: 2 }
  itens.sort((a, b) => peso[a.gravidade] - peso[b.gravidade] || (a.ordem || 0) - (b.ordem || 0))

  const semProblemas = itens.length === 0
  return {
    revisaoId: null,
    itens,
    mensagemVazia: semProblemas ? MSG_REVISAO_SEM_PROBLEMAS : null,
    semProblemas,
  }
}

/** Aplica substituições aprovadas no texto de preview (ordem: trechos mais longos primeiro). */
export function aplicarCorrecoesNoTexto(
  texto: string,
  itens: Array<{ trecho: string; sugestao: string; status?: string }>,
): string {
  let out = texto
  const pares = itens
    .filter((i) => (i.status == null || i.status === 'corrigido' || i.status === 'pendente'))
    .map((i) => ({ de: (i.trecho || '').trim(), para: i.sugestao || '' }))
    .filter((p) => p.de.length >= 2 && p.para.length > 0 && p.de !== p.para)
    .sort((a, b) => b.de.length - a.de.length)

  for (const { de, para } of pares) {
    if (out.includes(de)) {
      out = out.split(de).join(para)
    }
  }
  return out
}

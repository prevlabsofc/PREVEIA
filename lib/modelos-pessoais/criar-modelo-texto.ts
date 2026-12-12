/**
 * Monta modelo do escritório a partir de parâmetros (chat ou formulário manual).
 * Gera texto com {{marcadores}} + DOCX no padrão do escritório — sem dados pessoais.
 */

import Anthropic from '@anthropic-ai/sdk'
import { randomUUID } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { MODELO_RAPIDO } from '@/lib/ia/models'
import { docxPadraoEscritorio } from './clonar'
import { camposAutomaticosPadrao } from './campos-automaticos'
import {
  normalizeModeloPessoal,
  uploadArquivoModelo,
} from './repositorio'
import type {
  ModeloPessoal,
  OrigemCriacaoModelo,
  RegraSecaoModelo,
  VariavelModeloPessoal,
  VisibilidadeModeloPessoal,
} from './tipos'

export type InputCriarModeloEscritorio = {
  nome?: string | null
  beneficio: string
  vara_juizo?: string | null
  teses?: string | null
  pedidos?: string | null
  estilo?: string | null
  jurisprudencia_preferida?: string | null
  clausulas_recorrentes?: string | null
  regras_secoes?: RegraSecaoModelo[] | null
  conteudo?: string | null
  visibilidade?: VisibilidadeModeloPessoal | null
}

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

function montarTemplateHeuristico(input: InputCriarModeloEscritorio): string {
  const beneficio = input.beneficio.trim()
  const juizo = (input.vara_juizo || '{{vara}}').trim()
  const teses = (input.teses || '').trim()
  const pedidos = (input.pedidos || '').trim()
  const clausulas = (input.clausulas_recorrentes || '').trim()
  const juris = (input.jurisprudencia_preferida || '').trim()
  const estilo = (input.estilo || '').trim()

  const blocoTeses = teses
    ? teses
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => (l.startsWith('-') ? l : `- ${l}`))
        .join('\n')
    : '- [Fundamentar com base jurídica vigente — a IA preenche conforme o caso]'

  const blocoPedidos = pedidos
    ? pedidos
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l, i) => ( /^\d/.test(l) ? l : `${i + 1}. ${l}`))
        .join('\n')
    : `1. A concessão do benefício {{beneficio}}\n2. O pagamento das parcelas vencidas desde a DER ({{der}})\n3. A condenação em honorários advocatícios`

  return [
    `EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A) FEDERAL DA ${juizo.toUpperCase().includes('{{') ? juizo : juizo}`,
    '',
    `{{nome}}, brasileiro(a), CPF {{cpf}}, residente e domiciliado(a) em {{endereco}}, vem, por meio de seu advogado, propor a presente AÇÃO PREVIDENCIÁRIA visando à concessão de ${beneficio}, pelos fatos e fundamentos a seguir.`,
    '',
    'I — DOS FATOS',
    '',
    '[Seção de fatos — a IA narra somente com base nos documentos e no caso; não inventar datas, NB ou valores. Use {{nb}}, {{der}} e demais campos.]',
    estilo ? `(Estilo do escritório: ${estilo})` : '',
    '',
    'II — DO DIREITO',
    '',
    blocoTeses,
    juris ? `\nJurisprudência preferida do escritório (citar se ainda vigente):\n${juris}` : '',
    '',
    'III — DOS PEDIDOS',
    '',
    'Diante do exposto, requer:',
    blocoPedidos,
    '',
    clausulas ? `IV — CLÁUSULAS / OBSERVAÇÕES RECORRENTES\n\n${clausulas}\n` : '',
    'Nestes termos,',
    'Pede deferimento.',
    '',
    '{{comarca}}, {{data_hoje}}.',
    '',
    '{{nome_advogado}}',
    'OAB {{oab}}',
  ]
    .filter((l) => l !== '')
    .join('\n')
}

async function montarTemplateComIa(
  input: InputCriarModeloEscritorio,
): Promise<{ texto: string; regras: RegraSecaoModelo[] }> {
  if (input.conteudo && input.conteudo.trim().length > 80) {
    return {
      texto: input.conteudo.trim(),
      regras: input.regras_secoes || regrasPadrao(input.beneficio),
    }
  }

  const fallback = montarTemplateHeuristico(input)
  if (!process.env.ANTHROPIC_API_KEY) {
    return { texto: fallback, regras: input.regras_secoes || regrasPadrao(input.beneficio) }
  }

  try {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
    const res = await anthropic.messages.create({
      model: MODELO_RAPIDO,
      max_tokens: 4000,
      temperature: 0.2,
      messages: [
        {
          role: 'user',
          content: `Você monta um MODELO de petição previdenciária brasileira para o escritório (NÃO uma petição preenchida).

Regras:
- Use marcadores {{nome}}, {{cpf}}, {{nb}}, {{endereco}}, {{der}}, {{valor_causa}}, {{comarca}}, {{vara}}, {{data_nascimento}}, {{beneficio}}, {{data_hoje}}, {{nome_advogado}}, {{oab}}.
- NÃO invente dados pessoais de cliente. O modelo NÃO guarda CPF/nome reais.
- Separe seções claras (fatos, direito, pedidos).
- Inclua regras_secoes: o que a IA deve e não deve escrever em cada seção.
- Português BR. Responda APENAS JSON:
{
  "conteudo": "texto completo do modelo com {{marcadores}}",
  "regras_secoes": [
    { "id": "fatos", "titulo": "Dos fatos", "deve": "...", "nao_deve": "..." }
  ]
}

Benefício: ${input.beneficio}
Vara/juízo: ${input.vara_juizo || '(a definir — use {{vara}})'}
Teses: ${input.teses || '(padrão previdenciário)'}
Pedidos: ${input.pedidos || '(padrão)'}
Estilo: ${input.estilo || '(formal, objetivo)'}
Jurisprudência preferida: ${input.jurisprudencia_preferida || '(nenhuma)'}
Cláusulas recorrentes: ${input.clausulas_recorrentes || '(nenhuma)'}`,
        },
      ],
    })
    const raw = res.content
      .filter((b) => b.type === 'text')
      .map((b) => (b.type === 'text' ? b.text : ''))
      .join('\n')
    const json = parseJson(raw)
    const texto = String(json?.conteudo || '').trim()
    const regrasRaw = Array.isArray(json?.regras_secoes) ? json.regras_secoes : []
    const regras: RegraSecaoModelo[] = regrasRaw
      .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object')
      .map((r, i) => ({
        id: String(r.id || `secao_${i + 1}`),
        titulo: String(r.titulo || `Seção ${i + 1}`),
        deve: String(r.deve || ''),
        nao_deve: String(r.nao_deve || ''),
      }))
    if (texto.length > 80) {
      return {
        texto,
        regras: regras.length ? regras : input.regras_secoes || regrasPadrao(input.beneficio),
      }
    }
  } catch {
    /* fallback */
  }
  return { texto: fallback, regras: input.regras_secoes || regrasPadrao(input.beneficio) }
}

export function regrasPadrao(beneficio: string): RegraSecaoModelo[] {
  return [
    {
      id: 'fatos',
      titulo: 'Dos fatos',
      deve: `Narrar fatos do caso concreto de ${beneficio} com base nos documentos e campos {{nb}}, {{der}}, datas.`,
      nao_deve: 'Inventar datas, NB, valores, nomes ou provas não informadas.',
    },
    {
      id: 'direito',
      titulo: 'Do direito',
      deve: 'Fundamentar com lei/jurisprudência vigente e teses do modelo.',
      nao_deve: 'Citar súmulas/temas cancelados ou lei revogada sem avisar.',
    },
    {
      id: 'pedidos',
      titulo: 'Dos pedidos',
      deve: 'Manter a estrutura de pedidos do modelo; preencher valores/datas variáveis.',
      nao_deve: 'Remover pedidos fixos do escritório nem inventar pedidos incompatíveis.',
    },
  ]
}

export function extrairVariaveisDoTexto(texto: string): VariavelModeloPessoal[] {
  const padrao = camposAutomaticosPadrao()
  const found = new Set<string>()
  const re = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(texto))) {
    found.add(m[1].toLowerCase())
  }
  const out: VariavelModeloPessoal[] = []
  for (const chave of found) {
    const base = padrao.find((p) => p.chave === chave)
    out.push(
      base || {
        chave,
        rotulo: chave.replace(/_/g, ' '),
        origem: 'manual',
        variavel: true,
      },
    )
  }
  // Garante campos LGPD mínimos mesmo se o texto ainda não os tiver
  for (const p of padrao.slice(0, 4)) {
    if (!out.some((v) => v.chave === p.chave)) out.push(p)
  }
  return out
}

export async function salvarModeloEscritorioTexto(opts: {
  supabase: SupabaseClient
  userId: string
  officeId: string | null
  input: InputCriarModeloEscritorio
  origemCriacao: OrigemCriacaoModelo
  escritorioNome?: string | null
  advogadoNome?: string | null
  oab?: string | null
  status?: 'rascunho' | 'aprovado'
}): Promise<
  | { ok: true; modelo: ModeloPessoal }
  | { ok: false; error: string }
> {
  const beneficio = String(opts.input.beneficio || '').trim()
  if (!beneficio) return { ok: false, error: 'Informe o benefício / tipo de petição.' }

  const montado = await montarTemplateComIa(opts.input)
  const nome =
    String(opts.input.nome || '').trim() ||
    `Modelo — ${beneficio}`
  const variaveis = extrairVariaveisDoTexto(montado.texto)
  // Injeta {{beneficio}} se ainda literal
  let conteudo = montado.texto.includes('{{beneficio}}')
    ? montado.texto
    : montado.texto.replace(
        new RegExp(beneficio.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'),
        '{{beneficio}}',
      )

  const templateBuf = await docxPadraoEscritorio({
    textoComMarcadores: conteudo,
    escritorioNome: opts.escritorioNome,
    advogadoNome: opts.advogadoNome,
    oab: opts.oab,
  })

  const modeloId = randomUUID()
  const basePath = `${opts.userId}/${modeloId}`
  const templatePath = `${basePath}/v1-template.docx`
  const up = await uploadArquivoModelo(
    opts.supabase,
    templatePath,
    templateBuf,
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  )
  if (up.error) return { ok: false, error: `Storage: ${up.error}` }

  const visibilidade: VisibilidadeModeloPessoal =
    opts.input.visibilidade === 'privado' ? 'privado' : 'escritorio'

  const row: Record<string, unknown> = {
    id: modeloId,
    lawyer_id: opts.userId,
    autor_id: opts.userId,
    office_id: opts.officeId,
    nome,
    titulo: nome,
    tipo: 'peticao',
    categoria: beneficio,
    beneficio,
    conteudo,
    compartilhado: visibilidade === 'escritorio',
    visibilidade,
    arquivo_original_path: null,
    arquivo_original_nome: null,
    arquivo_mime:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    arquivo_template_path: templatePath,
    preview_original: null,
    preview_clone: conteudo,
    variaveis,
    regras_secoes: montado.regras,
    origem_criacao: opts.origemCriacao,
    versao: 1,
    status: opts.status || 'aprovado',
    aviso_pdf: false,
    origem_arquivo: 'docx',
    revisao_visual_confirmada: true,
    pdf_escaneado: false,
  }

  let { data, error } = await opts.supabase
    .from('modelos_pessoais')
    .insert(row)
    .select('*')
    .single()

  if (error) {
    // Soft-fail se migration R ainda não aplicada
    const {
      regras_secoes: _r,
      beneficio: _b,
      origem_criacao: _o,
      ...legacy
    } = row
    const fb = await opts.supabase.from('modelos_pessoais').insert(legacy).select('*').single()
    if (fb.error) return { ok: false, error: fb.error.message }
    data = fb.data
    error = null
  }

  const modelo = normalizeModeloPessoal(data as Record<string, unknown>, opts.advogadoNome)
  if (!modelo) return { ok: false, error: 'Falha ao normalizar modelo salvo.' }
  return { ok: true, modelo }
}

/**
 * Resumo estruturado de anexos (1× no upload/análise).
 * Petição e chat devem usar o resumo, não o documento inteiro.
 */

import Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  CHARS_POR_PARTE_PDF,
  MODELO_AUX,
} from '@/lib/ia/modelos'
import { montarSystemComCache1h, headersCacheEstendido } from '@/lib/ia/cache'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'
import { dividirTextoEmPartes } from '@/lib/ia/tokens'
import { tryCreateAdminClient } from '@/lib/supabase/admin'

export type ResumoAnexoEstruturado = {
  tipo_documento?: string | null
  cnis_vinculos?: string[] | null
  datas?: Record<string, string | null> | null
  laudos_cid?: string[] | null
  indeferimento?: string | null
  valores?: Record<string, string | null> | null
  nb?: string | null
  partes?: string[] | null
  resumo?: string | null
  [key: string]: unknown
}

const SYSTEM_RESUMO = `Você resume documentos previdenciários/jurídicos brasileiros para uso posterior pela IA (chat e petição).
Extraia APENAS o que estiver no texto. Não invente.
Responda APENAS com JSON válido (sem markdown):
{
  "tipo_documento": "CNIS|carta INSS|laudo|petição|procuração|RG|comprovante|outro|null",
  "cnis_vinculos": ["empresa — início/fim — remuneração se houver"],
  "datas": { "nascimento": null, "requerimento": null, "indeferimento": null, "dib": null, "outras": null },
  "laudos_cid": ["CID / conclusão"],
  "indeferimento": "motivo se houver",
  "valores": { "rmi": null, "renda": null, "outros": null },
  "nb": null,
  "partes": ["Nome (papel)"],
  "resumo": "6 a 12 frases objetivas com os fatos úteis para petição/chat"
}`

function parseJson(raw: string): ResumoAnexoEstruturado | null {
  const limpo = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '')
  try {
    return JSON.parse(limpo) as ResumoAnexoEstruturado
  } catch {
    const m = limpo.match(/\{[\s\S]*\}/)
    if (!m) return null
    try {
      return JSON.parse(m[0]) as ResumoAnexoEstruturado
    } catch {
      return null
    }
  }
}

function textoDeResposta(msg: Anthropic.Message): string {
  return msg.content
    .filter((b) => b.type === 'text')
    .map((b) => ('text' in b ? b.text : ''))
    .join('')
    .trim()
}

async function resumirParte(opts: {
  anthropic: Anthropic
  texto: string
  nomeArquivo: string
  parte?: number
  totalPartes?: number
  userId?: string | null
  officeId?: string | null
}): Promise<{ estruturado: ResumoAnexoEstruturado | null; texto: string }> {
  const rotulo =
    opts.totalPartes && opts.totalPartes > 1
      ? ` (parte ${opts.parte}/${opts.totalPartes})`
      : ''
  const system = montarSystemComCache1h({ cacheable: SYSTEM_RESUMO })
  const res = await opts.anthropic.messages.create(
    {
      model: MODELO_AUX,
      max_tokens: 1200,
      system,
      messages: [
        {
          role: 'user',
          content: `ARQUIVO: ${opts.nomeArquivo}${rotulo}\n\nTEXTO:\n${opts.texto}`,
        },
      ],
    },
    { headers: headersCacheEstendido() },
  )
  void registrarIaUsage({
    userId: opts.userId ?? null,
    officeId: opts.officeId,
    acao: 'anexo',
    modelo: MODELO_AUX,
    ...usageDeRespostaAnthropic(res.usage),
    meta: { etapa: 'resumo_anexo', parte: opts.parte, total: opts.totalPartes },
  })
  const raw = textoDeResposta(res)
  return { estruturado: parseJson(raw), texto: raw }
}

/** Resume texto longo em partes ~60k tokens e une. */
export async function resumirAnexoTexto(opts: {
  texto: string
  nomeArquivo: string
  anthropic?: Anthropic
  userId?: string | null
  officeId?: string | null
}): Promise<{
  estruturado: ResumoAnexoEstruturado
  resumoTexto: string
}> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    return {
      estruturado: { resumo: opts.texto.slice(0, 4000) },
      resumoTexto: opts.texto.slice(0, 4000),
    }
  }
  const anthropic = opts.anthropic || new Anthropic({ apiKey })
  const partes = dividirTextoEmPartes(opts.texto, CHARS_POR_PARTE_PDF)

  if (partes.length === 1) {
    const { estruturado, texto } = await resumirParte({
      anthropic,
      texto: partes[0].slice(0, CHARS_POR_PARTE_PDF),
      nomeArquivo: opts.nomeArquivo,
      userId: opts.userId,
      officeId: opts.officeId,
    })
    const est = estruturado || { resumo: texto.slice(0, 4000) }
    return {
      estruturado: est,
      resumoTexto: String(est.resumo || texto).slice(0, 8000),
    }
  }

  const parciais: string[] = []
  for (let i = 0; i < partes.length; i++) {
    const { estruturado, texto } = await resumirParte({
      anthropic,
      texto: partes[i],
      nomeArquivo: opts.nomeArquivo,
      parte: i + 1,
      totalPartes: partes.length,
      userId: opts.userId,
      officeId: opts.officeId,
    })
    parciais.push(
      estruturado
        ? JSON.stringify(estruturado)
        : texto.slice(0, 3000),
    )
  }

  const juntado = parciais.join('\n---\n')
  const { estruturado, texto } = await resumirParte({
    anthropic,
    texto: `Una os resumos parciais abaixo num único JSON estruturado, sem perder datas/NB/vínculos/CID/valores:\n\n${juntado.slice(0, CHARS_POR_PARTE_PDF)}`,
    nomeArquivo: opts.nomeArquivo,
    userId: opts.userId,
    officeId: opts.officeId,
  })
  const est = estruturado || { resumo: texto.slice(0, 4000) }
  return {
    estruturado: est,
    resumoTexto: String(est.resumo || texto).slice(0, 8000),
  }
}

export function formatarResumoParaContexto(
  nome: string,
  est: ResumoAnexoEstruturado | null | undefined,
  fallback?: string,
): string {
  if (!est && !fallback) return ''
  if (!est) return `ANEXO (${nome}):\n${String(fallback || '').slice(0, 4000)}`
  const linhas = [`ANEXO RESUMIDO (${nome}):`]
  if (est.tipo_documento) linhas.push(`- Tipo: ${est.tipo_documento}`)
  if (est.nb) linhas.push(`- NB: ${est.nb}`)
  if (est.indeferimento) linhas.push(`- Indeferimento: ${est.indeferimento}`)
  if (est.partes?.length) linhas.push(`- Partes: ${est.partes.join('; ')}`)
  if (est.cnis_vinculos?.length) {
    linhas.push(`- Vínculos/CNIS: ${est.cnis_vinculos.slice(0, 20).join('; ')}`)
  }
  if (est.laudos_cid?.length) {
    linhas.push(`- Laudos/CID: ${est.laudos_cid.slice(0, 12).join('; ')}`)
  }
  if (est.datas && typeof est.datas === 'object') {
    const ds = Object.entries(est.datas)
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}=${v}`)
    if (ds.length) linhas.push(`- Datas: ${ds.join('; ')}`)
  }
  if (est.valores && typeof est.valores === 'object') {
    const vs = Object.entries(est.valores)
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}=${v}`)
    if (vs.length) linhas.push(`- Valores: ${vs.join('; ')}`)
  }
  if (est.resumo) linhas.push(`- Resumo: ${est.resumo}`)
  return linhas.join('\n')
}

/** Persiste resumo em ia_anexos_resumo (service role). Soft-fail se tabela ausente. */
export async function salvarResumoAnexo(opts: {
  supabase?: SupabaseClient | null
  userId: string | null
  officeId?: string | null
  storagePath?: string | null
  nomeArquivo: string
  mime?: string | null
  estruturado: ResumoAnexoEstruturado
  resumoTexto: string
  conversationId?: string | null
  clientId?: string | null
}): Promise<string | null> {
  try {
    const sb = opts.supabase || tryCreateAdminClient()
    if (!sb) return null
    const row = {
      user_id: opts.userId,
      office_id: opts.officeId ?? null,
      storage_path: opts.storagePath ?? null,
      nome_arquivo: opts.nomeArquivo.slice(0, 300),
      mime: opts.mime ?? null,
      resumo_estruturado: opts.estruturado,
      resumo_texto: opts.resumoTexto.slice(0, 12000),
      conversation_id: opts.conversationId ?? null,
      client_id: opts.clientId ?? null,
    }
    const { data, error } = await sb
      .from('ia_anexos_resumo')
      .insert(row)
      .select('id')
      .maybeSingle()
    if (error) {
      console.warn('[resumo-anexo] insert falhou:', error.message)
      return null
    }
    return data?.id ? String(data.id) : null
  } catch (err) {
    console.warn('[resumo-anexo] salvar:', err)
    return null
  }
}

export async function buscarResumoPorPath(opts: {
  supabase?: SupabaseClient | null
  storagePath: string
}): Promise<{
  id: string
  resumo_estruturado: ResumoAnexoEstruturado
  resumo_texto: string
} | null> {
  try {
    const sb = opts.supabase || tryCreateAdminClient()
    if (!sb || !opts.storagePath) return null
    const { data, error } = await sb
      .from('ia_anexos_resumo')
      .select('id, resumo_estruturado, resumo_texto')
      .eq('storage_path', opts.storagePath)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (error || !data) return null
    return {
      id: String(data.id),
      resumo_estruturado: (data.resumo_estruturado || {}) as ResumoAnexoEstruturado,
      resumo_texto: String(data.resumo_texto || ''),
    }
  } catch {
    return null
  }
}

import type { SupabaseClient } from '@supabase/supabase-js'
import { registrarIaUsage } from '@/lib/ia/usage'
import { rodarVerificacoesCodigo } from './verificacoes-codigo'
import { rodarVerificacoesIa, type CacheIa } from './verificacoes-ia'
import type { PontoRevisao, RelatorioRevisao } from './tipos'

function resumir(pontos: PontoRevisao[], ignorados: Set<string>): RelatorioRevisao {
  const abertos = pontos.filter((p) => !ignorados.has(p.id))
  return {
    pontos,
    errosAbertos: abertos.filter((p) => p.gravidade === 'erro').length,
    atencoes: abertos.filter((p) => p.gravidade === 'atencao').length,
    sugestoes: abertos.filter((p) => p.gravidade === 'sugestao').length,
    bloqueioLgpd: pontos.some((p) => p.bloqueia),
  }
}

export async function executarRevisaoConteudo(opts: {
  texto: string
  camposConhecidos?: string[]
  baseJuridicaVerificada?: string[]
  cacheIa?: CacheIa | null
  userId: string
  officeId?: string | null
  documentId?: string | null
  /** Se true, pula chamada IA (só código). */
  soCodigo?: boolean
}): Promise<RelatorioRevisao & { hash: string; iaCache: CacheIa | null }> {
  const cod = rodarVerificacoesCodigo({
    texto: opts.texto,
    camposConhecidos: opts.camposConhecidos,
    baseJuridicaVerificada: opts.baseJuridicaVerificada,
  })

  let iaPontos: PontoRevisao[] = []
  let hash = ''
  let iaCache: CacheIa | null = null

  if (!opts.soCodigo) {
    const ia = await rodarVerificacoesIa({
      texto: opts.texto,
      cache: opts.cacheIa,
    })
    hash = ia.hash
    iaPontos = ia.pontos
    iaCache = { hash: ia.hash, pontos: ia.pontos, usage: ia.usage }

    if (!ia.fromCache && ia.usage) {
      void registrarIaUsage({
        userId: opts.userId,
        officeId: opts.officeId,
        acao: 'revisao_conteudo',
        modelo: ia.usage.modelo,
        inputTokens: ia.usage.inputTokens,
        outputTokens: ia.usage.outputTokens,
        documentId: opts.documentId,
        meta: { nao_consome_cota: true },
      })
    }
  }

  const pontos = [...cod.pontos, ...iaPontos]
  const rel = resumir(pontos, new Set())
  return { ...rel, hash, iaCache }
}

export async function carregarBaseJuridicaVerificada(
  supabase: SupabaseClient,
): Promise<string[]> {
  const { data } = await supabase
    .from('base_juridica_itens')
    .select('identificador, identificador_norm')
    .eq('status', 'vigente')
    .limit(2000)
  if (!data) return []
  const out: string[] = []
  for (const row of data) {
    const r = row as { identificador?: string | null; identificador_norm?: string | null }
    if (r.identificador) out.push(r.identificador)
    if (r.identificador_norm) out.push(r.identificador_norm)
  }
  return out
}

export { resumir }

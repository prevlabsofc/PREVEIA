import 'server-only'

/**
 * Lê CNIS anexado no chat — reaproveita extrairCnisDePdfBuffer.
 */

import { BUCKET_ANEXOS } from '@/lib/anexos/types'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'
import { extrairCnisDePdfBuffer } from '@/lib/cnis/server'
import { resumoCalculosCnis } from '@/lib/cnis'
import { carregarResumosAnexos } from '@/lib/chat-acoes/peticoes/anexos'

async function baixarAnexo(
  supabase: ChatAcoesSupabase,
  path: string,
): Promise<{ buffer: Buffer | null; error: string | null }> {
  const { data, error } = await supabase.storage.from(BUCKET_ANEXOS).download(path)
  if (error || !data) {
    return { buffer: null, error: error?.message || 'Anexo não encontrado' }
  }
  return { buffer: Buffer.from(await data.arrayBuffer()), error: null }
}

export async function lerCnisPeloChat(
  supabase: ChatAcoesSupabase,
  opts: {
    userId: string
    officeId: string | null
    conversationId?: string | null
    anexo_path?: string | null
    cliente_id?: string | null
  },
): Promise<
  | {
      ok: true
      mensagem: string
      dados: Record<string, unknown>
    }
  | { ok: false; codigo: 'validacao' | 'erro'; mensagem: string }
> {
  if (!opts.officeId) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem: 'Escritório não encontrado para extrair o CNIS.',
    }
  }

  let path = (opts.anexo_path || '').trim()
  if (!path) {
    const resumos = await carregarResumosAnexos(supabase, {
      conversationId: opts.conversationId,
      clientId: opts.cliente_id,
      limite: 10,
    })
    const pdf = resumos.find(
      (r) =>
        r.storagePath &&
        (/\.pdf$/i.test(r.nomeArquivo) ||
          /cnis/i.test(r.nomeArquivo) ||
          /cnis/i.test(r.resumoTexto.slice(0, 200))),
    )
    path = pdf?.storagePath || resumos.find((r) => r.storagePath)?.storagePath || ''
  }

  if (!path) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem: 'Anexe o PDF do CNIS (ou informe anexo_path) para eu ler.',
    }
  }

  const baixado = await baixarAnexo(supabase, path)
  if (!baixado.buffer) {
    return {
      ok: false,
      codigo: 'erro',
      mensagem: baixado.error || 'Não foi possível baixar o anexo do CNIS.',
    }
  }

  try {
    const resultado = await extrairCnisDePdfBuffer({
      buffer: baixado.buffer,
      userId: opts.userId,
      officeId: opts.officeId,
    })

    const hoje = new Date().toISOString().slice(0, 10)
    const calc = resumoCalculosCnis({
      vinculos: resultado.vinculos,
      remuneracoes: resultado.remuneracoes,
      der: hoje,
      carenciaExigidaMeses: 180,
    })

    const nome = resultado.nome_segurado || 'segurado'
    const nVinculos = resultado.vinculos.length
    const anos = calc.tempo.anosCompletos
    const meses = calc.tempo.mesesCompletos % 12
    const tempoTxt = `${anos}a ${meses}m`
    const carenciaTxt = `${calc.carenciaPorCompetencias.meses} competências (ref. 180)`

    const avisos =
      resultado.avisos.length > 0
        ? `\nAtenção: ${resultado.avisos.slice(0, 3).join('; ')}`
        : ''

    const mensagem =
      `CNIS de ${nome}: ${nVinculos} vínculo(s), tempo ≈ ${tempoTxt}, carência ≈ ${carenciaTxt}.${avisos}`

    return {
      ok: true,
      mensagem,
      dados: {
        ui: 'cnis_lido',
        nit: resultado.nit,
        cpf_segurado: resultado.cpf_segurado,
        // Sem CPF em texto livre da IA — só no cartão estruturado.
        nome_segurado: resultado.nome_segurado,
        vinculos_count: nVinculos,
        remuneracoes_count: resultado.remuneracoes.length,
        indicadores_count: resultado.indicadores.length,
        avisos: resultado.avisos,
        usouHaiku: resultado.usouHaiku,
        tempo: { anos, meses },
        carencia_competencias: calc.carenciaPorCompetencias.meses,
        vinculos: resultado.vinculos,
        anexo_path: path,
      },
    }
  } catch (e) {
    return {
      ok: false,
      codigo: 'erro',
      mensagem:
        e instanceof Error
          ? e.message
          : 'Falha ao extrair o CNIS. Tente outro PDF.',
    }
  }
}

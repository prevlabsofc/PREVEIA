/**
 * Aprovar sugestão → nova versão do modelo (nunca automático).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { aplicarCorrecoesNoTexto } from '@/lib/modelos-pessoais/revisao-prompt'
import {
  baixarArquivoModelo,
  normalizeModeloPessoal,
  obterModeloPessoal,
  salvarVersaoModelo,
  uploadArquivoModelo,
} from '@/lib/modelos-pessoais/repositorio'
import { substituirLiteraisNoDocx, extrairTextoDocx } from '@/lib/modelos-pessoais/docx-texto'
import { getModeloPadrao } from '@/lib/modelos/padrao'
import { atualizarStatusSugestao, obterSugestao } from './repositorio'
import type { SugestaoCorrecaoModelo } from './tipos'

export type ResultadoDecisao = {
  ok: boolean
  error?: string
  sugestao?: SugestaoCorrecaoModelo | null
  versao?: number | null
}

async function aplicarEmModeloPessoal(
  supabase: SupabaseClient,
  sugestao: SugestaoCorrecaoModelo,
  lawyerId: string,
): Promise<{ versao: number; mudanca: string; error?: string }> {
  if (!sugestao.modelo_pessoal_id) {
    return { versao: 0, mudanca: '', error: 'modelo_pessoal_id ausente' }
  }

  const { data: modelo, error: errMod } = await obterModeloPessoal(
    supabase,
    sugestao.modelo_pessoal_id,
  )
  if (errMod || !modelo) {
    return { versao: 0, mudanca: '', error: errMod || 'Modelo pessoal não encontrado' }
  }

  await salvarVersaoModelo(
    supabase,
    modelo,
    `Antes da correção aprovada (v${modelo.versao})`,
    'revisao_correcao',
  )

  const textoBase = String(modelo.preview_clone || modelo.conteudo || '')
  const correcoes = [
    { trecho: sugestao.trecho_atual, sugestao: sugestao.trecho_sugerido, status: 'corrigido' },
  ]
  let previewClone = aplicarCorrecoesNoTexto(textoBase, correcoes)
  let templatePath = modelo.arquivo_template_path
  const novaVersao = Number(modelo.versao || 1) + 1
  const revisadoEm = new Date().toISOString()

  if (modelo.arquivo_template_path && sugestao.trecho_atual.trim()) {
    const { buffer, error: dlErr } = await baixarArquivoModelo(
      supabase,
      modelo.arquivo_template_path,
    )
    if (!dlErr && buffer) {
      const novo = substituirLiteraisNoDocx(buffer, [
        { de: sugestao.trecho_atual, para: sugestao.trecho_sugerido },
      ])
      const autor = modelo.autor_id || modelo.lawyer_id || lawyerId
      templatePath = `${autor}/${modelo.id}/v${novaVersao}-template.docx`
      const up = await uploadArquivoModelo(
        supabase,
        templatePath,
        novo,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      )
      if (up.error) return { versao: 0, mudanca: '', error: up.error }
      try {
        previewClone = extrairTextoDocx(novo) || previewClone
      } catch {
        /* ok */
      }
    }
  }

  const mudanca = `Substituído trecho: "${sugestao.trecho_atual.slice(0, 80)}…" → "${sugestao.trecho_sugerido.slice(0, 80)}…" (${sugestao.fonte_citacao || 'sem fonte'})`

  const { data: atualizado, error: upErr } = await supabase
    .from('modelos_pessoais')
    .update({
      preview_clone: previewClone,
      conteudo: previewClone,
      arquivo_template_path: templatePath,
      versao: novaVersao,
      revisado_em: revisadoEm,
      updated_at: revisadoEm,
    })
    .eq('id', modelo.id)
    .select('*')
    .single()

  if (upErr) return { versao: 0, mudanca: '', error: upErr.message }

  const modeloNovo = normalizeModeloPessoal(
    atualizado as Record<string, unknown>,
    modelo.autor_nome,
  )
  if (modeloNovo) {
    await salvarVersaoModelo(supabase, modeloNovo, mudanca, 'revisao_correcao')
  }

  return { versao: novaVersao, mudanca }
}

async function aplicarEmLawyerTemplate(
  supabase: SupabaseClient,
  sugestao: SugestaoCorrecaoModelo,
): Promise<{ versao: number; mudanca: string; error?: string }> {
  const id = sugestao.lawyer_template_id || sugestao.modelo_ref
  if (!id) return { versao: 0, mudanca: '', error: 'lawyer_template_id ausente' }

  const { data: row, error } = await supabase
    .from('lawyer_templates')
    .select('id, conteudo, versao, nome')
    .eq('id', id)
    .maybeSingle()

  if (error || !row) {
    return { versao: 0, mudanca: '', error: error?.message || 'Template não encontrado' }
  }

  const conteudoAtual = String((row as { conteudo?: string }).conteudo || '')
  const novaVersao = Number((row as { versao?: number }).versao || 1) + 1
  const revisadoEm = new Date().toISOString()
  const conteudoNovo = aplicarCorrecoesNoTexto(conteudoAtual, [
    { trecho: sugestao.trecho_atual, sugestao: sugestao.trecho_sugerido },
  ])
  const mudanca = `v${novaVersao}: "${sugestao.trecho_atual.slice(0, 60)}…" → "${sugestao.trecho_sugerido.slice(0, 60)}…"`

  const { error: upErr } = await supabase
    .from('lawyer_templates')
    .update({
      conteudo: conteudoNovo,
      versao: novaVersao,
      revisado_em: revisadoEm,
      updated_at: revisadoEm,
    })
    .eq('id', id)

  if (upErr) return { versao: 0, mudanca: '', error: upErr.message }
  return { versao: novaVersao, mudanca }
}

async function aplicarEmPadraoMarple(
  supabase: SupabaseClient,
  sugestao: SugestaoCorrecaoModelo,
  lawyerId: string,
): Promise<{ versao: number; mudanca: string; error?: string }> {
  const padraoId = sugestao.padrao_id || sugestao.modelo_ref
  if (!padraoId) return { versao: 0, mudanca: '', error: 'padrao_id ausente' }

  const padrao = getModeloPadrao(padraoId)
  let conteudoBase = padrao?.conteudo || ''

  const { data: ultima } = await supabase
    .from('modelos_sistema_versoes')
    .select('conteudo, versao')
    .eq('padrao_id', padraoId)
    .order('versao', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (ultima && typeof (ultima as { conteudo?: string }).conteudo === 'string') {
    conteudoBase = String((ultima as { conteudo: string }).conteudo)
  }

  if (!conteudoBase) {
    return { versao: 0, mudanca: '', error: 'Conteúdo do modelo Marple não encontrado' }
  }

  const novaVersao =
    ultima && (ultima as { versao?: number }).versao != null
      ? Number((ultima as { versao: number }).versao) + 1
      : (padrao?.versao || 1) + 1

  const conteudoNovo = aplicarCorrecoesNoTexto(conteudoBase, [
    { trecho: sugestao.trecho_atual, sugestao: sugestao.trecho_sugerido },
  ])
  const revisadoEm = new Date().toISOString()
  const mudanca = `v${novaVersao}: ${sugestao.motivo.slice(0, 200)} | ${sugestao.fonte_citacao || ''}`

  const { error } = await supabase.from('modelos_sistema_versoes').insert({
    padrao_id: padraoId,
    versao: novaVersao,
    conteudo: conteudoNovo,
    mudanca_resumo: mudanca,
    sugestao_id: sugestao.id,
    revisado_em: revisadoEm,
    revisado_por: lawyerId,
  })

  if (error) return { versao: 0, mudanca: '', error: error.message }
  return { versao: novaVersao, mudanca }
}

export async function aprovarSugestao(
  supabase: SupabaseClient,
  opts: { sugestaoId: string; lawyerId: string },
): Promise<ResultadoDecisao> {
  const { data: sugestao, error } = await obterSugestao(supabase, opts.sugestaoId)
  if (error || !sugestao) return { ok: false, error: error || 'Sugestão não encontrada' }
  if (sugestao.status !== 'pendente') {
    return { ok: false, error: 'Sugestão já foi decidida' }
  }

  let resultado: { versao: number; mudanca: string; error?: string }

  if (sugestao.modelo_tipo === 'modelo_pessoal') {
    resultado = await aplicarEmModeloPessoal(supabase, sugestao, opts.lawyerId)
  } else if (sugestao.modelo_tipo === 'lawyer_template') {
    resultado = await aplicarEmLawyerTemplate(supabase, sugestao)
  } else {
    resultado = await aplicarEmPadraoMarple(supabase, sugestao, opts.lawyerId)
  }

  if (resultado.error) return { ok: false, error: resultado.error }

  const atualizado = await atualizarStatusSugestao(supabase, {
    id: sugestao.id,
    status: 'aprovada',
    decididoPor: opts.lawyerId,
    versaoAplicada: resultado.versao,
    mudancaResumo: resultado.mudanca,
    revisadoEm: new Date().toISOString(),
  })

  if (atualizado.error) return { ok: false, error: atualizado.error }
  return { ok: true, sugestao: atualizado.data, versao: resultado.versao }
}

export async function rejeitarSugestao(
  supabase: SupabaseClient,
  opts: { sugestaoId: string; lawyerId: string; motivo?: string | null },
): Promise<ResultadoDecisao> {
  const { data: sugestao, error } = await obterSugestao(supabase, opts.sugestaoId)
  if (error || !sugestao) return { ok: false, error: error || 'Sugestão não encontrada' }
  if (sugestao.status !== 'pendente') {
    return { ok: false, error: 'Sugestão já foi decidida' }
  }

  const atualizado = await atualizarStatusSugestao(supabase, {
    id: sugestao.id,
    status: 'rejeitada',
    decididoPor: opts.lawyerId,
    motivoRejeicao: opts.motivo || null,
  })

  if (atualizado.error) return { ok: false, error: atualizado.error }
  return { ok: true, sugestao: atualizado.data }
}

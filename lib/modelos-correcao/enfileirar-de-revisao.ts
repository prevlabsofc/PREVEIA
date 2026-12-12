/**
 * Quando a revisão encontra erro do MODELO (não do caso), enfileira para aprovação.
 * Nunca altera o modelo.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { ItemRevisaoModelo } from '@/lib/modelos-pessoais/revisao-tipos'
import { casarFonteComTexto, listarBaseVigenteSync } from './base-vigente'
import { enfileirarSugestao } from './repositorio'
import type { NovaSugestaoCorrecao, SugestaoCorrecaoModelo } from './tipos'

export type ContextoEnfileirarRevisao = {
  lawyerId: string
  officeId?: string | null
  revisaoId?: string | null
  /** Modelo pessoal salvo (escritório). */
  modeloPessoal?: {
    id: string
    nome?: string | null
    office_id?: string | null
    visibilidade?: string | null
  } | null
  /** Modelo padrão Marple (id sem prefixo padrao:). */
  padraoId?: string | null
  padraoNome?: string | null
  /** Template de escritório (lawyer_templates). */
  lawyerTemplateId?: string | null
  lawyerTemplateNome?: string | null
  origem?: 'peticao' | 'revisao'
}

/**
 * Só enfileira achados jurídicos (erro/atenção com fonte). Forma/ortografia fica na revisão local.
 */
export async function enfileirarAchadosDeRevisao(
  supabase: SupabaseClient,
  itens: ItemRevisaoModelo[],
  ctx: ContextoEnfileirarRevisao,
): Promise<{ enfileiradas: SugestaoCorrecaoModelo[]; erros: string[] }> {
  const base = listarBaseVigenteSync()
  const enfileiradas: SugestaoCorrecaoModelo[] = []
  const erros: string[] = []

  const candidatos = itens.filter(
    (i) =>
      (i.gravidade === 'erro' || i.gravidade === 'atencao') &&
      i.trecho?.trim() &&
      i.sugestao?.trim() &&
      i.status === 'pendente',
  )

  for (const item of candidatos) {
    const blob = `${item.problema} ${item.motivo} ${item.trecho} ${item.sugestao}`
    const fonte = casarFonteComTexto(blob, base)
    // Sem fonte jurídica identificável → não manda para a fila formal
    if (!fonte && item.gravidade !== 'erro') continue

    let nova: NovaSugestaoCorrecao | null = null

    if (ctx.padraoId) {
      nova = {
        escopo: 'marple',
        modelo_tipo: 'padrao',
        modelo_ref: ctx.padraoId,
        modelo_nome: ctx.padraoNome || ctx.padraoId,
        padrao_id: ctx.padraoId,
        trecho_atual: item.trecho,
        trecho_sugerido: item.sugestao,
        motivo: item.motivo || item.problema,
        fonte_id: fonte?.id || null,
        fonte_citacao: fonte?.citacao || null,
        fonte_descricao: fonte?.descricao || null,
        origem: ctx.origem || 'revisao',
        origem_ref: ctx.revisaoId || null,
        created_by: ctx.lawyerId,
      }
    } else if (ctx.lawyerTemplateId) {
      nova = {
        escopo: 'escritorio',
        modelo_tipo: 'lawyer_template',
        modelo_ref: ctx.lawyerTemplateId,
        modelo_nome: ctx.lawyerTemplateNome || '',
        lawyer_template_id: ctx.lawyerTemplateId,
        office_id: ctx.officeId || null,
        trecho_atual: item.trecho,
        trecho_sugerido: item.sugestao,
        motivo: item.motivo || item.problema,
        fonte_id: fonte?.id || null,
        fonte_citacao: fonte?.citacao || null,
        fonte_descricao: fonte?.descricao || null,
        origem: ctx.origem || 'revisao',
        origem_ref: ctx.revisaoId || null,
        created_by: ctx.lawyerId,
      }
    } else if (ctx.modeloPessoal?.id) {
      // Fila formal do escritório: modelos compartilhados / do office
      nova = {
        escopo: 'escritorio',
        modelo_tipo: 'modelo_pessoal',
        modelo_ref: ctx.modeloPessoal.id,
        modelo_nome: ctx.modeloPessoal.nome || '',
        modelo_pessoal_id: ctx.modeloPessoal.id,
        office_id: ctx.modeloPessoal.office_id || ctx.officeId || null,
        trecho_atual: item.trecho,
        trecho_sugerido: item.sugestao,
        motivo: item.motivo || item.problema,
        fonte_id: fonte?.id || null,
        fonte_citacao: fonte?.citacao || null,
        fonte_descricao: fonte?.descricao || null,
        origem: ctx.origem || 'revisao',
        origem_ref: ctx.revisaoId || null,
        created_by: ctx.lawyerId,
      }
    }

    if (!nova) continue

    const res = await enfileirarSugestao(supabase, nova)
    if (res.error) erros.push(res.error)
    else if (res.data) enfileiradas.push(res.data)
  }

  return { enfileiradas, erros }
}

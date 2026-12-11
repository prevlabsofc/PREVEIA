/**
 * POST — aplica correções APROVADAS pelo advogado no texto/DOCX.
 * Não inventa correções: só substitui trechos → sugestões enviados pelo cliente.
 *
 * Body:
 * - templateBase64? + correcoes[]  → retorna template/preview corrigidos (fluxo pré-salvar)
 * - modeloId + revisaoId + itemIds[] → grava nova versão + auditoria (Meus modelos)
 */

import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { substituirLiteraisNoDocx, extrairTextoDocx } from '@/lib/modelos-pessoais/docx-texto'
import { aplicarCorrecoesNoTexto } from '@/lib/modelos-pessoais/revisao-prompt'
import {
  atualizarItensRevisao,
  vincularRevisaoAoModelo,
} from '@/lib/modelos-pessoais/revisao-repositorio'
import {
  baixarArquivoModelo,
  normalizeModeloPessoal,
  obterModeloPessoal,
  salvarVersaoModelo,
  uploadArquivoModelo,
} from '@/lib/modelos-pessoais/repositorio'
import type { StatusItemRevisaoModelo } from '@/lib/modelos-pessoais/revisao-tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

type CorrecaoBody = {
  id?: string
  trecho: string
  sugestao: string
  status?: StatusItemRevisaoModelo
}

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const ip = req.headers.get('x-forwarded-for') || 'unknown'
    if (!rateLimit(`mp-aplicar-corr:${ip}`, 30, 60_000)) {
      return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
    }

    const { sessao, acesso } = contexto
    const { supabase, user } = sessao
    const body = (await req.json()) as {
      modeloId?: string
      revisaoId?: string | null
      texto?: string
      templateBase64?: string | null
      correcoes?: CorrecaoBody[]
      ignorados?: string[]
      persistirVersao?: boolean
    }

    const correcoes = (body.correcoes || []).filter(
      (c) => (c.status == null || c.status === 'corrigido') && c.trecho?.trim() && c.sugestao != null,
    )
    const ignorados = body.ignorados || []

    // --- Fluxo sem modelo (pré-salvar): só transforma buffers/texto ---
    if (!body.modeloId || !body.persistirVersao) {
      let texto = String(body.texto || '')
      let templateBase64 = body.templateBase64 || null
      let previewClone = texto

      if (correcoes.length) {
        previewClone = aplicarCorrecoesNoTexto(texto, correcoes)
        if (templateBase64) {
          try {
            const buf = Buffer.from(templateBase64, 'base64')
            const novo = substituirLiteraisNoDocx(
              buf,
              correcoes.map((c) => ({ de: c.trecho, para: c.sugestao })),
            )
            templateBase64 = novo.toString('base64')
            try {
              previewClone = extrairTextoDocx(novo) || previewClone
            } catch {
              /* mantém preview textual */
            }
          } catch (e) {
            console.warn('[aplicar-correcoes] falha DOCX, mantém preview', e)
          }
        }
      }

      if (body.revisaoId && (correcoes.length || ignorados.length)) {
        const decisoes = [
          ...correcoes
            .filter((c) => c.id)
            .map((c) => ({ id: String(c.id), status: 'corrigido' as const })),
          ...ignorados.map((id) => ({ id, status: 'ignorado' as const })),
        ]
        if (decisoes.length) {
          await atualizarItensRevisao(supabase, {
            revisaoId: body.revisaoId,
            lawyerId: user.id,
            decisoes,
          })
        }
      }

      return Response.json({
        previewClone,
        templateBase64,
        correcoesAplicadas: correcoes.length,
      })
    }

    // --- Fluxo com modelo salvo: nova versão + auditoria ---
    const { data: modelo, error: errMod } = await obterModeloPessoal(supabase, body.modeloId)
    if (errMod || !modelo) {
      return Response.json({ error: errMod || 'Modelo não encontrado' }, { status: 404 })
    }
    const autor = modelo.autor_id || modelo.lawyer_id
    if (autor !== user.id) {
      return Response.json({ error: 'Só o autor pode aplicar correções neste modelo.' }, { status: 403 })
    }

    // Snapshot da versão atual ANTES de alterar
    await salvarVersaoModelo(
      supabase,
      modelo,
      `Antes da revisão (v${modelo.versao})`,
      'revisao_correcao',
    )

    const textoBase = String(body.texto || modelo.preview_clone || modelo.conteudo || '')
    let previewClone = aplicarCorrecoesNoTexto(textoBase, correcoes)
    let templatePath = modelo.arquivo_template_path
    const novaVersao = Number(modelo.versao || 1) + 1

    if (modelo.arquivo_template_path && correcoes.length) {
      const { buffer, error: dlErr } = await baixarArquivoModelo(supabase, modelo.arquivo_template_path)
      if (!dlErr && buffer) {
        const novo = substituirLiteraisNoDocx(
          buffer,
          correcoes.map((c) => ({ de: c.trecho, para: c.sugestao })),
        )
        templatePath = `${user.id}/${modelo.id}/v${novaVersao}-template.docx`
        const up = await uploadArquivoModelo(
          supabase,
          templatePath,
          novo,
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        )
        if (up.error) return Response.json({ error: up.error }, { status: 500 })
        try {
          previewClone = extrairTextoDocx(novo) || previewClone
        } catch {
          /* ok */
        }
      }
    }

    const patch = {
      preview_clone: previewClone,
      conteudo: previewClone,
      arquivo_template_path: templatePath,
      versao: novaVersao,
      updated_at: new Date().toISOString(),
    }

    const { data: atualizado, error: upErr } = await supabase
      .from('modelos_pessoais')
      .update(patch)
      .eq('id', modelo.id)
      .select('*')
      .single()
    if (upErr) return Response.json({ error: upErr.message }, { status: 500 })

    const modeloNovo = normalizeModeloPessoal(
      atualizado as Record<string, unknown>,
      modelo.autor_nome,
    )
    if (modeloNovo) {
      await salvarVersaoModelo(
        supabase,
        modeloNovo,
        `Correções da revisão aplicadas (${correcoes.length} item(ns))`,
        'revisao_correcao',
      )
    }

    if (body.revisaoId) {
      await vincularRevisaoAoModelo(supabase, body.revisaoId, modelo.id)
      const decisoes = [
        ...correcoes
          .filter((c) => c.id)
          .map((c) => ({
            id: String(c.id),
            status: 'corrigido' as const,
            versaoAplicada: novaVersao,
          })),
        ...ignorados.map((id) => ({
          id,
          status: 'ignorado' as const,
          versaoAplicada: null,
        })),
      ]
      if (decisoes.length) {
        await atualizarItensRevisao(supabase, {
          revisaoId: body.revisaoId,
          lawyerId: user.id,
          decisoes,
        })
      }
    }

    return Response.json({
      modelo: modeloNovo,
      previewClone,
      correcoesAplicadas: correcoes.length,
      versao: novaVersao,
      autorAprovacao: acesso.nome || user.id,
      aprovadoEm: new Date().toISOString(),
    })
  } catch (e: unknown) {
    console.error('[modelos-pessoais/aplicar-correcoes]', e)
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro ao aplicar correções' },
      { status: 500 },
    )
  }
}

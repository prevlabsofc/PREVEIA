import 'server-only'

/**
 * Clona petição (PDF/DOCX) em modelo do escritório pelo chat (F4-04).
 * Anonimiza dados pessoais → {{nome}}, {{cpf}}, {{nb}}, …; analisa erros; aprende estilo.
 */

import Anthropic from '@anthropic-ai/sdk'
import { randomUUID } from 'crypto'
import { BUCKET_ANEXOS } from '@/lib/anexos/types'
import { MODELO_RAPIDO } from '@/lib/ia/models'
import { aprenderComModeloPessoal } from '@/lib/ia/memoria'
import {
  escolherAnexoParaClonar,
  type AnexoMemoria,
} from '@/lib/ia/modelo-pessoal-chat'
import { checarEConsumirCota } from '@/lib/planos/cota'
import { clonarModeloArquivo } from '@/lib/modelos-pessoais/clonar'
import { carregarDadosEscritorioClonagem, ocrPdfSeNecessario } from '@/lib/modelos-pessoais/ocr-pdf'
import {
  PROMPT_REVISAO_MODELO,
  parseRespostaRevisaoModelo,
  aplicarCorrecoesNoTexto,
} from '@/lib/modelos-pessoais/revisao-prompt'
import {
  normalizeModeloPessoal,
  salvarVersaoModelo,
  uploadArquivoModelo,
} from '@/lib/modelos-pessoais/repositorio'
import type { ModeloPessoal } from '@/lib/modelos-pessoais/tipos'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'
import {
  carregarDocumentoPeticao,
} from '@/lib/chat-acoes/peticoes/documento'
import { carregarResumosAnexos } from '@/lib/chat-acoes/peticoes/anexos'

export type InputClonarPeticaoModelo = {
  anexo_path?: string | null
  nome_arquivo?: string | null
  documento_id?: string | null
  nome_modelo?: string | null
  beneficio?: string | null
  /** Após análise: corrigir | manter. Sem isso, salva rascunho e pergunta. */
  decisao_revisao?: 'corrigir' | 'manter' | null
  /** Id do rascunho já criado na 1ª passagem. */
  modelo_id?: string | null
  anexos?: AnexoMemoria[] | null
}

export type ResultadoClonarPeticaoModelo =
  | {
      ok: true
      modelo: ModeloPessoal
      mensagem: string
      aguardandoDecisao: boolean
      avisos: Array<{ titulo: string; problema: string; sugestao: string }>
      consumiuCota: boolean
    }
  | { ok: false; codigo: 'validacao' | 'cota' | 'erro' | 'nao_encontrado'; mensagem: string }

async function baixarAnexo(
  supabase: ChatAcoesSupabase,
  path: string,
): Promise<{ buffer: Buffer | null; error: string | null }> {
  const { data, error } = await supabase.storage.from(BUCKET_ANEXOS).download(path)
  if (error || !data) return { buffer: null, error: error?.message || 'Anexo não encontrado' }
  return { buffer: Buffer.from(await data.arrayBuffer()), error: null }
}

async function analisarTextoModelo(texto: string): Promise<{
  avisos: Array<{ titulo: string; problema: string; sugestao: string; trecho: string }>
  textoResposta: string
}> {
  if (!process.env.ANTHROPIC_API_KEY || texto.trim().length < 40) {
    return { avisos: [], textoResposta: '' }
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
          content: `${PROMPT_REVISAO_MODELO}

Foque em: português, citações via base jurídica, desencontro fatos×pedidos, lei desatualizada.

--- MODELO ---
${texto.slice(0, 28000)}`,
        },
      ],
    })
    const raw = res.content
      .filter((b) => b.type === 'text')
      .map((b) => (b.type === 'text' ? b.text : ''))
      .join('\n')
    const parsed = parseRespostaRevisaoModelo(raw)
    const avisos = parsed.itens.map((it) => ({
      titulo: it.gravidade === 'erro' ? 'Erro' : it.gravidade === 'forma' ? 'Português/forma' : 'Atenção',
      problema: it.problema,
      sugestao: it.sugestao,
      trecho: it.trecho,
    }))
    return { avisos, textoResposta: raw }
  } catch {
    return { avisos: [], textoResposta: '' }
  }
}

export async function clonarPeticaoEmModeloPeloChat(
  supabase: ChatAcoesSupabase,
  opts: {
    userId: string
    officeId: string | null
    conversationId?: string | null
    input: InputClonarPeticaoModelo
  },
): Promise<ResultadoClonarPeticaoModelo> {
  const input = opts.input

  // —— 2ª passagem: decisão sobre rascunho já analisado ——
  if (input.modelo_id && input.decisao_revisao) {
    const { data: row, error } = await supabase
      .from('modelos_pessoais')
      .select('*')
      .eq('id', input.modelo_id)
      .maybeSingle()
    if (error || !row) {
      return {
        ok: false,
        codigo: 'nao_encontrado',
        mensagem: error?.message || 'Modelo rascunho não encontrado.',
      }
    }
    const autor = String(row.autor_id || row.lawyer_id)
    if (autor !== opts.userId) {
      return { ok: false, codigo: 'erro', mensagem: 'Só o autor pode finalizar este modelo.' }
    }

    let preview = String(row.preview_clone || row.conteudo || '')
    if (input.decisao_revisao === 'corrigir' && preview.length > 40) {
      const analise = await analisarTextoModelo(preview)
      if (analise.avisos.length) {
        preview = aplicarCorrecoesNoTexto(
          preview,
          analise.avisos.map((a) => ({
            trecho: a.trecho,
            sugestao: a.sugestao,
            status: 'pendente',
          })),
        )
      }
    }

    const cota = await checarEConsumirCota({
      userId: opts.userId,
      officeId: opts.officeId,
      tipo: 'peticao',
      quantidade: 1,
    })
    if (!cota.ok) {
      return {
        ok: false,
        codigo: 'cota',
        mensagem: cota.message || 'Cota de petições esgotada.',
      }
    }

    const patch = {
      preview_clone: preview,
      conteudo: preview,
      status: 'aprovado',
      visibilidade: 'escritorio',
      compartilhado: true,
      office_id: opts.officeId,
      origem_criacao: 'clone_chat',
      updated_at: new Date().toISOString(),
    }
    const { data, error: upErr } = await supabase
      .from('modelos_pessoais')
      .update(patch)
      .eq('id', input.modelo_id)
      .select('*')
      .single()
    if (upErr || !data) {
      return { ok: false, codigo: 'erro', mensagem: upErr?.message || 'Falha ao aprovar modelo.' }
    }

    const modelo = normalizeModeloPessoal(data as Record<string, unknown>)
    if (!modelo) {
      return { ok: false, codigo: 'erro', mensagem: 'Modelo aprovado, mas falhou ao normalizar.' }
    }
    await salvarVersaoModelo(supabase, modelo, 'Clonagem pelo chat — decisão do advogado', 'clone_chat')
    await aprenderComModeloPessoal(supabase, {
      lawyerId: opts.userId,
      officeId: opts.officeId,
      modeloId: modelo.id,
      nomeModelo: modelo.nome,
      tipoPeca: 'peticao',
      beneficio: input.beneficio || modelo.beneficio || null,
      previewTexto: modelo.preview_clone || modelo.conteudo,
      usosCount: 0,
    })

    return {
      ok: true,
      modelo,
      aguardandoDecisao: false,
      avisos: [],
      consumiuCota: true,
      mensagem:
        input.decisao_revisao === 'corrigir'
          ? `Modelo “${modelo.nome}” corrigido e salvo em Modelos do escritório. Estilo aprendido (sem dados pessoais).`
          : `Modelo “${modelo.nome}” mantido e salvo em Modelos do escritório. Estilo aprendido (sem dados pessoais).`,
    }
  }

  // —— 1ª passagem: obter arquivo / texto e clonar ——
  let buffer: Buffer | null = null
  let nomeArquivo = String(input.nome_arquivo || 'peticao.docx')
  let mime: string | null = null

  const anexo = escolherAnexoParaClonar(
    input.anexos || null,
    input.anexo_path,
    input.nome_arquivo,
  )

  if (anexo?.path) {
    const dl = await baixarAnexo(supabase, anexo.path)
    if (!dl.buffer) {
      // Tenta anexos da conversa
      const resumos = await carregarResumosAnexos(supabase, {
        conversationId: opts.conversationId,
        storagePaths: input.anexo_path ? [input.anexo_path] : null,
      })
      const path = resumos[0]?.storagePath || anexo.path
      const retry = await baixarAnexo(supabase, path)
      if (!retry.buffer) {
        return {
          ok: false,
          codigo: 'validacao',
          mensagem:
            dl.error ||
            'Não encontrei o PDF/DOCX anexado. Envie a petição no chat e peça para clonar em modelo.',
        }
      }
      buffer = retry.buffer
    } else {
      buffer = dl.buffer
    }
    nomeArquivo = anexo.name || nomeArquivo
    mime = anexo.mime || null
  } else if (input.documento_id) {
    const doc = await carregarDocumentoPeticao(supabase, {
      userId: opts.userId,
      officeId: opts.officeId,
      documentId: input.documento_id,
    })
    if (!doc.ok) {
      return { ok: false, codigo: doc.codigo, mensagem: doc.mensagem }
    }
    // Sem arquivo: gera DOCX a partir do texto do documento
    const { docxPadraoEscritorio } = await import('@/lib/modelos-pessoais/clonar')
    buffer = await docxPadraoEscritorio({
      textoComMarcadores: doc.doc.content,
    })
    nomeArquivo = `${doc.doc.title || 'peticao'}.docx`
    mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  }

  if (!buffer) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem:
        'Para clonar, anexe a petição (PDF/DOCX) ou informe documento_id. Depois diga: “clone esta petição em modelo”.',
    }
  }

  const escritorio = await carregarDadosEscritorioClonagem(
    supabase,
    opts.userId,
    opts.officeId,
  )

  let textoOcr: string | null = null
  const isPdf =
    nomeArquivo.toLowerCase().endsWith('.pdf') || String(mime || '').includes('pdf')
  if (isPdf) {
    const { extrairTextoArquivo } = await import('@/lib/modelos-pessoais/clonar')
    const extraido = await extrairTextoArquivo(buffer, nomeArquivo, mime)
    const ocr = await ocrPdfSeNecessario({
      buffer,
      textoExtraido: extraido.texto,
      numPages: extraido.numPages,
    })
    textoOcr = ocr.texto
  }

  const resultado = await clonarModeloArquivo({
    buffer,
    nomeArquivo,
    mime,
    textoOcr,
    escritorioNome: escritorio.escritorioNome,
    advogadoNome: escritorio.advogadoNome,
    oab: escritorio.oab,
  })

  const analise = await analisarTextoModelo(resultado.previewClone)
  const nomeModelo =
    String(input.nome_modelo || '').trim() ||
    `Modelo — ${nomeArquivo.replace(/\.(docx|pdf)$/i, '')}`

  const modeloId = randomUUID()
  const basePath = `${opts.userId}/${modeloId}`
  const originalPath = `${basePath}/original${isPdf ? '.pdf' : '.docx'}`
  const templatePath = `${basePath}/v1-template.docx`

  const upOrig = await uploadArquivoModelo(
    supabase,
    originalPath,
    buffer,
    mime || (isPdf ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
  )
  if (upOrig.error) {
    return { ok: false, codigo: 'erro', mensagem: `Storage: ${upOrig.error}` }
  }
  if (resultado.templateBuffer) {
    const upTpl = await uploadArquivoModelo(
      supabase,
      templatePath,
      resultado.templateBuffer,
      resultado.mimeTemplate,
    )
    if (upTpl.error) {
      return { ok: false, codigo: 'erro', mensagem: `Storage template: ${upTpl.error}` }
    }
  }

  const temAvisos = analise.avisos.length > 0
  const decisaoImediata = input.decisao_revisao || (!temAvisos ? 'manter' : null)

  let previewFinal = resultado.previewClone
  if (decisaoImediata === 'corrigir' && temAvisos) {
    previewFinal = aplicarCorrecoesNoTexto(
      resultado.previewClone,
      analise.avisos.map((a) => ({
        trecho: a.trecho,
        sugestao: a.sugestao,
        status: 'pendente',
      })),
    )
  }

  const aprovarAgora = Boolean(decisaoImediata)
  let consumiuCota = false
  if (aprovarAgora) {
    const cota = await checarEConsumirCota({
      userId: opts.userId,
      officeId: opts.officeId,
      tipo: 'peticao',
      quantidade: 1,
    })
    if (!cota.ok) {
      return {
        ok: false,
        codigo: 'cota',
        mensagem: cota.message || 'Cota de petições esgotada.',
      }
    }
    consumiuCota = true
  }

  const row: Record<string, unknown> = {
    id: modeloId,
    lawyer_id: opts.userId,
    autor_id: opts.userId,
    office_id: opts.officeId,
    nome: nomeModelo,
    titulo: nomeModelo,
    tipo: 'peticao',
    categoria: input.beneficio || null,
    beneficio: input.beneficio || null,
    conteudo: previewFinal,
    compartilhado: true,
    visibilidade: 'escritorio',
    arquivo_original_path: originalPath,
    arquivo_original_nome: nomeArquivo,
    arquivo_mime: mime,
    arquivo_template_path: resultado.templateBuffer ? templatePath : null,
    preview_original: resultado.previewOriginal,
    preview_clone: previewFinal,
    variaveis: resultado.variaveis,
    versao: 1,
    status: aprovarAgora ? 'aprovado' : 'rascunho',
    aviso_pdf: resultado.avisoPdf,
    origem_arquivo: resultado.origemArquivo,
    origem_criacao: 'clone_chat',
    revisao_visual_confirmada: !resultado.avisoPdf,
    pdf_escaneado: resultado.pdfEscaneado,
  }

  let { data, error } = await supabase.from('modelos_pessoais').insert(row).select('*').single()
  if (error) {
    const {
      beneficio: _b,
      origem_criacao: _o,
      regras_secoes: _r,
      ...legacy
    } = row
    const fb = await supabase.from('modelos_pessoais').insert(legacy).select('*').single()
    if (fb.error) {
      return { ok: false, codigo: 'erro', mensagem: fb.error.message }
    }
    data = fb.data
  }

  const modelo = normalizeModeloPessoal(data as Record<string, unknown>, escritorio.advogadoNome)
  if (!modelo) {
    return { ok: false, codigo: 'erro', mensagem: 'Falha ao normalizar modelo.' }
  }

  if (!aprovarAgora) {
    const lista = analise.avisos
      .slice(0, 8)
      .map((a, i) => `${i + 1}. [${a.titulo}] ${a.problema}`)
      .join('\n')
    return {
      ok: true,
      modelo,
      aguardandoDecisao: true,
      avisos: analise.avisos.map((a) => ({
        titulo: a.titulo,
        problema: a.problema,
        sugestao: a.sugestao,
      })),
      consumiuCota: false,
      mensagem: [
        `Modelei a petição como rascunho “${modelo.nome}” (dados pessoais → {{nome}}, {{cpf}}, {{nb}}, {{endereco}}…).`,
        lista ? `Encontrei pontos para revisar:\n${lista}` : 'Não encontrei erros relevantes.',
        'Quer corrigir ou manter como está?',
        `(Responda e confirme de novo com modelo_id=${modelo.id} e decisao_revisao=corrigir|manter — consome 1 petição ao finalizar.)`,
      ]
        .filter(Boolean)
        .join('\n\n'),
    }
  }

  await salvarVersaoModelo(supabase, modelo, 'Clonagem pelo chat', 'clone_chat')
  await aprenderComModeloPessoal(supabase, {
    lawyerId: opts.userId,
    officeId: opts.officeId,
    modeloId: modelo.id,
    nomeModelo: modelo.nome,
    tipoPeca: 'peticao',
    beneficio: input.beneficio || null,
    previewTexto: modelo.preview_clone || modelo.conteudo,
    usosCount: 0,
  })

  return {
    ok: true,
    modelo,
    aguardandoDecisao: false,
    avisos: analise.avisos.map((a) => ({
      titulo: a.titulo,
      problema: a.problema,
      sugestao: a.sugestao,
    })),
    consumiuCota,
    mensagem: `Modelo “${modelo.nome}” salvo em Modelos do escritório (aba Petições / Modelos). Dados pessoais trocados por campos automáticos. Estilo do escritório aprendido (sem PII).`,
  }
}

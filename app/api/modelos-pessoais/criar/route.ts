/**
 * POST — cria modelo do escritório à mão ou a partir de parâmetros (F4-05 / F4-06).
 * Body JSON: nome, beneficio, conteudo?, vara_juizo?, teses?, pedidos?, estilo?,
 * jurisprudencia_preferida?, clausulas_recorrentes?, regras_secoes?, visibilidade?
 */

import { rateLimit } from '@/lib/rateLimit'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import { aprenderComModeloPessoal } from '@/lib/ia/memoria'
import {
  regrasPadrao,
  salvarModeloEscritorioTexto,
} from '@/lib/modelos-pessoais/criar-modelo-texto'
import { carregarDadosEscritorioClonagem } from '@/lib/modelos-pessoais/ocr-pdf'
import { salvarVersaoModelo } from '@/lib/modelos-pessoais/repositorio'
import type { OrigemCriacaoModelo, RegraSecaoModelo } from '@/lib/modelos-pessoais/tipos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) return Response.json({ error: 'unauthorized' }, { status: 401 })

    const ip = req.headers.get('x-forwarded-for') || 'unknown'
    if (!rateLimit(`mp-criar:${ip}`, 20, 60_000)) {
      return Response.json({ error: 'Muitas requisições.' }, { status: 429 })
    }

    const { sessao, acesso } = contexto
    const { supabase, user } = sessao
    const body = (await req.json()) as {
      nome?: string
      beneficio?: string
      conteudo?: string
      vara_juizo?: string
      teses?: string
      pedidos?: string
      estilo?: string
      jurisprudencia_preferida?: string
      clausulas_recorrentes?: string
      regras_secoes?: RegraSecaoModelo[]
      visibilidade?: 'privado' | 'escritorio'
      origem?: OrigemCriacaoModelo
    }

    const beneficio = String(body.beneficio || 'Petição previdenciária').trim()
    const conteudo = String(body.conteudo || '').trim()
    if (!conteudo && !body.teses && !body.pedidos) {
      return Response.json(
        {
          error:
            'Informe o conteúdo do modelo ou ao menos teses/pedidos para montar a estrutura.',
        },
        { status: 400 },
      )
    }

    const escritorio = await carregarDadosEscritorioClonagem(
      supabase,
      user.id,
      acesso.officeId,
    )

    const regras =
      body.regras_secoes?.length
        ? body.regras_secoes
        : regrasPadrao(beneficio)

    const origem: OrigemCriacaoModelo =
      body.origem === 'criar_chat' ? 'criar_chat' : 'manual'

    const salvo = await salvarModeloEscritorioTexto({
      supabase,
      userId: user.id,
      officeId: acesso.officeId,
      input: {
        nome: body.nome,
        beneficio,
        conteudo: conteudo || null,
        vara_juizo: body.vara_juizo,
        teses: body.teses,
        pedidos: body.pedidos,
        estilo: body.estilo,
        jurisprudencia_preferida: body.jurisprudencia_preferida,
        clausulas_recorrentes: body.clausulas_recorrentes,
        regras_secoes: regras,
        visibilidade: body.visibilidade === 'privado' ? 'privado' : 'escritorio',
      },
      origemCriacao: origem,
      escritorioNome: escritorio.escritorioNome,
      advogadoNome: escritorio.advogadoNome,
      oab: escritorio.oab,
      status: 'aprovado',
    })

    if (!salvo.ok) {
      return Response.json({ error: salvo.error }, { status: 500 })
    }

    await salvarVersaoModelo(
      supabase,
      salvo.modelo,
      origem === 'manual' ? 'Criado à mão' : 'Criado pelo chat',
      origem,
    )
    await aprenderComModeloPessoal(supabase, {
      lawyerId: user.id,
      officeId: acesso.officeId,
      modeloId: salvo.modelo.id,
      nomeModelo: salvo.modelo.nome,
      tipoPeca: 'peticao',
      beneficio,
      previewTexto: salvo.modelo.preview_clone || salvo.modelo.conteudo,
      usosCount: 0,
    })

    return Response.json({ modelo: salvo.modelo })
  } catch (e: unknown) {
    console.error('[modelos-pessoais/criar]', e)
    return Response.json(
      { error: e instanceof Error ? e.message : 'Erro ao criar modelo' },
      { status: 500 },
    )
  }
}

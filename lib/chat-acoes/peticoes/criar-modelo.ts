import 'server-only'

/**
 * Cria modelo do escritório pelo chat (F4-06).
 * Pede benefício, vara, teses, pedidos + extras e salva em Modelos do escritório.
 */

import { aprenderComModeloPessoal } from '@/lib/ia/memoria'
import {
  salvarModeloEscritorioTexto,
  type InputCriarModeloEscritorio,
} from '@/lib/modelos-pessoais/criar-modelo-texto'
import { carregarDadosEscritorioClonagem } from '@/lib/modelos-pessoais/ocr-pdf'
import { salvarVersaoModelo } from '@/lib/modelos-pessoais/repositorio'
import type { ModeloPessoal, RegraSecaoModelo } from '@/lib/modelos-pessoais/tipos'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'

export type InputCriarModeloChat = {
  nome?: string | null
  beneficio?: string | null
  vara_juizo?: string | null
  teses?: string | null
  pedidos?: string | null
  estilo?: string | null
  jurisprudencia_preferida?: string | null
  clausulas_recorrentes?: string | null
  regras_secoes?: RegraSecaoModelo[] | null
  conteudo?: string | null
}

export function camposFaltandoCriarModelo(input: InputCriarModeloChat): string[] {
  const faltam: string[] = []
  if (!(input.beneficio || '').trim()) faltam.push('benefício / tipo de petição')
  // Peça pelo menos teses OU pedidos OU conteudo para não salvar modelo vazio demais
  const temEstrutura =
    Boolean((input.teses || '').trim()) ||
    Boolean((input.pedidos || '').trim()) ||
    Boolean((input.conteudo || '').trim()) ||
    Boolean((input.vara_juizo || '').trim())
  if (!temEstrutura) {
    faltam.push('vara/juízo, teses ou pedidos (ao menos um)')
  }
  return faltam
}

export async function criarModeloPeloChat(
  supabase: ChatAcoesSupabase,
  opts: {
    userId: string
    officeId: string | null
    input: InputCriarModeloChat
  },
): Promise<
  | { ok: true; modelo: ModeloPessoal; mensagem: string }
  | { ok: false; codigo: 'validacao' | 'erro'; mensagem: string; faltando?: string[] }
> {
  const faltam = camposFaltandoCriarModelo(opts.input)
  if (faltam.length) {
    return {
      ok: false,
      codigo: 'validacao',
      faltando: faltam,
      mensagem: `Para criar o modelo, ainda preciso de: ${faltam.join(', ')}. Pergunte de forma curta (benefício, vara/juízo, teses, pedidos; opcional: estilo, jurisprudência preferida, cláusulas recorrentes).`,
    }
  }

  const escritorio = await carregarDadosEscritorioClonagem(
    supabase,
    opts.userId,
    opts.officeId,
  )

  const input: InputCriarModeloEscritorio = {
    nome: opts.input.nome,
    beneficio: String(opts.input.beneficio).trim(),
    vara_juizo: opts.input.vara_juizo,
    teses: opts.input.teses,
    pedidos: opts.input.pedidos,
    estilo: opts.input.estilo,
    jurisprudencia_preferida: opts.input.jurisprudencia_preferida,
    clausulas_recorrentes: opts.input.clausulas_recorrentes,
    regras_secoes: opts.input.regras_secoes,
    conteudo: opts.input.conteudo,
    visibilidade: 'escritorio',
  }

  const salvo = await salvarModeloEscritorioTexto({
    supabase,
    userId: opts.userId,
    officeId: opts.officeId,
    input,
    origemCriacao: 'criar_chat',
    escritorioNome: escritorio.escritorioNome,
    advogadoNome: escritorio.advogadoNome,
    oab: escritorio.oab,
    status: 'aprovado',
  })

  if (!salvo.ok) {
    return { ok: false, codigo: 'erro', mensagem: salvo.error }
  }

  await salvarVersaoModelo(supabase, salvo.modelo, 'Criado pelo chat', 'criar_chat')
  await aprenderComModeloPessoal(supabase, {
    lawyerId: opts.userId,
    officeId: opts.officeId,
    modeloId: salvo.modelo.id,
    nomeModelo: salvo.modelo.nome,
    tipoPeca: 'peticao',
    beneficio: input.beneficio,
    previewTexto: salvo.modelo.preview_clone || salvo.modelo.conteudo,
    usosCount: 0,
  })

  const nRegras = (salvo.modelo.regras_secoes || []).length
  return {
    ok: true,
    modelo: salvo.modelo,
    mensagem: `Modelo “${salvo.modelo.nome}” criado e salvo em Modelos do escritório${
      nRegras ? ` (${nRegras} regra(s) de seção para a IA)` : ''
    }. Correções futuras passam pela fila de aprovação.`,
  }
}

import 'server-only'

/**
 * Gera petição Seguro-Defeso pelo chat — mesmo motor do formulário (matriz V3).
 * Parada única + «Gerar»; sem cartão Confirmar.
 */

import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'
import {
  avisoDadosTesteSeguroDefeso,
  faltamFigurasSeguroDefeso,
  linhaAssumidosSimNao,
} from '@/lib/seguro-defeso/normalizar-campos-chat'
import {
  prepararGeracaoSeguroDefesoChat,
  type FaltanteSeguroDefeso,
  type InputPrepararSeguroDefesoChat,
} from '@/lib/seguro-defeso/preparar-chat'
import { tituloDocumentoSeguroDefeso } from '@/lib/seguro-defeso/nomes'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'
import { chamarGerarDocumento } from '@/lib/chat-acoes/peticoes/api'

export type InputGerarPeticaoSeguroDefeso = InputPrepararSeguroDefesoChat
export type { FaltanteSeguroDefeso }

export {
  prepararGeracaoSeguroDefesoChat,
  resumoConfirmacaoSeguroDefeso,
} from '@/lib/seguro-defeso/preparar-chat'

export async function gerarPeticaoSeguroDefesoPeloChat(
  supabase: ChatAcoesSupabase,
  opts: {
    input: InputGerarPeticaoSeguroDefeso
    userId: string
    conversationId?: string | null
    pedidoGerar?: boolean
  },
): Promise<
  | {
      ok: true
      status: 'faltando'
      mensagem: string
      faltantes: FaltanteSeguroDefeso[]
      assumirNao: string[]
      rascunho: Record<string, string>
      perguntarFolha?: boolean
    }
  | {
      ok: true
      status: 'gerado'
      documentId: string | null
      title: string
      agentType: string
      formData: Record<string, string>
      texto: string
      resumo: { nome: string; der: string; valor: string }
      avisoTeste: string | null
      avisoFiguras: string | null
      assumidos: string[]
      linhaAssumidos: string | null
      mensagem: string
      hrefResultado: string
    }
  | {
      ok: false
      codigo: 'validacao' | 'erro' | 'unauthorized'
      mensagem: string
      formData?: Record<string, string>
      resumo?: { nome: string; der: string; valor: string }
    }
> {
  const prep = prepararGeracaoSeguroDefesoChat(opts.input, {
    pedidoGerar: opts.pedidoGerar,
  })

  if (prep.status === 'parada' || prep.status === 'bloqueio_obrigatorios') {
    return {
      ok: true,
      status: 'faltando',
      mensagem: prep.mensagem,
      faltantes: prep.faltantes,
      assumirNao:
        prep.status === 'parada' ? prep.assumirNao : [],
      rascunho: prep.rascunho,
      perguntarFolha:
        prep.status === 'parada' ? prep.perguntarFolha : false,
    }
  }

  const merged = prep.form
  const gerado = await chamarGerarDocumento({
    supabase,
    userId: opts.userId,
    body: {
      agentType: AGENT_SEGURO_DEFESO,
      formData: merged,
      clientId: opts.input.cliente_id?.trim() || null,
      clientName:
        opts.input.cliente_nome?.trim() || merged.nome?.trim() || null,
      usarMemoria: false,
      ignorarAvisos: true,
      cienciaAlertas: true,
    },
  })

  if (!gerado.ok) {
    const codigo =
      gerado.codigo === 'unauthorized' ? 'unauthorized' : 'erro'
    const mensagem =
      codigo === 'unauthorized'
        ? 'Sessão expirada. Faça login de novo.'
        : 'Não consegui gerar a petição. Tente de novo.'
    return {
      ok: false,
      codigo,
      mensagem,
      formData: merged,
      resumo: prep.resumo,
    }
  }

  const title =
    gerado.title || tituloDocumentoSeguroDefeso(merged.nome || 'Cliente')
  const resumo = prep.resumo
  const avisoTeste = avisoDadosTesteSeguroDefeso(merged)
  const avisoFiguras = faltamFigurasSeguroDefeso(merged)
    ? 'Gerada sem as Figuras 01 e 02 — você pode anexá-las depois.'
    : null

  const documentId = gerado.documentId
  const hrefResultado = documentId ? `/documentos/${documentId}` : '/documentos'

  const linhaAssumidos = linhaAssumidosSimNao(prep.assumidos)
  // Mensagem curta para o texto do chat; avisos ficam só no cartão.
  const mensagem = 'Prontos: petição e folha de rosto'

  return {
    ok: true,
    status: 'gerado',
    documentId,
    title,
    agentType: AGENT_SEGURO_DEFESO,
    formData: merged,
    texto: gerado.texto,
    resumo,
    avisoTeste,
    avisoFiguras,
    assumidos: prep.assumidos,
    linhaAssumidos,
    mensagem,
    hrefResultado,
  }
}
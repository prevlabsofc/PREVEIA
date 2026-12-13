import 'server-only'

/**
 * Gera kit contrato + procuração certa a partir dos modelos base.
 * Não consome cota (preenchimento sem IA).
 */

import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'
import { gerarKitCliente } from '@/lib/modelos/gerar-kit-server'
import { mensagemCamposFaltantes } from '@/lib/modelos/campos-faltantes'
import type { TipoProcuracao } from '@/lib/modelos/tipos-base'

export type InputGerarDocumentosCliente = {
  cliente_id?: string | null
  beneficio?: string | null
  forcar_procuracao?: string | null
  permitir_vazios?: boolean | null
  confirmar_campos_faltantes?: boolean | null
}

export type ResultadoGerarDocumentos =
  | {
      ok: true
      mensagem: string
      href: string
      hrefLabel: string
      dados: Record<string, unknown>
    }
  | {
      ok: false
      codigo: 'validacao' | 'nao_encontrado' | 'erro'
      mensagem: string
      dados?: Record<string, unknown>
    }

const PROCURACOES: TipoProcuracao[] = [
  'procuracao-adulto',
  'procuracao-a-rogo',
  'procuracao-menor-incapaz',
]

function parseForcar(raw: string | null | undefined): TipoProcuracao | null {
  const s = String(raw || '').trim()
  if ((PROCURACOES as string[]).includes(s)) return s as TipoProcuracao
  return null
}

export async function gerarDocumentosClienteChat(
  supabase: ChatAcoesSupabase,
  opts: {
    userId: string
    officeId: string | null
    input: InputGerarDocumentosCliente
  },
): Promise<ResultadoGerarDocumentos> {
  const clientId = String(opts.input.cliente_id || '').trim()
  if (!clientId) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem:
        'Cliente não vinculado. Quer cadastrar ou vincular um cliente a esta conversa?',
    }
  }

  const result = await gerarKitCliente({
    supabase,
    userId: opts.userId,
    officeId: opts.officeId,
    clientId,
    beneficio: opts.input.beneficio || undefined,
    forcarProcuracao: parseForcar(opts.input.forcar_procuracao),
    permitirVazios: opts.input.permitir_vazios === true,
    confirmarCamposFaltantes: opts.input.confirmar_campos_faltantes === true,
  })

  if (!result.ok) {
    if (result.codigo === 'campos' && result.faltando) {
      return {
        ok: false,
        codigo: 'validacao',
        mensagem: mensagemCamposFaltantes(result.faltando),
        dados: {
          faltando: result.faltando,
          ui: 'campos_faltantes_modelos',
          cliente_id: clientId,
        },
      }
    }
    if (result.codigo === 'ambiguo') {
      return {
        ok: false,
        codigo: 'validacao',
        mensagem: result.mensagem,
        dados: {
          opcoes: result.opcoes,
          ui: 'escolher_procuracao',
          cliente_id: clientId,
        },
      }
    }
    return {
      ok: false,
      codigo: result.codigo === 'sem_modelo' ? 'erro' : 'validacao',
      mensagem: result.mensagem,
    }
  }

  const links = result.documentos
    .map((d) => `• ${d.titulo}: ${d.href}`)
    .join('\n')

  return {
    ok: true,
    mensagem: `${result.mensagem}\n\n${links}`,
    href: result.documentos[0]?.href || '/modelos-prontos',
    hrefLabel: 'Abrir contrato no editor',
    dados: {
      ui: 'kit_documentos',
      documentos: result.documentos,
      procuracao: result.procuracao,
      faltando: result.faltando,
    },
  }
}

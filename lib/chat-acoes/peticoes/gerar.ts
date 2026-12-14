import 'server-only'

/**
 * Montagem do payload e geração de petição via /api/gerar-documento.
 */

import {
  detectarAgenteDeTexto,
  encontrarAgentePorKey,
} from '@/lib/ia/detectar-agente'
import type { ChatAcoesSupabase } from '@/lib/chat-acoes/tipos'
import {
  carregarResumosAnexos,
  montarBlocoResumosAnexos,
} from '@/lib/chat-acoes/peticoes/anexos'
import { chamarGerarDocumento } from '@/lib/chat-acoes/peticoes/api'
import {
  avaliarRegrasElegibilidade,
  mensagemChatRegras,
  podeGerarComRegras,
  type ClienteRegrasPeticao,
} from '@/lib/peticoes/regras-elegibilidade'
import { logAvisoPeticaoIgnorado } from '@/lib/peticoes/log-aviso-ignorado'

export type InputGerarPeticaoChat = {
  cliente_id?: string | null
  cliente_nome?: string | null
  /** Chave do agente (ex.: salario-maternidade-rural) ou nome do benefício. */
  agente?: string | null
  beneficio?: string | null
  fatos?: string | null
  der?: string | null
  nb?: string | null
  documentos?: string | string[] | null
  observacoes?: string | null
  form_data?: Record<string, string | number | boolean | null> | null
  anexos_paths?: string[] | null
  /** true = usuário confirmou "gerar mesmo assim" após avisos jurídicos. */
  ignorar_avisos?: boolean | null
}

export function camposFaltandoGerarPeticao(
  input: InputGerarPeticaoChat,
): string[] {
  const faltam: string[] = []
  if (!(input.cliente_id || '').trim() && !(input.cliente_nome || '').trim()) {
    faltam.push('cliente (id ou nome)')
  }
  const agente = (input.agente || input.beneficio || '').trim()
  if (!agente) faltam.push('benefício/tipo de petição (agente)')
  if (!(input.fatos || '').trim()) faltam.push('fatos do caso')
  return faltam
}

export function resolverAgentType(input: InputGerarPeticaoChat): string | null {
  const raw = (input.agente || input.beneficio || '').trim()
  if (!raw) return null
  const porKey = encontrarAgentePorKey(raw)
  if (porKey) return porKey.agentKey
  const porTexto = detectarAgenteDeTexto(raw)
  if (porTexto?.agentKey) return porTexto.agentKey
  // Aceita chave literal se parecer slug
  if (/^[a-z0-9]+(?:-[a-z0-9]+)+$/i.test(raw)) return raw.toLowerCase()
  return null
}

function listaDocumentos(raw: string | string[] | null | undefined): string[] {
  if (!raw) return []
  if (Array.isArray(raw)) {
    return raw.map((d) => String(d || '').trim()).filter(Boolean)
  }
  return String(raw)
    .split(/[,;\n]+/)
    .map((d) => d.trim())
    .filter(Boolean)
}

export async function gerarPeticaoPeloChat(
  supabase: ChatAcoesSupabase,
  opts: {
    input: InputGerarPeticaoChat
    userId: string
    conversationId?: string | null
  },
): Promise<
  | {
      ok: true
      documentId: string | null
      title: string | null
      agentType: string
      mensagem: string
    }
  | { ok: false; codigo: 'validacao' | 'erro' | 'unauthorized'; mensagem: string }
> {
  const faltam = camposFaltandoGerarPeticao(opts.input)
  if (faltam.length) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem: `Para gerar a petição, ainda preciso de: ${faltam.join(', ')}. Pergunte de forma curta.`,
    }
  }

  const agentType = resolverAgentType(opts.input)
  if (!agentType) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem:
        'Não reconheci o tipo de petição/benefício. Informe a chave do agente (ex.: salario-maternidade-rural) ou o nome do benefício.',
    }
  }

  const formExtra = opts.input.form_data || {}
  let clienteRegras: ClienteRegrasPeticao | null = null
  const clienteId = (opts.input.cliente_id || '').trim()
  if (clienteId) {
    const { data: cliRow } = await supabase
      .from('clients')
      .select('sexo, cpf, birth_date, email, cep, state, name')
      .eq('id', clienteId)
      .maybeSingle()
    if (cliRow) {
      clienteRegras = {
        name: cliRow.name,
        sexo: cliRow.sexo,
        cpf: cliRow.cpf,
        birth_date: cliRow.birth_date,
        email: cliRow.email,
        cep: cliRow.cep,
        state: cliRow.state,
      }
    }
  }

  const formParaRegras: Record<string, unknown> = {
    ...formExtra,
    der: opts.input.der || formExtra.der || '',
    nb: opts.input.nb || formExtra.nb || '',
  }
  if (clienteRegras?.name && !formParaRegras.nome) {
    formParaRegras.nome = clienteRegras.name
  }

  const ignorarAvisos = opts.input.ignorar_avisos === true
  const regras = avaliarRegrasElegibilidade(
    agentType,
    formParaRegras,
    clienteRegras,
  )
  if (!podeGerarComRegras(regras, { ignorarAvisos })) {
    return {
      ok: false,
      codigo: 'validacao',
      mensagem: mensagemChatRegras(regras),
    }
  }
  if (ignorarAvisos && regras.avisos.length > 0) {
    const { data: auth } = await supabase.auth.getUser()
    const uid = auth?.user?.id
    if (uid) {
      await logAvisoPeticaoIgnorado(supabase, {
        lawyerId: uid,
        agentType,
        avisos: regras.avisos,
      })
    }
  }

  const resumos = await carregarResumosAnexos(supabase, {
    conversationId: opts.conversationId,
    clientId: opts.input.cliente_id,
    storagePaths: opts.input.anexos_paths,
  })
  const blocoAnexos = montarBlocoResumosAnexos(resumos)

  const docs = listaDocumentos(opts.input.documentos)
  const formData: Record<string, unknown> = {
    ...formExtra,
    fatos: opts.input.fatos || formExtra.fatos || '',
    der: opts.input.der || formExtra.der || '',
    nb: opts.input.nb || formExtra.nb || '',
    provas: docs.length
      ? docs
      : Array.isArray(formExtra.provas)
        ? formExtra.provas
        : [],
    contexto: [
      String(opts.input.fatos || '').trim(),
      opts.input.der ? `DER: ${opts.input.der}` : '',
      opts.input.nb ? `NB: ${opts.input.nb}` : '',
      docs.length ? `Documentos informados: ${docs.join('; ')}` : '',
      blocoAnexos,
    ]
      .filter(Boolean)
      .join('\n\n'),
  }

  const gerado = await chamarGerarDocumento({
    supabase,
    userId: opts.userId,
    body: {
      agentType,
      formData,
      clientId: opts.input.cliente_id?.trim() || null,
      clientName: opts.input.cliente_nome?.trim() || null,
      observacoes: opts.input.observacoes?.trim() || null,
      usarMemoria: true,
      ignorarAvisos,
      cienciaAlertas: ignorarAvisos,
    },
  })

  if (!gerado.ok) {
    return {
      ok: false,
      codigo: gerado.codigo === 'unauthorized' ? 'unauthorized' : 'erro',
      mensagem:
        gerado.codigo === 'unauthorized'
          ? 'Sessão expirada. Faça login de novo.'
          : gerado.mensagem,
    }
  }

  const titulo = gerado.title || agentType
  const idParte = gerado.documentId
    ? ` Documento salvo (${gerado.documentId.slice(0, 8)}…).`
    : ''
  const aviso = gerado.memoriaAviso ? ` ${gerado.memoriaAviso}` : ''
  const anexosParte = resumos.length
    ? ` Usei ${resumos.length} resumo(s) de anexo(s).`
    : ''

  return {
    ok: true,
    documentId: gerado.documentId,
    title: titulo,
    agentType,
    mensagem: `Petição gerada: “${titulo}”.${idParte}${anexosParte} Segue o fluxo de revisão/download do app.${aviso}`.trim(),
  }
}

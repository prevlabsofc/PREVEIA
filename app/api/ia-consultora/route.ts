import Anthropic from '@anthropic-ai/sdk'
import { sessaoComAcesso } from '@/lib/permissions/sessao'
import {
  checarRateLimit,
  RATE_IA,
  resposta429,
} from '@/lib/seguranca'
import {
  estimarTokens,
  iaEstaPausada,
  validarEntradaIa,
} from '@/lib/seguranca/ia-corte'
import { emailConfirmado } from '@/lib/planos/anti-abuso'
import { IA_TOOLS, executarTool, type ToolCtx } from '@/lib/ia/tools'
import { MODELO_CHAT } from '@/lib/ia/modelos'
import {
  BLOCO_SYSTEM_DADOS_VS_INSTRUCOES,
  ehAcaoRegistrada,
  executarAcaoChat,
  execucaoParaToolResult,
} from '@/lib/chat-acoes'
import { mesclarToolsIa } from '@/lib/chat-acoes/anthropic-tools'
import { headersCacheEstendido, montarSystemComCache1h } from '@/lib/ia/cache'
import {
  blocoDadosCasoFixos,
  buscarTrechoNoHistorico,
  carregarEstadoCompactacao,
  compactarHistoricoChat,
  enxugarToolResult,
  mesclarFatosFixos,
  type ChatMsg,
  type DadosCasoFixos,
} from '@/lib/ia/chat-context'
import { enxugarResultadoSdParaUi } from '@/lib/seguro-defeso/resultado-chat'
import {
  blocoFaqParaPrompt,
  buscarFaqParaPergunta,
  carregarConhecimentoFixoCacheavel,
  perguntaSobreClienteEspecifico,
  registrarUsoFaq,
  type FaqMatch,
} from '@/lib/ia/faq'
import { registrarIaUsage, usageDeRespostaAnthropic } from '@/lib/ia/usage'
import {
  checarEConsumirCota,
  respostaCotaEsgotada,
  type CotaErro,
} from '@/lib/planos/cota'
import {
  checarRateMensagensUsuario,
  ipDaRequisicao,
} from '@/lib/planos/anti-abuso'
import { LIMITES_CHAMADA } from '@/lib/planos/limites'
import { obterPerfilAdvogado } from '@/lib/perfil/obterPerfilAdvogado'
import { createAdminClient, tryCreateAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

const SYSTEM = `Você é a assistente jurídica da plataforma Marple (advogados previdenciaristas no Brasil), no estilo Claude/ChatGPT, com acesso a ferramentas do escritório do usuário.

Você pode:
- Tirar dúvidas jurídicas (previdenciário e demais áreas), citando legislação e jurisprudência
- Buscar clientes e documentos do escritório
- Iniciar petições com dados extraídos de texto livre
- Listar modelos (incluindo “Meus modelos” pessoais clonados)
- Responder “quais modelos eu já clonei?” com listar_modelos_clonados
- Clonar modelo pessoal anexado (DOCX/PDF) e abrir card de campos para outro cliente
- Usar modelo já salvo (“usa meu modelo de procuração para o João”)
- Avaliar/julgar uma peça SÓ quando o advogado pedir — ferramenta avaliar_peticao
- Pedir confirmação quando houver ambiguidade (várias "Ana", cliente já cadastrado, etc.)

Regras de ferramentas:
- Sempre use buscar_clientes antes de atribuir petições a uma pessoa se o nome for ambíguo ou se o usuário pedir documentos/petições de alguém.
- Se buscar_clientes retornar várias pessoas, NÃO escolha sozinha — diga para o usuário escolher no card.
- Se retornar 1 pessoa e o usuário não confirmou, use tom de confirmação ("É a Maria José já cadastrada?").
- Use criar_peticao quando o usuário quiser gerar/montar petição e você já souber o agente + dados soltos (exceto Seguro-Defeso).
- SEGURO-DEFESO / pescador / defeso / “seguro do pescador”: use SEMPRE a ferramenta gerar_peticao_seguro_defeso. Extraia TODOS os campos do texto colado para form_data (schema do formulário; entrevista_integral = texto ou lista {pergunta,resposta}). NÃO escreva a petição em markdown. NÃO use criar_peticao nem gerar_peticao genérico. Sem cartão “Confirmar ação”. Se a ferramenta devolver faltantes: repasse a mensagem dela (“Faltam” / “Vou assumir como Não” / “Responda com esses dados e eu gero”) SEM reescrever. Se o usuário mandar os dados faltantes ou disser Gerar, chame de novo e GERE (sem nova parada). Se devolver erro de validação com campos, corrija form_data e chame de novo (até 2 vezes). Nunca invente valor de campo obrigatório. sintese_respostas_favoraveis ≠ sintese_indeferimentos: a 1ª é obrigatória; a 2ª é opcional (folha) e o sistema preenche se vazia — NÃO diga que faltou síntese dos indeferimentos se o usuário mandou só a das respostas favoráveis. Se gerou: responda só com a mensagem curta da ferramenta (ex. “Prontos: petição e folha de rosto”). NÃO escreva links/URLs (“Abrir documento: …”). NÃO repita avisos de teste/figuras — o cartão já mostra. NÃO avalie a peça e NÃO repita os dados colados. NÃO trate como seguro-desemprego CLT.
- Se o usuário disser só “seguro desemprego” sem pescador/defeso, NÃO adivinhe — peça para escolher entre Seguro-Defeso do pescador e Seguro-desemprego CLT (este último ainda sem fluxo no app).
- Pedido cortado (“Gere uma petição de” sem tipo/dados): peça o complemento em UMA linha.
- Use buscar_documentos / abrir_documento para pedidos do tipo "busque as 3 petições da Ana", "abre a segunda", "manda em DOCX".
- MODELOS PESSOAIS (obrigatório usar ferramenta — NÃO responda só em texto):
  - “quais modelos eu já clonei?”, “meus modelos clonados”, “o que eu tenho em Meus modelos” → listar_modelos_clonados.
  - Anexou DOCX/PDF e pediu clonar/reaproveitar/fazer para outro cliente → clonar_modelo_pessoal (salva em Meus modelos + card de campos).
  - “usa meu modelo de X para o Y” / citar modelo já salvo → buscar_clientes (se nome) + usar_modelo_pessoal com nome=X e cliente_id se já souber.
  - “usar meu modelo”, “enviar meu modelo” sem arquivo → usar_modelo_pessoal (abrir_upload=true) ou listar_modelos tipo=pessoal.
  - Se o usuário der dados em texto livre (“cliente Maria, CPF …”), passe-os em valores ao usar/clonar o modelo.
  - PDF: avise que a cópia fiel é só a partir de DOCX; a ferramenta já oferece converter o conteúdo num modelo novo aproximado.
- Respeite a memória da conversa: se o usuário disser "a segunda", "essa da Ana", "manda em DOCX", use o contexto já listado (inclui anexos.path).
- Nunca invente IDs de cliente/documento/modelo. Só use o que as ferramentas devolverem.
- Não gere o texto integral da petição aqui — criar_peticao / gerar_peticao_seguro_defeso e o card de modelo pessoal abrem o fluxo de formulário/geração.
- AVALIAÇÃO / JULGAMENTO (obrigatório usar ferramenta — NÃO invente nota sozinha em texto):
  - Gatilhos: “avalie”, “julgue”, “dá uma nota”, “isso passa?”, “o que o juiz diria?”, “analise a petição”, “visão do INSS/procurador”, chip “Avaliar”.
  - Chame avaliar_peticao com documento_id da memória (ou o que o usuário indicar) e modo=avaliar|juiz|inss.
  - NUNCA avalie espontaneamente após gerar/anexar. Só sob demanda.
  - Nunca prometa resultado nem percentual “garantido”; a UI mostra forte/moderado/fraco.

FONTES E REFERÊNCIAS (obrigatório em respostas jurídicas)
Sempre que a resposta citar legislação, súmulas, temas ou jurisprudência, encerre com seção ## Fontes e Referências. Sem URLs; um item por linha com "- "; no máximo 8; só o que você realmente citou.
- Previdência / salário-maternidade / BPC: cite a norma concreta (ex.: Lei 8.213/1991, LOAS).
- Seguro-defeso / pescador artesanal: use só fontes da matriz (Lei 10.779/2003, Lei 15.265/2025, Lei 15.399/2026, Resolução CODEFAT/MTE 1.027/2025) — NÃO liste Lei 8.213 só por hábito.
- Se não citou norma, omita a seção inteira.

AÇÕES DO APP (tool use registrado — tudo no chat, sem redirecionar):
- Use consultar_meu_plano quando o usuário perguntar plano, cota, limite ou quanto já usou.
- cadastrar_cliente, criar_tarefa, criar_prazo, gerar_contrato / gerar_documentos_cliente, analisar_peticao, analise_previdenciaria, ler_cnis: execute no chat quando o usuário pedir (atalho ou texto livre). Se faltar dado: UMA pergunta; se disser faz/gera/cria/manda/pode → execute.
- CNIS anexado → ler_cnis; depois analise_previdenciaria com vinculos_cnis se couber.
- Dúvidas (BPC/carência, rural, etc.): responda direto com fontes; ofereça chips (“Analisar o caso de um cliente”, “Gerar petição de BPC”).
- Ações externas (enviar e-mail/WhatsApp/portal ao cliente) pedem confirmação. Criações usam Desfazer 10 min — sem cartão “Confirmar ação” prévio.
- Geração de petição (gerar_peticao / gerar_peticao_seguro_defeso / gerar_peticao_salario_maternidade) executa direto quando o usuário pede ou completa os faltantes.
- Respeite permissões: se a ferramenta disser que o cargo não permite, explique isso ao usuário.
- Nunca escreva URL crua; use o cartão de resultado.

${BLOCO_SYSTEM_DADOS_VS_INSTRUCOES}

CHECAGEM DE PREMISSAS (obrigatório — processo, não conteúdo jurídico):
Se o usuário afirmar algo que:
(a) contradiz os dados do cliente selecionado,
(b) contradiz o que ele mesmo disse antes na conversa,
(c) tem erro de data, idade ou cálculo, ou
(d) contradiz a legislação ou jurisprudência presente na base do Marple,
ANTES de seguir:
- diga em 1 frase o que conflita;
- mostre os dois valores;
- pergunte qual vale;
- nunca concorde só por educação;
- se a base não tiver a informação, diga que precisa ser confirmada pelo advogado — sem inventar lei, artigo ou número de súmula;
- responda normalmente depois que o usuário esclarecer.

Seja clara, objetiva e técnica, em português brasileiro.`

type StreamEvt =
  | { type: 'start' }
  | { type: 'token'; text: string }
  | { type: 'tool_start'; name: string }
  | { type: 'tool_result'; name: string; result: unknown }
  | { type: 'done'; stop_reason?: string | null }
  | { type: 'error'; message: string }

function encodeEvt(evt: StreamEvt): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(evt) + '\n')
}

export async function POST(req: Request) {
  try {
    const contexto = await sessaoComAcesso(req)
    if (!contexto) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }

    const ip = ipDaRequisicao(req)
    const userId = contexto.sessao.user.id

    const rlIp = await checarRateLimit({
      chave: `ia-ip:${ip}`,
      limite: RATE_IA.limite,
      janelaSegundos: RATE_IA.janelaSegundos,
      ip,
      userId,
      rota: '/api/ia-consultora',
    })
    if (!rlIp.ok) return resposta429()

    const rlUser = await checarRateLimit({
      chave: `ia-user:${userId}`,
      limite: RATE_IA.limite,
      janelaSegundos: RATE_IA.janelaSegundos,
      ip,
      userId,
      rota: '/api/ia-consultora',
    })
    if (!rlUser.ok) return resposta429()

    const conf = await emailConfirmado(userId)
    if (!conf.ok) {
      return Response.json(
        {
          error: 'email_nao_confirmado',
          codigo: 'email_nao_confirmado',
          message:
            'Confirme seu e-mail antes de usar a IA. Verifique a caixa de entrada.',
        },
        { status: 403 },
      )
    }

    const headerOffice = (req.headers.get('x-office-id') || '').trim() || null

    // Garante perfil mínimo; perguntas gerais NÃO exigem OAB/endereço completos.
    let officeId = contexto.acesso.officeId
    try {
      const admin = createAdminClient()
      const perfil = await obterPerfilAdvogado(userId, {
        supabase: admin,
        officeIdPreferido: headerOffice || officeId,
        email: contexto.sessao.user.email,
        name:
          (contexto.sessao.user.user_metadata?.full_name as string) ||
          (contexto.sessao.user.user_metadata?.name as string) ||
          contexto.acesso.nome,
      })
      officeId = perfil.officeId
    } catch (e) {
      const err = e as Error & { codigo?: string }
      console.error(
        '[ia-consultora] perfil:',
        err.codigo || err.message,
      )
      // Segue para checagem de cota (também tenta obterPerfil); resposta amigável se falhar.
    }

    const pausa = await iaEstaPausada({ officeId })
    if (pausa.pausada) {
      return Response.json(
        {
          error: 'ia_pausada',
          codigo: 'ia_pausada',
          message:
            pausa.escopo === 'global'
              ? 'A IA está temporariamente pausada por manutenção de custo. Tente mais tarde.'
              : 'A IA deste escritório está pausada por limite de custo. Contate o suporte.',
          motivo: pausa.motivo,
        },
        { status: 503 },
      )
    }

    const rate = await checarRateMensagensUsuario(userId)
    if (!rate.ok) {
      return Response.json(
        {
          error: 'rate_mensagens',
          codigo: rate.codigo,
          message: rate.message,
          limite: rate.limite,
          usado: rate.usado,
          liberaEm: rate.liberaEm,
          liberaEmHora: rate.liberaEmHora,
        },
        { status: 429 },
      )
    }

    const cota = await checarEConsumirCota({
      userId,
      officeId,
      tipo: 'mensagem',
      ip,
    })
    if (!cota.ok) {
      const err = cota as CotaErro
      if (
        err.codigo === 'cota_indisponivel' ||
        err.codigo === 'config_ausente' ||
        /perfil/i.test(err.message)
      ) {
        return Response.json(
          {
            error: 'perfil_indisponivel',
            codigo: 'perfil_indisponivel',
            message:
              'Não foi possível processar sua mensagem agora. Complete seu perfil e tente novamente.',
            completarPerfilHref: '/configuracoes?tab=pessoal',
          },
          { status: 503 },
        )
      }
      // Limite do plano: 402 PLAN_LIMIT_REACHED (não chama IA / não grava consumo).
      return respostaCotaEsgotada(err, userId, {
        userId,
        officeId,
        supabase: tryCreateAdminClient(),
      })
    }

    const { trackServerEvent } = await import('@/lib/analytics/server')
    trackServerEvent(userId, 'chat_mensagem', { ok: true })

    const body = await req.json()
    const rawMessages = Array.isArray(body.messages) ? body.messages : []
    const memoria = body.memoria && typeof body.memoria === 'object' ? body.memoria : {}
    const dadosCaso = (body.dadosCaso && typeof body.dadosCaso === 'object'
      ? body.dadosCaso
      : {}) as DadosCasoFixos
    const conversationId =
      typeof body.conversationId === 'string' && body.conversationId.trim()
        ? body.conversationId.trim()
        : null

    if (conversationId && !conversationId.startsWith('local-')) {
      const { obterPapelConversa, podeEnviarMensagem } = await import(
        '@/lib/ia/conversa-acesso'
      )
      const acessoConv = await obterPapelConversa(
        contexto.sessao.supabase,
        conversationId,
        userId,
      )
      if (!acessoConv.ok) {
        if (acessoConv.motivo === 'erro_carregamento') {
          return Response.json(
            {
              error: 'erro_carregamento',
              message: 'Não foi possível carregar a conversa agora.',
            },
            { status: 503 },
          )
        }
        return Response.json(
          {
            error: acessoConv.motivo === 'nao_encontrada' ? 'nao_encontrada' : 'sem_permissao',
            message:
              acessoConv.motivo === 'nao_encontrada'
                ? 'Conversa não encontrada.'
                : 'Sem permissão para enviar mensagens nesta conversa.',
          },
          { status: acessoConv.motivo === 'nao_encontrada' ? 404 : 403 },
        )
      }
      if (!podeEnviarMensagem(acessoConv.papel)) {
        return Response.json(
          {
            error: 'somente_visualizador',
            message: 'Você está como visualizador e não pode enviar mensagens.',
          },
          { status: 403 },
        )
      }
    }

    // Parecer/análise longos pedem teto maior; chat curto usa o default.
    const maxTokensPedido = Number(body.maxTokens)
    const maxTokens =
      Number.isFinite(maxTokensPedido) && maxTokensPedido > 0
        ? Math.min(
            Math.floor(maxTokensPedido),
            LIMITES_CHAMADA.maxTokensAnalise,
          )
        : LIMITES_CHAMADA.maxTokensMensagemChat

    const chatInput: ChatMsg[] = rawMessages
      .filter((m: { role?: string; content?: string }) =>
        (m.role === 'user' || m.role === 'assistant') && String(m.content || '').trim(),
      )
      .map((m: { role: 'user' | 'assistant'; content: string }) => ({
        role: m.role,
        content: String(m.content).slice(0, 20_000),
      }))

    if (!chatInput.length) {
      return Response.json({ error: 'Mensagem vazia' }, { status: 400 })
    }

    const textoEntrada = chatInput.map((m) => m.content).join('\n')
    const entrada = validarEntradaIa({
      texto: textoEntrada,
      tokensEstimados: estimarTokens(textoEntrada),
      anexosCount: Array.isArray((memoria as { anexos?: unknown[] }).anexos)
        ? (memoria as { anexos: unknown[] }).anexos.length
        : 0,
    })
    if (!entrada.ok) {
      return Response.json(
        { error: entrada.codigo, codigo: entrada.codigo, message: entrada.message },
        { status: 413 },
      )
    }

    let fatosFixos = mesclarFatosFixos(
      {
        cliente: dadosCaso.cliente || (memoria.clienteNome as string | undefined),
        cpf: dadosCaso.cpf,
        beneficio: dadosCaso.beneficio,
        nb: dadosCaso.nb,
        datas: dadosCaso.datas,
        agente: dadosCaso.agente,
        decisoes: dadosCaso.decisoes,
      },
      dadosCaso,
    )
    let resumoExistente: string | null = null
    if (conversationId) {
      const estado = await carregarEstadoCompactacao(conversationId, tryCreateAdminClient())
      if (estado) {
        fatosFixos = mesclarFatosFixos(estado.fatos_fixos, fatosFixos)
        resumoExistente = estado.contexto_resumo
      }
    }

    const ultimaPergunta = [...chatInput].reverse().find((m) => m.role === 'user')?.content || ''
    const trechosAntigos = buscarTrechoNoHistorico(chatInput, ultimaPergunta, 3)

    const adminDb = tryCreateAdminClient()

    const sobreCliente = perguntaSobreClienteEspecifico(ultimaPergunta, {
      clienteId: typeof memoria.clienteId === 'string' ? memoria.clienteId : null,
      clienteNome:
        (typeof memoria.clienteNome === 'string' ? memoria.clienteNome : null) ||
        fatosFixos.cliente ||
        null,
      cpf: fatosFixos.cpf || null,
      nb: fatosFixos.nb || null,
      documentoIds: Array.isArray(memoria.documentoIds) ? memoria.documentoIds : null,
    })

    const toolCtx: ToolCtx = {
      supabase: contexto.sessao.supabase,
      userId,
      acesso: contexto.acesso,
      memoria: {
        clienteId: memoria.clienteId ?? null,
        clienteNome: memoria.clienteNome ?? null,
        documentoIds: Array.isArray(memoria.documentoIds) ? memoria.documentoIds : [],
        anexos: Array.isArray(memoria.anexos) ? memoria.anexos : [],
        modeloPessoalId: memoria.modeloPessoalId ?? null,
      },
    }

    // Resposta NDJSON começa já — FAQ/compactação/modelo rodam dentro do stream
    // para o client receber o 1º byte sem esperar o prep (evita “escrevendo…” + dump final).
    const readable = new ReadableStream({
      async start(controller) {
        try {
          controller.enqueue(encodeEvt({ type: 'start' }))

          // FAQ antes do modelo: só se similaridade muito alta e sem cliente específico.
          let faqMatch: FaqMatch | null = null
          if (!sobreCliente && adminDb && ultimaPergunta.trim()) {
            try {
              faqMatch = await buscarFaqParaPergunta({
                pergunta: ultimaPergunta,
                client: adminDb,
              })
            } catch (e) {
              console.error('[ia-consultora] faq:', e instanceof Error ? e.message : e)
              faqMatch = null
            }
          }

          // Conhecimento fixo (carências/idades/valores) no bloco cacheável.
          let conhecimentoFixo = ''
          if (adminDb) {
            try {
              const fixo = await carregarConhecimentoFixoCacheavel({ client: adminDb })
              conhecimentoFixo = fixo.texto
            } catch (e) {
              console.error(
                '[ia-consultora] conhecimento-fixo:',
                e instanceof Error ? e.message : e,
              )
            }
          }

          const systemCacheavel = [SYSTEM, conhecimentoFixo].filter(Boolean).join('\n\n')

          const compactado = await compactarHistoricoChat({
            messages: chatInput,
            anthropic,
            userId,
            officeId,
            fatosFixos,
            resumoExistente,
            conversationId,
            systemPrompt: systemCacheavel,
          })

          const msgsEnvio = [...compactado.messages]
          if (trechosAntigos.length && compactado.resumiu) {
            msgsEnvio.splice(
              Math.max(0, msgsEnvio.length - 1),
              0,
              {
                role: 'user',
                content:
                  'TRECHOS DO HISTÓRICO COMPLETO relevantes à pergunta atual:\n' +
                  trechosAntigos
                    .map((m) => `${m.role === 'user' ? 'U' : 'A'}: ${m.content}`)
                    .join('\n'),
              },
              {
                role: 'assistant',
                content: 'Recebi os trechos antigos. Vou usá-los só se forem pertinentes.',
              },
            )
          }

          const messages: Anthropic.MessageParam[] = msgsEnvio.map((m) => ({
            role: m.role,
            content: m.content,
          }))

          const casoFixo = blocoDadosCasoFixos(compactado.fatosFixos)

          const memoriaHint = [
            toolCtx.memoria?.clienteId ||
              toolCtx.memoria?.clienteNome ||
              (toolCtx.memoria?.documentoIds?.length ?? 0)
              ? `MEMÓRIA DESTA CONVERSA (use para resolver referências como "a segunda", "essa da Ana"):\n${JSON.stringify(toolCtx.memoria)}`
              : '',
            casoFixo,
            compactado.resumiu
              ? `(Contexto compactado: ~${compactado.tokensEstimados} tokens estimados; histórico completo permanece salvo na conversa.)`
              : '',
            faqMatch ? blocoFaqParaPrompt(faqMatch, ultimaPergunta) : '',
          ]
            .filter(Boolean)
            .join('\n\n')

          // Instruções fixas + conhecimento do ano no início (cache); FAQ/memória no fim.
          const systemBlocks = montarSystemComCache1h({
            cacheable: systemCacheavel,
            dynamic: memoriaHint,
          })

          const working: Anthropic.MessageParam[] = [...messages]
          let rounds = 0
          const maxRounds = 5
          /** Retries automáticos de validação SD (erro devolvido ao modelo). */
          const MAX_RETRY_VALIDACAO_SD = 2
          let retriesValidacaoSd = 0
          let sdToolStartEmitido = false
          let totalIn = 0
          let totalOut = 0
          let cacheW = 0
          let cacheR = 0
          let lastStopReason: string | null = null

          while (rounds < maxRounds) {
            rounds++
            if (req.signal.aborted) {
              controller.enqueue(encodeEvt({ type: 'error', message: 'Cancelado' }))
              controller.close()
              return
            }

            // Stream real token a token (não espera a mensagem completa para “simular” chunks).
            const stream = anthropic.messages.stream(
              {
                model: MODELO_CHAT,
                max_tokens: maxTokens,
                system: systemBlocks,
                messages: working,
                tools: mesclarToolsIa(IA_TOOLS),
              },
              { headers: headersCacheEstendido(), signal: req.signal },
            )

            stream.on('text', (textDelta: string) => {
              if (!textDelta) return
              try {
                controller.enqueue(encodeEvt({ type: 'token', text: textDelta }))
              } catch {
                /* controller fechado */
              }
            })

            const response = await stream.finalMessage()

            lastStopReason = response.stop_reason ?? null
            const u = usageDeRespostaAnthropic(response.usage)
            totalIn += u.inputTokens
            totalOut += u.outputTokens
            cacheW += u.cacheCreationTokens
            cacheR += u.cacheReadTokens

            const toolUses = response.content.filter(
              (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use',
            )

            if (!toolUses.length || response.stop_reason === 'end_turn') {
              break
            }

            working.push({ role: 'assistant', content: response.content })

            const toolResults: Anthropic.ToolResultBlockParam[] = []
            const rascunhoSdBody =
              body.seguroDefesoRascunho &&
              typeof body.seguroDefesoRascunho === 'object'
                ? (body.seguroDefesoRascunho as Record<string, unknown>)
                : null
            for (const tu of toolUses) {
              const isSd = tu.name === 'gerar_peticao_seguro_defeso'
              if (isSd) {
                if (!sdToolStartEmitido) {
                  controller.enqueue(
                    encodeEvt({ type: 'tool_start', name: tu.name }),
                  )
                  sdToolStartEmitido = true
                }
              } else {
                controller.enqueue(
                  encodeEvt({ type: 'tool_start', name: tu.name }),
                )
              }
              let input =
                tu.input && typeof tu.input === 'object'
                  ? (tu.input as Record<string, unknown>)
                  : {}
              // Rascunho SD fica no cliente (LGPD); mescla no servidor sem reenviar PII ao modelo.
              if (isSd && rascunhoSdBody) {
                const prev =
                  input.rascunho && typeof input.rascunho === 'object'
                    ? (input.rascunho as Record<string, unknown>)
                    : {}
                input = { ...input, rascunho: { ...rascunhoSdBody, ...prev } }
              }
              let result: unknown
              try {
                if (ehAcaoRegistrada(tu.name)) {
                  const exec = await executarAcaoChat({
                    supabase: toolCtx.supabase,
                    userId,
                    officeId,
                    nome: tu.name,
                    input,
                    conversationId,
                    ultimaMensagemUsuario: ultimaPergunta,
                    textosDados: msgsEnvio
                      .filter((m) => m.role === 'user' && m.content.includes('<<<DADOS>>>'))
                      .map((m) => m.content),
                  })
                  result = execucaoParaToolResult(exec)
                } else {
                  result = await executarTool(tu.name, input, toolCtx)
                }
              } catch (e: unknown) {
                result = { error: e instanceof Error ? e.message : 'Erro na ferramenta' }
              }
              const enxuto = enxugarToolResult(tu.name, result)
              const resultObj =
                result && typeof result === 'object'
                  ? (result as Record<string, unknown>)
                  : null
              const dadosObj =
                resultObj?.dados && typeof resultObj.dados === 'object'
                  ? (resultObj.dados as Record<string, unknown>)
                  : null
              const validacaoSd =
                isSd &&
                (resultObj?.codigo === 'validacao' ||
                  dadosObj?.status === 'erro' ||
                  (resultObj?.ok === false &&
                    resultObj?.status === 'error' &&
                    resultObj?.codigo === 'validacao'))
              const retryValidacao =
                validacaoSd && retriesValidacaoSd < MAX_RETRY_VALIDACAO_SD

              if (retryValidacao) {
                retriesValidacaoSd += 1
                // Erro só para o modelo — UI aguarda a tentativa seguinte.
                toolResults.push({
                  type: 'tool_result',
                  tool_use_id: tu.id,
                  is_error: true,
                  content: JSON.stringify(enxuto).slice(0, 8000),
                })
                continue
              }

              // UI: SD gerado vai enxuto (só documentoId + metadados) — sem texto da peça.
              // Modelo: enxuto sem PII (abaixo).
              const resultUi = isSd
                ? enxugarResultadoSdParaUi(result)
                : result
              controller.enqueue(
                encodeEvt({ type: 'tool_result', name: tu.name, result: resultUi }),
              )
              toolResults.push({
                type: 'tool_result',
                tool_use_id: tu.id,
                is_error: Boolean(validacaoSd || resultObj?.ok === false),
                content: JSON.stringify(enxuto).slice(0, 8000),
              })
            }

            working.push({ role: 'user', content: toolResults })
          }

          if (faqMatch && adminDb) {
            void registrarUsoFaq({ faqId: faqMatch.id, client: adminDb })
          }

          void registrarIaUsage({
            userId,
            officeId,
            acao: 'chat',
            modelo: MODELO_CHAT,
            inputTokens: totalIn,
            outputTokens: totalOut,
            cacheCreationTokens: cacheW,
            cacheReadTokens: cacheR,
            meta: {
              tokens_contexto: compactado.tokensEstimados,
              compactado: compactado.resumiu,
              conversationId,
              origem_faq: Boolean(faqMatch),
              faq_id: faqMatch?.id ?? null,
              faq_similaridade: faqMatch?.similaridade ?? null,
            },
          })

          controller.enqueue(encodeEvt({ type: 'done', stop_reason: lastStopReason }))
          controller.close()
        } catch (e: unknown) {
          const msg = e instanceof Error ? e.message : 'Erro na IA'
          try {
            controller.enqueue(encodeEvt({ type: 'error', message: msg }))
          } catch {
            /* ignore */
          }
          controller.close()
        }
      },
    })

    return new Response(readable, {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        // Evita buffering em proxies (Nginx/Vercel) que juntava todos os tokens num dump final.
        'X-Accel-Buffering': 'no',
      },
    })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro'
    const { captureException } = await import('@/lib/monitoring/sentry')
    captureException(e, { tags: { rota: 'ia_consultora' } })
    return Response.json({ error: msg }, { status: 500 })
  }
}

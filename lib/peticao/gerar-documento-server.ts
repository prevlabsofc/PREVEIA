import 'server-only'

import Anthropic from '@anthropic-ai/sdk'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { getSupabaseServiceRoleKey, getSupabaseUrl, normalizeAdminSupabaseError, supabaseAdmin } from '@/lib/supabase/admin'
import { cookies } from 'next/headers'
import { getSystemPromptParts } from '@/lib/agents'
import { temAcessoTotal } from '@/lib/permissions/cargos'
import { rateLimit } from '@/lib/rateLimit'
import { registrarContato } from '@/lib/registrar-contato'
import { gravarObservacaoAoGerarPeticao } from '@/lib/client-notes'
import {
  AGENT_SM_RURAL,
  ERRO_GERACAO_INTERROMPIDA,
  canonicalizarMarcadoresSm,
  posProcessarPeticaoSmRural,
  validarCompletudeSmRural,
} from '@/lib/peticao-sm-rural'
import { AGENT_SEGURO_DEFESO } from '@/lib/seguro-defeso/constantes'
import {
  dadosSeguroDefesoDoForm,
  montarConteudoSeguroDefeso,
  serializarConteudoSeguroDefeso,
} from '@/lib/seguro-defeso/montar-conteudo'
import {
  formSeguroDefesoTemErros,
  validarFormularioSeguroDefeso,
} from '@/lib/seguro-defeso/validar'
// Anexo V2: system prompt do fluxo (relatório / conferência). Nunca entra na peça/folha/downloads.
import { INSTRUCOES_IA_SEGURO_DEFESO_V2 } from '@/lib/seguro-defeso/instrucoes-ia'
import { isAgenteSalarioMaternidade } from '@/lib/agentes/catalogo'
import { normalizarCamposSmRuralLegados } from '@/lib/agentes/sm-rural-campos'
import {
  sexoBeneficiariaSmDeForm,
  sexoEfetivoBeneficiariaSm,
  tipoCasoSmFromForm,
  validarSexoBeneficiariaSmParto,
} from '@/lib/agentes/salario-maternidade-sexo'
import {
  avaliarRegrasElegibilidade,
  payload422Regras,
  podeGerarComRegras,
  type ClienteRegrasPeticao,
} from '@/lib/peticoes/regras-elegibilidade'
import { logAvisoPeticaoIgnorado } from '@/lib/peticoes/log-aviso-ignorado'
import {
  gerarDocumentoComContinuacao,
  gerarPeticaoSmRural,
  gerarTituloPeticaoHaiku,
  montarSystemComCache,
  MODELO_PETICAO,
  type GeracaoTiming,
} from '@/lib/gerar-documento-claude'
import { formatarSubsecaoUf, buscarSubsecao } from '@/lib/jurisdicao/subsecoes'
import {
  formatarEnderecoAutorPeticao,
  formatarMunicipioUfAutor,
} from '@/lib/formatar-endereco'
import { autoConcluirTarefasPorPeticao } from '@/lib/tasks-auto-concluir'
import {
  gerarContratoPorModelo,
  gerarProcuracaoPorModelo,
} from '@/lib/contratos/gerar-modelo'
import { dadosGeracaoContratoFromOrigem } from '@/lib/contratos/dados-formulario'
import { temInstrucoesPersonalizacaoIa } from '@/lib/contratos/instrucoes-ia'
import {
  ehContratoDocumento,
  ehProcuracaoDocumento,
} from '@/lib/contrato-honorarios'
import { mesclarAdvogadoComEscritorio } from '@/lib/escritorio'
import {
  agenteUsaPeticaoHibrida,
  gerarPeticaoHibrida,
} from '@/lib/peticoes/gerar-hibrida'
import { registrarIaUsage, type IaAcao } from '@/lib/ia/usage'
import { peticaoHibridaSmRuralAtiva } from '@/lib/peticoes/hibrida/flags'
import {
  gerarPeticaoHibridaSmRural,
  varsHibridaDeForm,
} from '@/lib/peticoes/hibrida/gerar'
import {
  gerarPeticaoPipelineHibrido,
  resolverPeticaoModo,
  type PeticaoModo,
} from '@/lib/ia/peticao'
import { dispararRevisaoEmBackground } from '@/lib/ia/revisao'
import { revisarLinguagemPeticao } from '@/lib/peticao/revisao-linguagem'
import { checarProntaDePrimeira } from '@/lib/peticao/pronta-de-primeira'
import { isPecaProcessual } from '@/lib/folha-rosto/classificar'
import { persistirFolhaNaGeracao } from '@/lib/folha-rosto/persistir-na-geracao'
import {
  CHAVE_FORM_AJUSTES_LINGUAGEM,
  CHAVE_FORM_POSICAO_FOLHA,
  POSICAO_FOLHA_PADRAO,
} from '@/lib/folha-rosto/posicao'
import {
  checarEConsumirCota,
  corpoCotaEsgotada,
} from '@/lib/planos/cota'
import { resumoMemoriaParaGeracao } from '@/lib/ia/memoria'
import type { Database } from '@/lib/supabase/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { after } from 'next/server'

/** Sessão já validada (ex.: tool do chat) — evita reauth por cookie/Bearer. */
export type AuthGerarDocumento = {
  supabase: SupabaseClient<Database>
  user: { id: string }
}

function createClientComBearer(
  url: string,
  anonKey: string,
  token: string,
): SupabaseClient<Database> {
  return createClient<Database>(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export type ProgressStage = 'analisando' | 'redigindo' | 'montando_pdf' | 'persistindo'

type StreamEvent =
  | { type: 'progress'; stage: ProgressStage; label: string }
  | { type: 'token'; text: string }
  | {
      type: 'done'
      timings: Record<string, number | null>
      logoDataUrl?: string | null
      title?: string | null
      documentId?: string | null
      memoriaAviso?: string | null
    }
  | {
      type: 'error'
      message: string
      codigo?: string
      tipo?: string
      usado?: number
      limite?: number
      label?: string
      escopoCota?: string
    }

function nowMs() {
  return typeof performance !== 'undefined' && performance.now
    ? performance.now()
    : Date.now()
}

function acaoIaPorAgentType(agentType: string): IaAcao {
  if (agentType === 'contrato' || agentType.startsWith('contrato-honorarios')) {
    return 'contrato'
  }
  if (
    agentType === 'procuracao' ||
    agentType === 'procuracao-inss' ||
    agentType.startsWith('procuracao')
  ) {
    return 'procuracao'
  }
  return 'peticao'
}

function emitirTextoEmFatias(
  text: string,
  onDelta?: (t: string) => void,
  size = 500,
) {
  if (!onDelta || !text) return
  for (let i = 0; i < text.length; i += size) {
    onDelta(text.slice(i, i + size))
  }
}

function provasDoFormulario(form: Record<string, unknown>): string[] {
  return Array.isArray(form.provas)
    ? form.provas.map((p) => String(p || '').trim()).filter(Boolean)
    : []
}

async function logoUrlToDataUrl(url: string | null | undefined): Promise<string | null> {
  const src = String(url || '').trim()
  if (!src || !/^https?:\/\//i.test(src)) return null
  const t0 = nowMs()
  console.time('[GERAR_DOCUMENTO] logo_data_url')
  try {
    const res = await fetch(src, {
      headers: { Accept: 'image/*,*/*' },
      cache: 'no-store',
    })
    if (!res.ok) {
      console.timeEnd('[GERAR_DOCUMENTO] logo_data_url')
      return null
    }
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length < 32 || buf.length > 4 * 1024 * 1024) {
      console.timeEnd('[GERAR_DOCUMENTO] logo_data_url')
      return null
    }
    let ct = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
    if (!ct.startsWith('image/')) {
      if (buf[0] === 0x89 && buf[1] === 0x50) ct = 'image/png'
      else if (buf[0] === 0xff && buf[1] === 0xd8) ct = 'image/jpeg'
      else if (buf[0] === 0x47 && buf[1] === 0x49) ct = 'image/gif'
      else if (buf[0] === 0x52 && buf[1] === 0x49) ct = 'image/webp'
      else ct = 'image/png'
    }
    console.timeEnd('[GERAR_DOCUMENTO] logo_data_url')
    console.log(
      `[GERAR_DOCUMENTO] logo_data_url ok em ${Math.round(nowMs() - t0)}ms (${buf.length} bytes)`,
    )
    return `data:${ct};base64,${buf.toString('base64')}`
  } catch (err) {
    console.timeEnd('[GERAR_DOCUMENTO] logo_data_url')
    console.warn('[GERAR_DOCUMENTO] logo_data_url falhou:', err)
    return null
  }
}

export async function handleGerarDocumento(
  request: Request,
  authExterna?: AuthGerarDocumento,
) {
  const wall0 = nowMs()
  console.time('[GERAR_DOCUMENTO] request_total')

  try {
    let body: Record<string, unknown>
    try {
      body = (await request.json()) as Record<string, unknown>
    } catch {
      return Response.json(
        {
          error:
            'Body JSON inválido. Envie application/json com agentType, formData e clientId/clientName.',
        },
        { status: 400 },
      )
    }

    console.log(
      '[GERAR_DOCUMENTO] rota=/api/gerar-documento auth=',
      authExterna ? 'externa' : 'http',
    )
    console.log('API KEY existe:', !!process.env.ANTHROPIC_API_KEY)

    const rawAgentType = body.agentType
    const formData = body.formData
    const clientId = body.clientId
    const clientName = body.clientName
    const rawObservacoes = body.observacoes
    const forcarHibrida = body.forcarHibrida
    const modoComparacao = body.modoComparacao
    const regeneracaoDe = body.regeneracaoDe
    const usarMemoria = body.usarMemoria
    const semMemoria = body.semMemoria
    const ignorarAvisos = body.ignorarAvisos
    const cienciaAlertas = body.cienciaAlertas
    const ignorarAvisosRegras = Boolean(ignorarAvisos || cienciaAlertas)

    const agentType =
      typeof rawAgentType === 'string' && rawAgentType.trim()
        ? rawAgentType.trim()
        : 'peticao'
    const pedirComparacao = Boolean(modoComparacao)
    const pedirHibrida = Boolean(forcarHibrida)
    const aplicarMemoriaIa = usarMemoria !== false && semMemoria !== true

    const normalizedFormData = (
      formData && typeof formData === 'object' && !Array.isArray(formData)
        ? formData
        : {}
    ) as Record<string, unknown>
    const normalizedClientId =
      typeof clientId === 'string' && clientId.trim() ? clientId.trim() : null
    const normalizedClientName =
      typeof clientName === 'string' && clientName.trim()
        ? clientName.trim()
        : null
    const observacoesCliente =
      typeof rawObservacoes === 'string' ? rawObservacoes.trim() : ''

    const ip = request.headers.get('x-forwarded-for') || 'unknown'
    if (!authExterna && !rateLimit(ip, 20, 60000)) {
      return Response.json(
        { error: 'Muitas requisições. Tente novamente em 1 minuto.' },
        { status: 429 },
      )
    }

    let supabaseUrl = ''
    let supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
    try {
      supabaseUrl = getSupabaseUrl()
      getSupabaseServiceRoleKey()
    } catch (e) {
      const err = normalizeAdminSupabaseError(e)
      return Response.json({ error: err.message }, { status: 500 })
    }

    if (!supabaseAnonKey) {
      return Response.json(
        { error: 'NEXT_PUBLIC_SUPABASE_ANON_KEY ausente no servidor.' },
        { status: 500 },
      )
    }

    const tAuth0 = nowMs()
    console.time('[GERAR_DOCUMENTO] auth')
    let supabase: SupabaseClient<Database>
    let user: { id: string } | null = null

    if (authExterna) {
      supabase = authExterna.supabase
      user = authExterna.user
    } else {
      const cookieStore = await cookies()
      supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
        cookies: {
          getAll: () => cookieStore.getAll(),
          setAll: () => {
            /* read-only em Route Handler */
          },
        },
      })

      const { data: sessionData } = await supabase.auth.getUser()
      if (sessionData?.user) {
        user = sessionData.user
      } else {
        const token = (request.headers.get('Authorization') || '')
          .replace('Bearer ', '')
          .trim()
        if (token) {
          const adminClient = supabaseAdmin
          const { data: ud } = await adminClient.auth.getUser(token)
          user = ud?.user ?? null
          if (user) {
            // Mesmo usuário do Bearer: client com JWT para RLS (igual ao chat).
            supabase = createClientComBearer(
              supabaseUrl,
              supabaseAnonKey,
              token,
            )
          }
        }
      }
    }
    console.timeEnd('[GERAR_DOCUMENTO] auth')
    const authMs = Math.round(nowMs() - tAuth0)

    if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })

    let clienteRegras: ClienteRegrasPeticao | null = null
    if (normalizedClientId) {
      const { data: cliRegrasRow } = await supabase
        .from('clients')
        .select('sexo, cpf, birth_date, email, cep, state')
        .eq('id', String(normalizedClientId))
        .maybeSingle()
      if (cliRegrasRow) {
        clienteRegras = {
          sexo: cliRegrasRow.sexo,
          cpf: cliRegrasRow.cpf,
          birth_date: cliRegrasRow.birth_date,
          email: cliRegrasRow.email,
          cep: cliRegrasRow.cep,
          state: cliRegrasRow.state,
        }
      }
    }

    const regrasResultado = avaliarRegrasElegibilidade(
      agentType,
      normalizedFormData,
      clienteRegras,
    )
    if (!podeGerarComRegras(regrasResultado, { ignorarAvisos: ignorarAvisosRegras })) {
      const payload = payload422Regras(regrasResultado)
      return Response.json(
        {
          ...payload,
          error:
            regrasResultado.bloqueios[0]?.mensagem ||
            regrasResultado.avisos[0]?.mensagem ||
            payload.error,
        },
        { status: 422 },
      )
    }
    if (ignorarAvisosRegras && regrasResultado.avisos.length > 0) {
      const { data: lawyerRow } = await supabase
        .from('lawyers')
        .select('name')
        .eq('id', user.id)
        .maybeSingle()
      await logAvisoPeticaoIgnorado(supabase, {
        lawyerId: user.id,
        lawyerName: lawyerRow?.name || null,
        agentType,
        avisos: regrasResultado.avisos,
      })
    }

    if (agentType === AGENT_SM_RURAL) {
      const sub = String(
        normalizedFormData.subsecao_judiciaria ||
          normalizedFormData.subsecao ||
          '',
      ).trim()
      const mun = String(
        normalizedFormData.autor_municipio ||
          normalizedFormData.municipio ||
          '',
      ).trim()
      const log = String(
        normalizedFormData.autor_logradouro ||
          normalizedFormData.logradouro ||
          '',
      ).trim()
      if (!log || !mun || !sub) {
        return Response.json(
          {
            error:
              'Informe o endereço completo da parte autora e a subseção judiciária competente antes de gerar.',
          },
          { status: 400 },
        )
      }
      const dataParto = String(
        normalizedFormData.data_nascimento_crianca ||
          normalizedFormData.data_parto ||
          '',
      ).trim()
      if (!dataParto) {
        return Response.json(
          {
            error:
              'Informe a data do parto / nascimento da criança para calcular o salário mínimo e o valor da causa.',
          },
          { status: 400 },
        )
      }
    }

    if (agentType === AGENT_SEGURO_DEFESO) {
      const formStr: Record<string, string> = {}
      for (const [k, v] of Object.entries(normalizedFormData || {})) {
        formStr[k] = v == null ? '' : String(v)
      }
      const errosSd = validarFormularioSeguroDefeso(formStr)
      if (formSeguroDefesoTemErros(errosSd)) {
        const primeiro = Object.values(errosSd)[0] || 'Formulário incompleto'
        return Response.json({ error: primeiro, erros: errosSd }, { status: 400 })
      }
    }

    const modeloFixoSemIaApi =
      agentType === AGENT_SEGURO_DEFESO ||
      ((ehContratoDocumento(agentType) || ehProcuracaoDocumento(agentType)) &&
        !temInstrucoesPersonalizacaoIa(
          (normalizedFormData && typeof normalizedFormData === 'object'
            ? (normalizedFormData as Record<string, unknown>)
            : {}) as Record<string, unknown>,
        ))

    const apiKey = process.env.ANTHROPIC_API_KEY
    if (!apiKey && !modeloFixoSemIaApi) {
      return Response.json(
        { error: 'ANTHROPIC_API_KEY não configurada' },
        { status: 500 },
      )
    }

    const encoder = new TextEncoder()
    const anthropic = apiKey ? new Anthropic({ apiKey }) : null
    const userId = user.id

    const readable = new ReadableStream({
      async start(controller) {
        const emit = (event: StreamEvent) => {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
        }

        const timings: Record<string, number | null> = {
          auth_ms: authMs,
          supabase_ms: null,
          prompt_ms: null,
          ia_ttft_ms: null,
          ia_total_ms: null,
          logo_ms: null,
          persist_ms: null,
          wall_ms: null,
        }

        try {
          emit({
            type: 'progress',
            stage: 'analisando',
            label: 'Analisando dados',
          })

          const tDb0 = nowMs()
          console.time('[GERAR_DOCUMENTO] supabase_parallel')

          const lawyerPromise = supabaseAdmin
            .from('lawyers')
            .select('*')
            .eq('id', userId)
            .maybeSingle()

          const clientPromise = normalizedClientId
            ? supabaseAdmin
                .from('clients')
                .select('*')
                .eq('id', normalizedClientId)
                .eq('lawyer_id', userId)
                .maybeSingle()
            : Promise.resolve({ data: null as Record<string, any> | null })

          const [{ data: lawyerRow, error: lawyerError }, { data: cliRow }] =
            await Promise.all([lawyerPromise, clientPromise])

          if (lawyerError) {
            console.error('[GERAR_DOCUMENTO][LAWYER_ERROR]', lawyerError)
          }
          if (!lawyerRow) {
            console.warn(
              '[GERAR_DOCUMENTO] perfil ausente; usando defaults.',
            )
          }

          const lawyer = lawyerRow as Record<string, any> | null
          const officeId = lawyer?.office_id ?? null

          const officePromise = officeId
            ? supabaseAdmin
                .from('offices')
                .select(
                  'nome, logo_url, email_intimacao, telefone, cidade, uf, oab_sociedade, parent_office_id',
                )
                .eq('id', officeId)
                .maybeSingle()
            : Promise.resolve({ data: null as Record<string, any> | null })

          const docsPromise =
            agentType === AGENT_SM_RURAL && normalizedClientId
              ? supabaseAdmin
                  .from('documents')
                  .select('title, agent_type, form_data')
                  .eq('client_id', normalizedClientId)
                  .eq('lawyer_id', userId)
                  .limit(200)
              : Promise.resolve({ data: null as any[] | null })

          const [{ data: officeRow }, { data: docsCliente }] = await Promise.all([
            officePromise,
            docsPromise,
          ])

          let matrizRow: Record<string, any> | null = null
          const parentId = officeRow?.parent_office_id as string | null | undefined
          if (parentId) {
            const { data: matriz } = await supabaseAdmin
              .from('offices')
              .select('nome, logo_url, email_intimacao, telefone, cidade, uf, oab_sociedade')
              .eq('id', parentId)
              .maybeSingle()
            matrizRow = matriz
          }

          const trialExpiresAt = lawyer?.trial_expires_at ?? null
          const docsTrialUsed = Number(lawyer?.docs_trial_used ?? 0) || 0
          const plan = String(lawyer?.plan ?? lawyer?.plano ?? 'trial')
          const modulosAtivos = Array.isArray(lawyer?.modulos_ativos)
            ? lawyer.modulos_ativos
            : []
          const isSuperAdmin = Boolean(lawyer?.is_super_admin ?? false)
          const cargo = lawyer?.cargo ?? null
          const lawyerName = String(
            lawyer?.nome_completo ?? lawyer?.name ?? 'Advogado',
          )
          const formOabNumber = String(
            (normalizedFormData as Record<string, unknown>)?.oab_number ?? '',
          ).trim()
          const formOabUf = String(
            (normalizedFormData as Record<string, unknown>)?.oab_uf ?? '',
          )
            .trim()
            .toUpperCase()
          const oabNumber =
            formOabNumber || String(lawyer?.oab_number ?? lawyer?.oab ?? '')
          const oabUf =
            formOabUf || String(lawyer?.oab_uf ?? '')
          const signatureUrl = lawyer?.signature_url ?? null
          const bannerUrl = lawyer?.banner_url ?? null
          const honorariosPct = lawyer?.honorarios_pct ?? null
          const corPeticao = lawyer?.cor_peticao ?? null
          const estiloPeticao =
            lawyer?.estilo_peticao === 'classico' ? 'classico' : 'moderno'

          // Cabeçalho conforme tipo_atuacao (autônomo = dados do advogado).
          const merged = mesclarAdvogadoComEscritorio(
            {
              ...(lawyer ?? {}),
              name: lawyerName,
              oab_number: oabNumber,
              oab_uf: oabUf,
              signature_url: signatureUrl,
              banner_url: bannerUrl,
              honorarios_pct: honorariosPct,
              cor_peticao: corPeticao,
              estilo_peticao: estiloPeticao,
              endereco_citacao_inss: String(lawyer?.endereco_citacao_inss || ''),
              trial_expires_at: trialExpiresAt,
              docs_trial_used: docsTrialUsed,
              plan,
              plano: plan,
              office_id: officeId,
              modulos_ativos: modulosAtivos,
              is_super_admin: isSuperAdmin,
              cargo,
            },
            officeRow as Parameters<typeof mesclarAdvogadoComEscritorio>[1],
            matrizRow as Parameters<typeof mesclarAdvogadoComEscritorio>[2],
          )

          const logoUrl = (merged.logo_url as string | null) || null
          const logoStarted = nowMs()
          const logoPromise = logoUrlToDataUrl(logoUrl)

          console.timeEnd('[GERAR_DOCUMENTO] supabase_parallel')
          timings.supabase_ms = Math.round(nowMs() - tDb0)
          console.log(
            `[GERAR_DOCUMENTO] supabase_parallel=${timings.supabase_ms}ms`,
          )

          const lawyerForPrompt = {
            ...merged,
            name: lawyerName,
            oab_number: oabNumber,
            oab_uf: oabUf,
            city: merged.cidade,
            state: merged.estado,
            signature_url: signatureUrl,
            banner_url: bannerUrl,
            honorarios_pct: honorariosPct,
            cor_peticao: corPeticao,
            estilo_peticao: estiloPeticao,
            endereco_citacao_inss: String(lawyer?.endereco_citacao_inss || ''),
            trial_expires_at: trialExpiresAt,
            docs_trial_used: docsTrialUsed,
            plan,
            plano: plan,
            office_id: officeId,
            modulos_ativos: modulosAtivos,
            is_super_admin: isSuperAdmin,
            cargo,
          }

          const cli = cliRow as Record<string, any> | null
          const cliForPrompt = cli
            ? {
                id: cli?.id ?? null,
                name: String(cli?.name ?? ''),
                email: cli?.email ?? null,
                phone: cli?.phone ?? null,
                whatsapp: cli?.whatsapp ?? null,
                cpf: cli?.cpf ?? null,
                rg: cli?.rg ?? null,
                birth_date: cli?.birth_date ?? null,
                data_nascimento:
                  cli?.data_nascimento ?? cli?.birth_date ?? null,
                estado_civil: cli?.estado_civil ?? null,
                cpf_crianca: cli?.cpf_crianca ?? null,
                profession: cli?.profession ?? null,
                zone: cli?.zone ?? null,
                address: cli?.address ?? null,
                rua: cli?.rua ?? null,
                numero: cli?.numero ?? null,
                bairro: cli?.bairro ?? null,
                city: cli?.city ?? null,
                state: cli?.state ?? null,
                notes: cli?.notes ?? null,
                sexo: cli?.sexo ?? cli?.genero ?? null,
              }
            : null

          if (
            lawyer != null &&
            'cargo' in lawyer &&
            cargo != null &&
            !temAcessoTotal(cargo)
          ) {
            emit({ type: 'error', message: 'cargo_sem_permissao' })
            return
          }

          // Cota unificada (formulário, chat→form, ficha, tarefas, etc.)
          // Contrato/procuração por MODELO (sem IA) NÃO consome.
          const formCota =
            normalizedFormData && typeof normalizedFormData === 'object'
              ? (normalizedFormData as Record<string, unknown>)
              : {}
          const modeloFixoSemIa =
            (ehContratoDocumento(agentType) ||
              ehProcuracaoDocumento(agentType)) &&
            !temInstrucoesPersonalizacaoIa(formCota)

          if (!modeloFixoSemIa && user?.id) {
            const tipoCota =
              temInstrucoesPersonalizacaoIa(formCota) &&
              (ehContratoDocumento(agentType) ||
                ehProcuracaoDocumento(agentType))
                ? 'contrato_ia'
                : 'peticao'

            const cota = await checarEConsumirCota({
              userId: user.id,
              officeId,
              tipo: tipoCota,
              ip,
              bypass: isSuperAdmin,
            })
            if (!cota.ok) {
              const payload = corpoCotaEsgotada(cota)
              const codigo =
                payload.codigo === 'trial_expirado'
                  ? 'trial_expired'
                  : payload.codigo || cota.codigo
              emit({
                type: 'error',
                message: codigo,
                codigo,
                tipo: payload.tipo,
                usado: payload.usado,
                limite: payload.limite,
                label: payload.label,
                escopoCota: payload.escopoCota,
              })
              return
            }
          }

          const manualClientName = String(
            normalizedClientName || (normalizedFormData as any)?.nome || '',
          ).trim()

          let resolvedClientId: string | null = cliForPrompt?.id ?? null
          let resolvedClientName =
            cliForPrompt?.name || manualClientName || 'Cliente não informado'

          const formComSexo: Record<string, unknown> = normalizarCamposSmRuralLegados({
            ...(normalizedFormData && typeof normalizedFormData === 'object'
              ? (normalizedFormData as Record<string, unknown>)
              : {}),
          })
          if (
            !String(
              formComSexo.sexo_parte_autora ||
                formComSexo.sexo_autor ||
                formComSexo.sexo ||
                '',
            ).trim() &&
            cliForPrompt?.sexo
          ) {
            formComSexo.sexo_parte_autora = cliForPrompt.sexo
          }
          if (
            !String(
              formComSexo.data_nascimento || formComSexo.birth_date || '',
            ).trim()
          ) {
            const nascCli =
              cliForPrompt?.data_nascimento || cliForPrompt?.birth_date
            if (nascCli) formComSexo.data_nascimento = nascCli
          }
          if (
            !String(formComSexo.estado_civil || '').trim() &&
            cliForPrompt?.estado_civil
          ) {
            formComSexo.estado_civil = cliForPrompt.estado_civil
          }
          if (!String(formComSexo.rg || '').trim() && cli?.rg) {
            formComSexo.rg = cli.rg
          }
          if (
            !String(formComSexo.cpf_crianca || '').trim() &&
            cliForPrompt?.cpf_crianca
          ) {
            formComSexo.cpf_crianca = cliForPrompt.cpf_crianca
          }

          if (isAgenteSalarioMaternidade(agentType)) {
            const sexoEfetivo = sexoEfetivoBeneficiariaSm({
              sexoForm: sexoBeneficiariaSmDeForm(formComSexo),
              sexoClienteCadastro: cliForPrompt?.sexo,
            })
            const erroSexoSm = validarSexoBeneficiariaSmParto({
              agentType,
              sexoRaw: sexoEfetivo,
              tipoCaso: tipoCasoSmFromForm(formComSexo),
            })
            if (erroSexoSm) {
              emit({ type: 'error', message: erroSexoSm, codigo: 'sexo_sm' })
              return
            }
          }

          if (docsCliente?.length) {
            formComSexo.docs_anexados = docsCliente.map((d) => ({
              title: d.title,
              agent_type: d.agent_type,
              form_data: d.form_data,
            }))
          }

          const beneficioMemoria = String(
            formComSexo.beneficio ||
              formComSexo.tipo_beneficio ||
              formComSexo.beneficio_pretendido ||
              '',
          ).trim() || null

          // Revisão de linguagem (textos livres) antes de montar o documento.
          // Entrevista: só ortografia. Demais: formalização jurídica sem alterar fatos.
          if (
            anthropic &&
            !ehContratoDocumento(agentType) &&
            !ehProcuracaoDocumento(agentType)
          ) {
            try {
              const livres: Record<string, string> = {}
              for (const k of [
                'contexto',
                'extras',
                'historico',
                'observacoes',
                'motivo_inss',
                'motivo_indeferimento',
                'sintese',
                'teses',
                'instrucoes',
              ] as const) {
                const v = String(formComSexo[k] || '').trim()
                if (v) livres[k] = v
              }
              const entrevista: Record<string, string> = {}
              const ent = String(formComSexo.entrevista_integral || '').trim()
              if (ent) entrevista.entrevista_integral = ent
              if (Object.keys(livres).length || Object.keys(entrevista).length) {
                const rev = await revisarLinguagemPeticao(anthropic, {
                  livres,
                  entrevista,
                })
                for (const [k, v] of Object.entries(rev.textos)) {
                  formComSexo[k] = v
                }
                if (rev.ajustes.length) {
                  formComSexo[CHAVE_FORM_AJUSTES_LINGUAGEM] = JSON.stringify(
                    rev.ajustes,
                  )
                }
              }
            } catch {
              /* não bloqueia geração */
            }
          }

          const memoriaResumo = await resumoMemoriaParaGeracao(supabase, {
            lawyerId: userId,
            tipoPeca: agentType,
            beneficio: beneficioMemoria,
            usarMemoria: aplicarMemoriaIa,
          })
          const memoriaBloco = memoriaResumo.texto
          const memoriaAviso = memoriaResumo.aviso

          let formJson = `DADOS DO CASO — única fonte dos fatos do caso concreto: campos do formulário, dados extraídos do PDF importado, provas marcadas ("provas") e instruções/observações do usuário ("contexto", "observacoes", "extras"). Não afirme como fato nada que não conste aqui (regra FATOS vs. ARGUMENTAÇÃO).
${JSON.stringify(formComSexo ?? {})}`
          if (memoriaBloco) {
            formJson = `${formJson}\n\n${memoriaBloco}`
          }

          const gerarPorModeloFixo =
            agentType === AGENT_SEGURO_DEFESO ||
            ((ehContratoDocumento(agentType) ||
              ehProcuracaoDocumento(agentType)) &&
              !temInstrucoesPersonalizacaoIa(formComSexo))
          const peticaoModo: PeticaoModo =
            await resolverPeticaoModo(officeId)
          /** Prompt L: pipeline extrair→plano→redação (só se flag hibrido). */
          const usarPipelineHibridoL =
            peticaoModo === 'hibrido' &&
            !gerarPorModeloFixo &&
            agentType !== AGENT_SM_RURAL &&
            !ehContratoDocumento(agentType) &&
            !ehProcuracaoDocumento(agentType)
          const gerarPorPeticaoHibrida =
            !usarPipelineHibridoL &&
            agentType !== AGENT_SM_RURAL &&
            agenteUsaPeticaoHibrida(agentType)

          const tPrompt0 = nowMs()
          console.time('[GERAR_DOCUMENTO] prompt')
          let systemBlocks: ReturnType<typeof montarSystemComCache> | null = null
          if (
            !gerarPorModeloFixo &&
            !gerarPorPeticaoHibrida &&
            !usarPipelineHibridoL
          ) {
            try {
              const promptParts = getSystemPromptParts(
                agentType,
                lawyerForPrompt,
                cliForPrompt,
                formComSexo,
              )
              if (memoriaBloco) {
                promptParts.dynamic = [promptParts.dynamic, memoriaBloco]
                  .filter(Boolean)
                  .join('\n\n')
              }
              systemBlocks = montarSystemComCache(promptParts)
            } catch (e) {
              const msg =
                e instanceof Error ? e.message : 'Erro ao montar o prompt.'
              emit({ type: 'error', message: msg })
              return
            }
          }
          console.timeEnd('[GERAR_DOCUMENTO] prompt')
          timings.prompt_ms = Math.round(nowMs() - tPrompt0)

          const tituloPromise = anthropic
            ? gerarTituloPeticaoHaiku(anthropic, {
                agentType,
                nomeCliente: resolvedClientName,
                motivo: String(
                  formComSexo.motivo_inss ||
                    formComSexo.motivo_indeferimento ||
                    formComSexo.contexto ||
                    '',
                ),
              })
            : Promise.resolve(
                agentType === AGENT_SEGURO_DEFESO
                  ? `Seguro-Defeso — ${resolvedClientName}`
                  : resolvedClientName,
              )

          emit({
            type: 'progress',
            stage: 'redigindo',
            label:
              agentType === AGENT_SEGURO_DEFESO
                ? 'Montando modelo fixo'
                : 'Redigindo',
          })

          let fullText = ''
          let iaTiming: GeracaoTiming | null = null
          let geracaoModo: 'atual' | 'hibrida' = 'atual'
          const onDelta = (t: string) => {
            emit({ type: 'token', text: t })
          }

          if (agentType === AGENT_SEGURO_DEFESO) {
            // Modelo fixo: texto da matriz V3 + dados do formulário (IA não reescreve a matriz).
            // Instruções V2 disponíveis para conferência: INSTRUCOES_IA_SEGURO_DEFESO_V2 (API relatório).
            void INSTRUCOES_IA_SEGURO_DEFESO_V2.length
            // TODO-INTEGRACAO: se a regra de consumo de cota for diferente das demais petições.
            // TODO-INTEGRACAO: folha de rosto + relatório lado a lado na confirmação definitiva (UI).
            const formStr: Record<string, string> = {}
            for (const [k, v] of Object.entries(formComSexo)) {
              formStr[k] = v == null ? '' : String(v)
            }
            const localEscritorio = [
              String(merged.cidade || lawyer?.cidade || '').trim(),
              String(merged.estado || lawyer?.estado || '').trim().toUpperCase(),
            ]
              .filter(Boolean)
              .join('/')
            const advogadosAssinatura: { nome: string; oab: string }[] = []
            if (officeId) {
              const { data: membros } = await supabaseAdmin
                .from('lawyers')
                .select('name, oab_number, oab_uf')
                .eq('office_id', officeId)
                .limit(20)
              for (const m of membros || []) {
                const nome = String(m.name || '').trim()
                if (!nome) continue
                const uf = String(m.oab_uf || '').trim().toUpperCase()
                const num = String(m.oab_number || '').trim()
                advogadosAssinatura.push({
                  nome,
                  oab: uf
                    ? `OAB/${uf}${num ? ` nº ${num}` : ''}`
                    : num
                      ? `OAB nº ${num}`
                      : 'OAB',
                })
              }
            }
            if (!advogadosAssinatura.length) {
              const nome = String(lawyerName || merged.name || '').trim() || 'Advogado(a)'
              const uf = String(oabUf || '').trim().toUpperCase()
              const num = String(oabNumber || '').trim()
              advogadosAssinatura.push({
                nome,
                oab: uf
                  ? `OAB/${uf}${num ? ` nº ${num}` : ''}`
                  : num
                    ? `OAB nº ${num}`
                    : 'OAB',
              })
            }
            const pctLawyer =
              typeof honorariosPct === 'number' && Number.isFinite(honorariosPct)
                ? honorariosPct
                : null
            const dadosSd = dadosSeguroDefesoDoForm(formStr, {
              nomeEscritorio: String(
                merged.office_name || lawyer?.office_name || '',
              ).trim(),
              localEscritorio:
                localEscritorio ||
                String(formStr.local_escritorio || '').trim(),
              advogadosAssinatura,
              percentualHonorarios: pctLawyer,
            })
            const conteudoSd = montarConteudoSeguroDefeso(dadosSd)
            fullText = serializarConteudoSeguroDefeso(conteudoSd)
            emitirTextoEmFatias(fullText, onDelta)
          }

          const hibridaFlag = await peticaoHibridaSmRuralAtiva()
          const usarHibrida =
            agentType === AGENT_SM_RURAL &&
            (pedirHibrida || hibridaFlag) &&
            !pedirComparacao

          if (agentType === AGENT_SEGURO_DEFESO) {
            /* já montado acima */
          } else if (gerarPorModeloFixo) {
            const dadosContrato = dadosGeracaoContratoFromOrigem({
              form: formComSexo,
              lawyer: lawyerForPrompt,
              office: officeRow,
              oabNumero: oabNumber,
              oabUf,
              agentType,
            })
            fullText = ehProcuracaoDocumento(agentType)
              ? gerarProcuracaoPorModelo(dadosContrato)
              : gerarContratoPorModelo(dadosContrato)
            emitirTextoEmFatias(fullText, onDelta)
            iaTiming = {
              ttftMs: 0,
              totalIaMs: 0,
              inputTokens: 0,
              outputTokens: 0,
              cacheCreationTokens: 0,
              cacheReadTokens: 0,
              continuacoes: 0,
            }
          } else if (!anthropic) {
            emit({
              type: 'error',
              message: 'ANTHROPIC_API_KEY não configurada',
            })
            return
          } else if (agentType === AGENT_SM_RURAL && usarHibrida) {
            geracaoModo = 'hibrida'
            const vars = varsHibridaDeForm(
              formComSexo,
              lawyerForPrompt as Record<string, unknown>,
            )
            const result = await gerarPeticaoHibridaSmRural(
              anthropic,
              vars,
              formJson,
              onDelta,
            )
            fullText = result.text
            iaTiming = result.timing
          } else if (usarPipelineHibridoL) {
            geracaoModo = 'hibrida'
            const result = await gerarPeticaoPipelineHibrido({
              anthropic,
              agentType,
              formData: formComSexo,
              lawyer: lawyerForPrompt as Record<string, unknown>,
              clientName: resolvedClientName,
              formJson,
              userId,
              officeId,
              onDelta,
              onProgress: (label) => {
                emit({
                  type: 'progress',
                  stage: 'redigindo',
                  label,
                })
              },
            })
            fullText = result.texto
            iaTiming = result.timing
          } else if (gerarPorPeticaoHibrida) {
            const result = await gerarPeticaoHibrida({
              anthropic,
              agentType,
              formData: formComSexo,
              lawyer: lawyerForPrompt,
              clientName: resolvedClientName,
              formJson,
              userId,
              officeId,
              onDelta,
            })
            fullText = result.text
            iaTiming = result.timing
          } else if (agentType === AGENT_SM_RURAL) {
            const result = await gerarPeticaoSmRural(
              anthropic,
              systemBlocks!,
              formJson,
              onDelta,
            )
            fullText = result.text
            iaTiming = result.timing

            const ufAutor = String(
              formComSexo.autor_uf ||
                formComSexo.uf ||
                formComSexo.state ||
                '',
            )
            const munAutor = String(
              formComSexo.autor_municipio ||
                formComSexo.municipio ||
                formComSexo.cidade ||
                formComSexo.city ||
                '',
            )
            const subsecao =
              formatarSubsecaoUf(
                String(
                  formComSexo.subsecao_judiciaria ||
                    formComSexo.subsecao ||
                    '',
                ),
                ufAutor,
              ) ||
              buscarSubsecao(munAutor, ufAutor) ||
              ''
            const enderecoAutor = formatarEnderecoAutorPeticao(
              formComSexo as Record<string, string>,
            )
            const municipioUf = formatarMunicipioUfAutor(
              formComSexo as Record<string, string>,
            )
            fullText = posProcessarPeticaoSmRural(fullText, {
              subsecaoUf: subsecao,
              enderecoAutor,
              municipioUf,
              bairroAutor: String(
                formComSexo.autor_bairro || formComSexo.bairro || '',
              ),
              nomeAutora: String(formComSexo.nome || ''),
              nomeCrianca: String(formComSexo.nome_crianca || ''),
              municipioAutor: munAutor,
              provasFormulario: provasDoFormulario(formComSexo),
              enderecoCitacaoInss: String(lawyer?.endereco_citacao_inss || ''),
            })
          } else {
            const result = await gerarDocumentoComContinuacao(
              anthropic,
              systemBlocks!,
              formJson,
              onDelta,
            )
            fullText = result.text
            iaTiming = result.timing

            if (
              fullText.includes('<<<SM_RURAL_V2>>>') ||
              fullText.includes('<<<VI_PEDIDOS>>>')
            ) {
              fullText = canonicalizarMarcadoresSm(fullText)
              const ufAutor = String(
                formComSexo.autor_uf ||
                  formComSexo.uf ||
                  formComSexo.state ||
                  '',
              )
              const munAutor = String(
                formComSexo.autor_municipio ||
                  formComSexo.municipio ||
                  formComSexo.cidade ||
                  formComSexo.city ||
                  '',
              )
              const subsecao =
                formatarSubsecaoUf(
                  String(
                    formComSexo.subsecao_judiciaria ||
                      formComSexo.subsecao ||
                      '',
                  ),
                  ufAutor,
                ) ||
                buscarSubsecao(munAutor, ufAutor) ||
                ''
              const enderecoAutor = formatarEnderecoAutorPeticao(
                formComSexo as Record<string, string>,
              )
              const municipioUf = formatarMunicipioUfAutor(
                formComSexo as Record<string, string>,
              )
              fullText = posProcessarPeticaoSmRural(fullText, {
                subsecaoUf: subsecao,
                enderecoAutor,
                municipioUf,
                bairroAutor: String(
                  formComSexo.autor_bairro || formComSexo.bairro || '',
                ),
                nomeAutora: String(formComSexo.nome || ''),
                nomeCrianca: String(formComSexo.nome_crianca || ''),
                municipioAutor: munAutor,
                provasFormulario: provasDoFormulario(formComSexo),
                enderecoCitacaoInss: String(
                  lawyer?.endereco_citacao_inss || '',
                ),
              })
              const v = validarCompletudeSmRural(fullText)
              if (!v.ok) throw new Error(v.motivo)
            }
          }

          if (iaTiming) {
            timings.ia_ttft_ms = iaTiming.ttftMs
            timings.ia_total_ms = iaTiming.totalIaMs
          }

          // Checagem "pronta de primeira" (mecânica) antes de entregar.
          if (
            !ehContratoDocumento(agentType) &&
            !ehProcuracaoDocumento(agentType)
          ) {
            const pronta = checarProntaDePrimeira(fullText, {
              nomeEsperado: String(formComSexo.nome || resolvedClientName || ''),
              cpfEsperado: String(formComSexo.cpf || ''),
              valorCausaEsperado: String(formComSexo.valor_causa || ''),
            })
            fullText = pronta.texto
            if (pronta.avisos.length) {
              formComSexo._pronta_de_primeira_avisos = JSON.stringify(
                pronta.avisos.map((a) => a.mensagem),
              )
            }
          }

          emit({
            type: 'progress',
            stage: 'montando_pdf',
            label: 'Montando documento',
          })

          const logoDataUrl = await logoPromise
          timings.logo_ms = Math.round(nowMs() - logoStarted)

          // Folha de rosto: gerar e persistir na geração (peças processuais).
          if (isPecaProcessual(agentType)) {
            if (!formComSexo[CHAVE_FORM_POSICAO_FOLHA]) {
              formComSexo[CHAVE_FORM_POSICAO_FOLHA] = POSICAO_FOLHA_PADRAO
            }
            const faltantesEsc: string[] = []
            const folhaPers = persistirFolhaNaGeracao({
              agentKey: agentType,
              form: formComSexo,
              escritorio: {
                nome: String(merged.office_name || ''),
                advogados: [
                  {
                    nome: String(lawyerName || ''),
                    oab: [oabUf, oabNumber].filter(Boolean).join(' '),
                  },
                ].filter((a) => a.nome),
                endereco: String(
                  (merged as { endereco?: string }).endereco || '',
                ),
                telefones: String(
                  merged.whatsapp || lawyer?.whatsapp || lawyer?.phone || '',
                ),
                email: String(merged.email || lawyer?.email || ''),
                faltantes: faltantesEsc,
              },
              logoDataUrl,
            })
            Object.assign(formComSexo, folhaPers.formPatch)
          }

          emit({
            type: 'progress',
            stage: 'persistindo',
            label: 'Salvando documento',
          })

          const tPersist0 = nowMs()
          console.time('[GERAR_DOCUMENTO] persist')

          const tituloHaiku = await tituloPromise
          const nomeDoc = String(
            (normalizedFormData as any)?.nome || resolvedClientName || '',
          ).trim()
          const titleFallback =
            agentType === 'contrato' || agentType.startsWith('contrato-honorarios')
              ? nomeDoc
                ? `Contrato de Honorários — ${nomeDoc}`
                : 'Contrato de Honorários'
              : agentType === 'procuracao' ||
                  agentType === 'procuracao-inss' ||
                  agentType.startsWith('procuracao')
                ? nomeDoc
                  ? `Procuração — ${nomeDoc}`
                  : 'Procuração'
                : nomeDoc
                  ? `Petição — ${nomeDoc}`
                  : agentType
          const docTitle = tituloHaiku || titleFallback

          // Conta regeração se veio de documento anterior
          if (
            typeof regeneracaoDe === 'string' &&
            regeneracaoDe.trim()
          ) {
            try {
              const { data: ant } = await supabaseAdmin
                .from('documents')
                .select('regeneracoes')
                .eq('id', regeneracaoDe.trim())
                .maybeSingle()
              if (ant) {
                await supabaseAdmin
                  .from('documents')
                  .update({ regeneracoes: (ant.regeneracoes || 0) + 1 })
                  .eq('id', regeneracaoDe.trim())
              }
            } catch {
              /* ignore */
            }
          }

          const ehPeticaoRevisavel =
            !ehContratoDocumento(agentType) &&
            !ehProcuracaoDocumento(agentType) &&
            agentType !== AGENT_SEGURO_DEFESO

          // Nunca persistir corpo de erro / vazio como petição gerada.
          const textoPersistir = (fullText || '').trim()
          if (
            !textoPersistir ||
            /^⚠/.test(textoPersistir) ||
            /^Erro ao gerar/i.test(textoPersistir) ||
            /Verifique os dados do cliente/i.test(textoPersistir)
          ) {
            emit({
              type: 'error',
              message: 'Erro ao gerar petição. O documento não foi salvo.',
            })
            return
          }

          const { data: novoDoc } = await supabaseAdmin
            .from('documents')
            .insert({
              lawyer_id: userId,
              client_id: resolvedClientId,
              client_name: resolvedClientName,
              agent_type: agentType,
              title: docTitle,
              content: textoPersistir,
              form_data: formComSexo as import('@/lib/supabase/database.types').Json,
              status: 'generated',
              /** Prompt M: petições entram em revisão IA; contratos/procurações liberam. */
              revisao_status: ehPeticaoRevisavel ? 'em_revisao' : 'revisado',
              geracao_modo: geracaoModo,
              primeira_geracao_em: new Date().toISOString(),
              lawyer_snapshot: {
                name: lawyerName,
                office_name: (merged.office_name as string | null) || null,
                oab_number: oabNumber,
                oab_uf: oabUf,
                email: (merged.email as string | null) || String(lawyer?.email ?? ''),
                whatsapp:
                  (merged.whatsapp as string | null) || String(lawyer?.whatsapp ?? ''),
                cidade: (merged.cidade as string | null) || '',
                estado: (merged.estado as string | null) || oabUf,
                logo_url: logoUrl,
                signature_url: signatureUrl,
                banner_url: bannerUrl,
                honorarios_pct: honorariosPct,
                trf: String((normalizedFormData as Record<string, unknown>)?.trf ?? '') || null,
                cor_peticao: corPeticao,
                estilo_peticao: estiloPeticao,
                office_id: officeId,
                plan,
                modulos_ativos: modulosAtivos,
                is_super_admin: isSuperAdmin,
              },
            })
            .select('id')
            .maybeSingle()

          if (observacoesCliente) {
            try {
              const sync = await gravarObservacaoAoGerarPeticao({
                db: supabaseAdmin,
                lawyerId: userId,
                clientId: resolvedClientId,
                formData: formComSexo,
                observacoes: observacoesCliente,
              })
              if (sync.clientId) {
                if (sync.clientId !== resolvedClientId && novoDoc?.id) {
                  const nomeDoc =
                    String(
                      formComSexo.nome || resolvedClientName || '',
                    ).trim() || resolvedClientName
                  await supabaseAdmin
                    .from('documents')
                    .update({
                      client_id: sync.clientId,
                      client_name: nomeDoc,
                    })
                    .eq('id', novoDoc.id)
                  resolvedClientId = sync.clientId
                  resolvedClientName = nomeDoc
                } else if (!resolvedClientId) {
                  resolvedClientId = sync.clientId
                }
              }
            } catch (errObs) {
              console.error('[gerar-documento] observações cliente:', errObs)
            }
          }

          if (resolvedClientId) {
            await registrarContato(resolvedClientId, { db: supabaseAdmin })
          }

          if (novoDoc?.id && resolvedClientId && officeId) {
            try {
              await autoConcluirTarefasPorPeticao({
                db: supabaseAdmin,
                officeId,
                lawyerId: userId,
                clientId: resolvedClientId,
                tipoPeticao: agentType,
                documentId: novoDoc.id,
              })
            } catch (errTask) {
              console.error('[gerar-documento] auto-concluir tarefas:', errTask)
            }
          }

          const tituloNotif =
            agentType === 'contrato' || agentType.startsWith('contrato-honorarios')
              ? 'Contrato gerado com sucesso!'
              : agentType === 'procuracao' ||
                  agentType === 'procuracao-inss' ||
                  agentType.startsWith('procuracao')
                ? 'Procuração gerada com sucesso!'
                : 'Nova petição gerada com sucesso!'

          const { criarNotificacoes } = await import('@/lib/notifications')
          await criarNotificacoes(supabaseAdmin, {
            userIds: [userId],
            titulo: tituloNotif,
            tipo: 'success' as const,
            categoria: 'sistema',
            documentId: novoDoc?.id ?? null,
            link: novoDoc?.id ? `/documentos` : null,
            refId: novoDoc?.id ?? null,
            atorId: userId,
            officeId: officeId || null,
            status: 'done',
            progress: 100,
          })

          // Petição gerada por alguém da equipe numa tarefa que eu criei
          if (novoDoc?.id && resolvedClientId && officeId) {
            try {
              const { data: tarefasCriador } = await supabaseAdmin
                .from('tasks')
                .select('id, titulo, criado_por')
                .eq('office_id', officeId)
                .eq('cliente_id', resolvedClientId)
                .eq('tipo_peticao', agentType)
                .neq('criado_por', userId)
                .limit(20)
              const criadores = [
                ...new Set(
                  (tarefasCriador || [])
                    .map((t) => String(t.criado_por || ''))
                    .filter((id) => id && id !== userId)
                ),
              ]
              if (criadores.length) {
                await criarNotificacoes(supabaseAdmin, {
                  userIds: criadores,
                  titulo: 'Petição gerada na sua tarefa',
                  tipo: 'petition_generated' as const,
                  categoria: 'tarefas',
                  corpo: tituloNotif,
                  documentId: novoDoc.id,
                  link: `/tarefas?task=${tarefasCriador?.[0]?.id || ''}`,
                  refId: String(tarefasCriador?.[0]?.id || novoDoc.id),
                  atorId: userId,
                  officeId,
                  status: 'done',
                  progress: 100,
                })
              }
            } catch (errPetNotif) {
              console.error('[gerar-documento] notif criador tarefa:', errPetNotif)
            }
          }

          await supabaseAdmin.from('audit_logs').insert({
            lawyer_id: userId,
            action: 'GERAR_PETICAO',
            resource: 'documents',
            details: {
              tipo: (normalizedFormData as any)?.agente || 'petição',
            },
          })

          console.timeEnd('[GERAR_DOCUMENTO] persist')
          timings.persist_ms = Math.round(nowMs() - tPersist0)
          timings.wall_ms = Math.round(nowMs() - wall0)

          console.log(
            '[GERAR_DOCUMENTO] TIMINGS',
            JSON.stringify(timings, null, 2),
          )
          if (iaTiming) {
            console.log(
              '[GERAR_DOCUMENTO] IA_DETAIL',
              JSON.stringify(
                {
                  ttftMs: iaTiming.ttftMs,
                  totalIaMs: iaTiming.totalIaMs,
                  inputTokens: iaTiming.inputTokens,
                  outputTokens: iaTiming.outputTokens,
                  cacheCreationTokens: iaTiming.cacheCreationTokens,
                  cacheReadTokens: iaTiming.cacheReadTokens,
                  continuacoes: iaTiming.continuacoes,
                },
                null,
                2,
              ),
            )
            void registrarIaUsage({
              userId,
              officeId: officeId ?? null,
              acao:
                geracaoModo === 'hibrida'
                  ? 'peticao_hibrida'
                  : acaoIaPorAgentType(agentType),
              modelo: MODELO_PETICAO,
              inputTokens: iaTiming.inputTokens,
              outputTokens: iaTiming.outputTokens,
              cacheCreationTokens: iaTiming.cacheCreationTokens,
              cacheReadTokens: iaTiming.cacheReadTokens,
              documentId: novoDoc?.id ?? null,
              agentType,
              meta: {
                continuacoes: iaTiming.continuacoes,
                ttftMs: iaTiming.ttftMs,
                totalIaMs: iaTiming.totalIaMs,
                geracaoModo,
                regeneracaoDe: regeneracaoDe || null,
              },
            })
          }

          // Prompt M: revisão Haiku+Sonnet em segundo plano (sem cota).
          if (
            novoDoc?.id &&
            ehPeticaoRevisavel &&
            fullText.trim() &&
            anthropic &&
            agentType !== AGENT_SEGURO_DEFESO
          ) {
            // Modelo fixo Seguro-Defeso: sem revisão IA (texto vem da matriz).
            // TODO-INTEGRACAO: revisão superficial de preenchimento de campos, se desejado.
            const revisaoOpts = {
              documentId: novoDoc.id,
              texto: fullText,
              formData: formComSexo as Record<string, unknown>,
              agentType,
              clientName: resolvedClientName,
              userId,
              officeId: officeId ?? null,
              anthropic,
            }
            try {
              after(() => {
                dispararRevisaoEmBackground(revisaoOpts)
              })
            } catch {
              dispararRevisaoEmBackground(revisaoOpts)
            }
          }

          try {
            const { trackServerEvent } = await import('@/lib/analytics/server')
            const tempoMs =
              typeof timings.wall_ms === 'number' ? timings.wall_ms : undefined
            if (ehContratoDocumento(agentType)) {
              trackServerEvent(userId, 'contrato_gerado', {
                origem: 'api',
                modo: geracaoModo,
              })
            } else if (!ehProcuracaoDocumento(agentType)) {
              trackServerEvent(userId, 'peticao_gerada', {
                modo: geracaoModo,
                tempo_ms: tempoMs,
                agent_type: agentType,
              })
            }
          } catch {
            /* analytics opcional */
          }

          emit({
            type: 'done',
            timings,
            logoDataUrl,
            title: docTitle,
            documentId: novoDoc?.id ?? null,
            memoriaAviso: memoriaAviso || null,
          })
        } catch (err) {
          console.error('ERRO GERAR-DOCUMENTO (stream):', err)
          const { captureException } = await import('@/lib/monitoring/sentry')
          captureException(err, { tags: { rota: 'gerar_documento_stream' } })
          const msg =
            err instanceof Error && err.message === ERRO_GERACAO_INTERROMPIDA
              ? ERRO_GERACAO_INTERROMPIDA
              : err instanceof Error
                ? err.message
                : String(err)
          emit({ type: 'error', message: msg })
        } finally {
          console.timeEnd('[GERAR_DOCUMENTO] request_total')
          controller.close()
        }
      },
    })

    return new Response(readable, {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
      },
    })
  } catch (err) {
    console.error('ERRO GERAR-DOCUMENTO:', err)
    console.timeEnd('[GERAR_DOCUMENTO] request_total')
    const { captureException } = await import('@/lib/monitoring/sentry')
    captureException(err, { tags: { rota: 'gerar_documento' } })
    return Response.json({ error: String(err) }, { status: 500 })
  }
}

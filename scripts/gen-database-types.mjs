import fs from 'fs'

const path = new URL('../lib/supabase/database.types.ts', import.meta.url)

function toOptional(row) {
  return row
    .split('\n')
    .map((l) => {
      const m = l.match(/^(\s+)(\w+)(\??):(.*)$/)
      if (!m) return l
      return `${m[1]}${m[2]}?:${m[4]}`
    })
    .join('\n')
}

function table(row) {
  return `{
      Row: {
${row}
      }
      Insert: {
${toOptional(row)}
      }
      Update: {
${toOptional(row)}
      }
      Relationships: []
    }`
}

const lawyersRow = `        id: string
        email: string | null
        name: string | null
        cpf: string | null
        oab_number: string | null
        oab_uf: string | null
        phone: string | null
        whatsapp: string | null
        cidade: string | null
        estado: string | null
        cep: string | null
        endereco: string | null
        logo_url: string | null
        signature_url: string | null
        selfie_url: string | null
        banner_url: string | null
        honorarios_pct: number | null
        fee_percent: number | null
        trf_padrao: string | null
        vara_padrao: string | null
        role: string | null
        plan: string | null
        status: string | null
        trial_start: string | null
        trial_expires_at: string | null
        docs_trial_used: number | null
        docs_limit: number | null
        docs_used_total: number | null
        docs_count: number | null
        onboarding_done: boolean | null
        tutorial_concluido: boolean | null
        last_seen: string | null
        last_login: string | null
        created_at: string | null
        updated_at: string | null
        office_id: string | null
        office_role: string | null
        office_name: string | null
        specialty: string | null
        stripe_customer_id: string | null
        stripe_subscription_id: string | null
        cor_peticao: string | null
        city: string | null
        modulos_ativos: Json | null
        dias_sem_contato_alerta: number | null
        is_super_admin: boolean | null
        endereco_citacao_inss: string | null
        endereco_mesmo_escritorio: boolean | null`

const documentsRow = `        id: string
        lawyer_id: string | null
        office_id: string | null
        client_id: string | null
        client_name: string | null
        title: string | null
        content: string | null
        agent_type: string | null
        status: string | null
        form_data: Json | null
        pasta: string | null
        agent_family: string | null
        processo_id: string | null
        numero_processo: string | null
        protocolo: string | null
        extracao_json: Json | null
        access_token: string | null
        access_token_hash: string | null
        access_token_created_at: string | null
        geracao_modo: string | null
        regeneracoes: number | null
        edicoes_pos_geracao: number | null
        primeira_geracao_em: string | null
        lawyer_snapshot: Json | null
        created_at: string | null
        updated_at: string | null`

/** clients: colunas usadas no app (sem inventar profiles). */
const clientsRow = `        id: string
        lawyer_id: string | null
        office_id: string | null
        assigned_lawyer_id: string | null
        name: string | null
        cpf: string | null
        rg: string | null
        birth_date: string | null
        email: string | null
        phone: string | null
        whatsapp: string | null
        profession: string | null
        status: string | null
        zone: string | null
        sexo: string | null
        cep: string | null
        rua: string | null
        numero: string | null
        bairro: string | null
        address: string | null
        city: string | null
        state: string | null
        notes: string | null
        created_at: string | null
        updated_at: string | null`

const officesRow = `        id: string
        nome: string | null
        cnpj: string | null
        oab_sociedade: string | null
        logo_url: string | null
        cep: string | null
        logradouro: string | null
        numero: string | null
        complemento: string | null
        bairro: string | null
        cidade: string | null
        uf: string | null
        email_intimacao: string | null
        email_comercial: string | null
        telefone: string | null
        created_at: string | null
        owner_id: string | null
        team_name: string | null
        parent_office_id: string | null
        is_active: boolean | null`

function loose() {
  // Record aberto: satélites sem schema documentado — evita never no insert/select.
  return `{
      Row: Record<string, Json | null>
      Insert: Record<string, Json | null>
      Update: Record<string, Json | null>
      Relationships: []
    }`
}

const strict = {
  lawyers: table(lawyersRow),
  documents: table(documentsRow),
  clients: table(clientsRow),
  offices: table(officesRow),
  office_members: table(`        office_id: string
        lawyer_id: string
        role: string | null
        role_id: string | null
        display_name: string | null
        created_at: string | null`),
  office_roles: table(`        id: string
        nome: string | null
        cor: string | null
        is_system: boolean | null
        office_id: string | null`),
  tasks: table(`        id: string
        office_id: string | null
        titulo: string | null
        descricao: string | null
        criado_por: string | null
        responsavel_id: string | null
        status: string | null
        prioridade: string | null
        prazo: string | null
        cliente_id: string | null
        tipo_peticao: string | null
        document_id: string | null
        checklist: Json | null
        tipo_tarefa: string | null
        categoria: string | null
        beneficio: string | null
        created_at: string | null
        concluida_em: string | null
        iniciada_em: string | null
        ocultar_criador: boolean | null
        visibilidade: string | null`),
  task_assignees: table(`        task_id: string
        lawyer_id: string
        created_at: string | null`),
  task_watchers: table(`        task_id: string
        lawyer_id: string`),
  office_checklist_templates: table(`        office_id: string
        categoria: string
        beneficio: string
        itens: Json | null
        created_by: string | null
        updated_at: string | null`),
  cota_uso: table(`        user_id: string | null
        office_id: string | null
        periodo: string
        escopo: string | null
        peticoes: number | null
        mensagens: number | null
        anexos: number | null
        contratos_ia: number | null
        updated_at: string | null
        created_at: string | null`),
  assinaturas: table(`        id: string
        lawyer_id: string | null
        office_id: string | null
        plano: string | null
        ciclo: string | null
        status: string | null
        valor_centavos: number | null
        current_period_end: string | null
        metadata: Json | null
        created_at: string | null`),
  chat_conversations: table(`        id: string
        office_id: string | null
        type: string | null
        name: string | null
        description: string | null
        photo_url: string | null
        fundo_url: string | null
        fechado: boolean | null
        created_by: string | null
        created_at: string | null
        updated_at: string | null`),
  chat_conversation_members: table(`        conversation_id: string
        user_id: string
        role: string | null
        joined_at: string | null`),
  chat_messages: table(`        id: string
        conversation_id: string | null
        sender_id: string | null
        content: string | null
        created_at: string | null`),
  chat_reads: table(`        conversation_id: string
        user_id: string
        last_read_at: string | null`),
  oab_tabelas: table(`        id: string
        uf: string
        ano: number | null
        nome: string | null
        itens: Json | null
        fonte_url: string | null
        consultado_em: string | null
        verificado_por: string | null
        atualizado_em: string | null
        meta: Json | null`),
  contract_fees: table(`        id: string
        client_id: string
        contract_id: string | null
        etapa: string
        tipo: string | null
        valor: number | null
        descricao: string | null
        meta: Json | null
        created_at: string | null
        updated_at: string | null`),
  modelos_pessoais: table(`        id: string
        lawyer_id: string | null
        autor_id: string | null
        office_id: string | null
        nome: string | null
        titulo: string | null
        variaveis: Json | null
        origem_arquivo: string | null
        revisao_visual_confirmada: boolean | null
        pdf_escaneado: boolean | null
        usos_count: number | null
        visibilidade: string | null
        status: string | null
        created_at: string | null`),
  modelos_pessoais_usos: table(`        id: string
        modelo_id: string | null
        lawyer_id: string | null
        client_id: string | null
        document_id: string | null
        task_id: string | null
        formato: string | null
        created_at: string | null`),
  ia_memoria: table(`        id: string
        lawyer_id: string | null
        office_id: string | null
        tipo: string | null
        conteudo: string | null
        created_at: string | null`),
}

const looseTables = [
  'aprovacoes_cliente',
  'artigos',
  'audit_logs',
  'chat_active_views',
  'chat_user_prefs',
  'checkout_pagamentos',
  'client_imports',
  'client_notes',
  'cota_eventos',
  'cota_pacotes',
  'cota_rate_hora',
  'custom_agents',
  'document_avaliacoes',
  'email_lembretes',
  'feature_flags',
  'finance_categories',
  'finance_lancamentos',
  'ia_conversations',
  'ia_usage',
  'jurisprudencia_uso',
  'jurisprudencia_visualizacoes',
  'jurisprudencias',
  'lawyer_oabs',
  'lawyer_templates',
  'logos',
  'member_permission_overrides',
  'modelos_pessoais_revisao_itens',
  'modelos_pessoais_revisoes',
  'modelos_pessoais_versoes',
  'newsletter_envios',
  'newsletter_envios_destinatarios',
  'newsletter_eventos',
  'newsletter_subscribers',
  'notification_preferences',
  'notifications',
  'office_invites',
  'payments',
  'peticao_ab_avaliacoes',
  'prazos',
  'processos',
  'processos_alertas_enviados',
  'provas',
  'stripe_events',
  'support_chat_history',
  'support_tickets',
  'task_comments',
  'task_events',
  'trial_signup_ips',
]

const header = `/**
 * Tipos Database do Supabase — fonte: docs/schema-producao.md (+ colunas
 * confirmadas em produção para documents/clients/offices).
 *
 * NÃO inclui: profiles, lawyers.nome, lawyers.user_id, documents.qualidade_pendente,
 * documents.type, documents.mime_type, documents.file_url (inexistentes em produção).
 * offices: só colunas confirmadas (sem descricao_curta/tipo_atuacao/onboarding_*).
 *
 * Montado manualmente a partir do schema (não veio de \`npx supabase gen types\`).
 * Tabelas satélite usam Row/Insert/Update abertos (Record) para não travar o build.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
`

let body = header
for (const [name, def] of Object.entries(strict)) {
  body += `      ${name}: ${def}\n`
}
for (const name of looseTables) {
  if (strict[name]) continue
  body += `      ${name}: ${loose()}\n`
}
body += `    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [fn: string]: {
        Args: Record<string, unknown>
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row']
export type TablesInsert<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert']
export type TablesUpdate<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update']
`

fs.writeFileSync(path, body)
console.log('Wrote', path.pathname, fs.statSync(path).size)

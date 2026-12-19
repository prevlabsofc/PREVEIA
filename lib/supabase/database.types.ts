/**
 * Tipos Database do Supabase — fonte: docs/schema-producao.md (+ colunas
 * confirmadas em produção para documents/clients/offices).
 *
 * NÃO inclui: profiles, lawyers.nome, lawyers.user_id, documents.qualidade_pendente,
 * documents.type, documents.mime_type, documents.file_url (inexistentes em produção).
 * offices: só colunas confirmadas (sem descricao_curta / tipo_atuacao / onboarding_*).
 *
 * Montado manualmente a partir do schema (não veio de `npx supabase gen types`).
 * Tabelas satélite usam Row/Insert/Update abertos (`Record<string, unknown>`)
 * para não travar o build. `office_invites` é tipado de forma estrita (chave `code`).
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
      lawyers: {
      Row: {
        id: string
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
        tutorial_chat_concluido: boolean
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
        endereco_mesmo_escritorio: boolean | null
        /** Tarefa C — papel de plataforma (ex.: admin_conteudo) */
        papel_plataforma: string | null
        /** Versão dos Termos aceita (migration 20261222_U) */
        termos_versao: string | null
        termos_aceito_em: string | null
        termos_aceito_ip: string | null
        /** PROMPT Y — NPS */
        nps_ultimo_em: string | null
        nps_dispensado_em: string | null
        nps_apos_3_peticoes: boolean | null
        /** Prompt B — conta interna; migration 20270348 */
        is_conta_interna: boolean | null
        /** Tarefa D — card Sobre (autônomo); migration 20270108_D */
        sobre_slogan: string | null
        sobre_texto: string | null
        sobre_areas: string[]
        sobre_exibir: boolean
        /** PROMPT Z4 — indicação */
        codigo_indicacao: string | null
        indicado_por_id: string | null
        /** Migration 20270354 — preferência folha de rosto */
        folha_rosto_posicao: string | null
      }
      Insert: {
        id?: string
        email?: string | null
        name?: string | null
        cpf?: string | null
        oab_number?: string | null
        oab_uf?: string | null
        phone?: string | null
        whatsapp?: string | null
        cidade?: string | null
        estado?: string | null
        cep?: string | null
        endereco?: string | null
        logo_url?: string | null
        signature_url?: string | null
        selfie_url?: string | null
        banner_url?: string | null
        honorarios_pct?: number | null
        fee_percent?: number | null
        trf_padrao?: string | null
        vara_padrao?: string | null
        role?: string | null
        plan?: string | null
        status?: string | null
        trial_start?: string | null
        trial_expires_at?: string | null
        docs_trial_used?: number | null
        docs_limit?: number | null
        docs_used_total?: number | null
        docs_count?: number | null
        onboarding_done?: boolean | null
        tutorial_concluido?: boolean | null
        tutorial_chat_concluido?: boolean
        last_seen?: string | null
        last_login?: string | null
        created_at?: string | null
        updated_at?: string | null
        office_id?: string | null
        office_role?: string | null
        office_name?: string | null
        specialty?: string | null
        stripe_customer_id?: string | null
        stripe_subscription_id?: string | null
        cor_peticao?: string | null
        city?: string | null
        modulos_ativos?: Json | null
        dias_sem_contato_alerta?: number | null
        is_super_admin?: boolean | null
        endereco_citacao_inss?: string | null
        endereco_mesmo_escritorio?: boolean | null
        papel_plataforma?: string | null
        termos_versao?: string | null
        termos_aceito_em?: string | null
        termos_aceito_ip?: string | null
        nps_ultimo_em?: string | null
        nps_dispensado_em?: string | null
        nps_apos_3_peticoes?: boolean | null
        is_conta_interna?: boolean | null
        sobre_slogan?: string | null
        sobre_texto?: string | null
        sobre_areas?: string[]
        sobre_exibir?: boolean
        codigo_indicacao?: string | null
        indicado_por_id?: string | null
        folha_rosto_posicao?: string | null
      }
      Update: {
        id?: string
        email?: string | null
        name?: string | null
        cpf?: string | null
        oab_number?: string | null
        oab_uf?: string | null
        phone?: string | null
        whatsapp?: string | null
        cidade?: string | null
        estado?: string | null
        cep?: string | null
        endereco?: string | null
        logo_url?: string | null
        signature_url?: string | null
        selfie_url?: string | null
        banner_url?: string | null
        honorarios_pct?: number | null
        fee_percent?: number | null
        trf_padrao?: string | null
        vara_padrao?: string | null
        role?: string | null
        plan?: string | null
        status?: string | null
        trial_start?: string | null
        trial_expires_at?: string | null
        docs_trial_used?: number | null
        docs_limit?: number | null
        docs_used_total?: number | null
        docs_count?: number | null
        onboarding_done?: boolean | null
        tutorial_concluido?: boolean | null
        tutorial_chat_concluido?: boolean
        last_seen?: string | null
        last_login?: string | null
        created_at?: string | null
        updated_at?: string | null
        office_id?: string | null
        office_role?: string | null
        office_name?: string | null
        specialty?: string | null
        stripe_customer_id?: string | null
        stripe_subscription_id?: string | null
        cor_peticao?: string | null
        city?: string | null
        modulos_ativos?: Json | null
        dias_sem_contato_alerta?: number | null
        is_super_admin?: boolean | null
        endereco_citacao_inss?: string | null
        endereco_mesmo_escritorio?: boolean | null
        papel_plataforma?: string | null
        termos_versao?: string | null
        termos_aceito_em?: string | null
        termos_aceito_ip?: string | null
        nps_ultimo_em?: string | null
        nps_dispensado_em?: string | null
        nps_apos_3_peticoes?: boolean | null
        is_conta_interna?: boolean | null
        sobre_slogan?: string | null
        sobre_texto?: string | null
        sobre_areas?: string[]
        sobre_exibir?: boolean
        codigo_indicacao?: string | null
        indicado_por_id?: string | null
        folha_rosto_posicao?: string | null
      }
      Relationships: []
    }
    /** Migration 20270359 — rascunhos de formulário de peças (/gerar-peca). */
    rascunhos_peca: {
      Row: {
        id: string
        user_id: string
        office_id: string
        tipo_peca: string
        titulo: string
        dados: Json
        campos_faltando: number
        created_at: string
        updated_at: string
      }
      Insert: {
        id?: string
        user_id: string
        office_id: string
        tipo_peca: string
        titulo: string
        dados?: Json
        campos_faltando?: number
        created_at?: string
        updated_at?: string
      }
      Update: {
        id?: string
        user_id?: string
        office_id?: string
        tipo_peca?: string
        titulo?: string
        dados?: Json
        campos_faltando?: number
        created_at?: string
        updated_at?: string
      }
      Relationships: [
        {
          foreignKeyName: 'rascunhos_peca_user_id_fkey'
          columns: ['user_id']
          isOneToOne: false
          referencedRelation: 'lawyers'
          referencedColumns: ['id']
        },
        {
          foreignKeyName: 'rascunhos_peca_office_id_fkey'
          columns: ['office_id']
          isOneToOne: false
          referencedRelation: 'offices'
          referencedColumns: ['id']
        },
      ]
    }
    /** Migration 20270357 — modelos de preenchimento de formulário. */
    modelos_preenchimento: {
      Row: {
        id: string
        office_id: string
        autor_id: string
        tipo_peca: string
        nome: string
        conteudo: Json
        padrao: boolean
        compartilhado: boolean
        created_at: string
        updated_at: string
      }
      Insert: {
        id?: string
        office_id: string
        autor_id: string
        tipo_peca: string
        nome: string
        conteudo?: Json
        padrao?: boolean
        compartilhado?: boolean
        created_at?: string
        updated_at?: string
      }
      Update: {
        id?: string
        office_id?: string
        autor_id?: string
        tipo_peca?: string
        nome?: string
        conteudo?: Json
        padrao?: boolean
        compartilhado?: boolean
        created_at?: string
        updated_at?: string
      }
      Relationships: [
        {
          foreignKeyName: 'modelos_preenchimento_office_id_fkey'
          columns: ['office_id']
          isOneToOne: false
          referencedRelation: 'offices'
          referencedColumns: ['id']
        },
        {
          foreignKeyName: 'modelos_preenchimento_autor_id_fkey'
          columns: ['autor_id']
          isOneToOne: false
          referencedRelation: 'lawyers'
          referencedColumns: ['id']
        },
      ]
    }
    /** Migration 20270356 — anexos da petição (aba Anexos). */
    document_anexos: {
      Row: {
        id: string
        document_id: string
        office_id: string
        lawyer_id: string | null
        client_id: string | null
        nome: string
        mime: string | null
        size_bytes: number | null
        storage_path: string
        tipo_detectado: string | null
        status: string
        erro_msg: string | null
        campos_json: Json | null
        citar_nas_provas: boolean
        origem: string
        created_at: string
        updated_at: string
      }
      Insert: {
        id?: string
        document_id: string
        office_id: string
        lawyer_id?: string | null
        client_id?: string | null
        nome: string
        mime?: string | null
        size_bytes?: number | null
        storage_path: string
        tipo_detectado?: string | null
        status?: string
        erro_msg?: string | null
        campos_json?: Json | null
        citar_nas_provas?: boolean
        origem?: string
        created_at?: string
        updated_at?: string
      }
      Update: {
        id?: string
        document_id?: string
        office_id?: string
        lawyer_id?: string | null
        client_id?: string | null
        nome?: string
        mime?: string | null
        size_bytes?: number | null
        storage_path?: string
        tipo_detectado?: string | null
        status?: string
        erro_msg?: string | null
        campos_json?: Json | null
        citar_nas_provas?: boolean
        origem?: string
        created_at?: string
        updated_at?: string
      }
      Relationships: []
    }
    documents: {
      Row: {
        id: string
        lawyer_id: string | null
        office_id: string | null
        client_id: string | null
        client_name: string | null
        title: string | null
        content: string | null
        agent_type: string | null
        status: string | null
        /** pendente | em_revisao | revisado | erro (migration 20261215_E / M) */
        revisao_status: string | null
        /** Pontos de atenção da revisão IA (migration 20261221_M) */
        revisao_pontos: Json | null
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
        /** Migration 20270351 — até aplicar em produção, listagens usam created_at. */
        updated_at: string | null
        /** PROMPT Y — documento fictício de exemplo */
        is_exemplo: boolean | null
        /** Migration 20270352 — edição manual SD (opcional até aplicar). */
        content_original: string | null
        content_html: string | null
        folha_html: string | null
        folha_html_original: string | null
        editado_manualmente: boolean | null
        /** Migration 20270354 — folha de rosto universal. */
        folha_rosto_posicao: string | null
        folha_rosto_conteudo: Json | null
        folha_rosto_docx_path: string | null
        folha_rosto_atualizada_em: string | null
      }
      Insert: {
        id?: string
        lawyer_id?: string | null
        office_id?: string | null
        client_id?: string | null
        client_name?: string | null
        title?: string | null
        content?: string | null
        agent_type?: string | null
        status?: string | null
        revisao_status?: string | null
        revisao_pontos?: Json | null
        form_data?: Json | null
        pasta?: string | null
        agent_family?: string | null
        processo_id?: string | null
        numero_processo?: string | null
        protocolo?: string | null
        extracao_json?: Json | null
        access_token?: string | null
        access_token_hash?: string | null
        access_token_created_at?: string | null
        geracao_modo?: string | null
        regeneracoes?: number | null
        edicoes_pos_geracao?: number | null
        primeira_geracao_em?: string | null
        lawyer_snapshot?: Json | null
        created_at?: string | null
        updated_at?: string | null
        is_exemplo?: boolean | null
        content_original?: string | null
        content_html?: string | null
        folha_html?: string | null
        folha_html_original?: string | null
        editado_manualmente?: boolean | null
        folha_rosto_posicao?: string | null
        folha_rosto_conteudo?: Json | null
        folha_rosto_docx_path?: string | null
        folha_rosto_atualizada_em?: string | null
      }
      Update: {
        id?: string
        lawyer_id?: string | null
        office_id?: string | null
        client_id?: string | null
        client_name?: string | null
        title?: string | null
        content?: string | null
        agent_type?: string | null
        status?: string | null
        revisao_status?: string | null
        revisao_pontos?: Json | null
        form_data?: Json | null
        pasta?: string | null
        agent_family?: string | null
        processo_id?: string | null
        numero_processo?: string | null
        protocolo?: string | null
        extracao_json?: Json | null
        access_token?: string | null
        access_token_hash?: string | null
        access_token_created_at?: string | null
        geracao_modo?: string | null
        regeneracoes?: number | null
        edicoes_pos_geracao?: number | null
        primeira_geracao_em?: string | null
        lawyer_snapshot?: Json | null
        created_at?: string | null
        updated_at?: string | null
        is_exemplo?: boolean | null
        content_original?: string | null
        content_html?: string | null
        folha_html?: string | null
        folha_html_original?: string | null
        editado_manualmente?: boolean | null
        folha_rosto_posicao?: string | null
        folha_rosto_conteudo?: Json | null
        folha_rosto_docx_path?: string | null
        folha_rosto_atualizada_em?: string | null
      }
      Relationships: []
    }
      base_juridica_itens: {
        Row: {
          id: string
          tipo: string
          identificador: string
          identificador_norm: string
          ementa: string | null
          fonte_url: string | null
          vigencia_inicio: string | null
          vigencia_fim: string | null
          status: string
          revisado_em: string | null
          revisado_por: string | null
          observacoes: string | null
          beneficio: string | null
          aplicacao_tipo: string | null
          data_referencia: string | null
          aplicar_de: string | null
          aplicar_ate: string | null
          filiado_de: string | null
          filiado_ate: string | null
          ano_requisitos: number | null
          condicao_alternativa: string | null
          aplicar_quando: string | null
          nao_aplicar: string | null
          autorizacao_citacao: string | null
          vigencia_vazia_motivo: string | null
          resultado_auditoria: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          tipo: string
          identificador: string
          identificador_norm: string
          ementa?: string | null
          fonte_url?: string | null
          vigencia_inicio?: string | null
          vigencia_fim?: string | null
          status?: string
          revisado_em?: string | null
          revisado_por?: string | null
          observacoes?: string | null
          beneficio?: string | null
          aplicacao_tipo?: string | null
          data_referencia?: string | null
          aplicar_de?: string | null
          aplicar_ate?: string | null
          filiado_de?: string | null
          filiado_ate?: string | null
          ano_requisitos?: number | null
          condicao_alternativa?: string | null
          aplicar_quando?: string | null
          nao_aplicar?: string | null
          autorizacao_citacao?: string | null
          vigencia_vazia_motivo?: string | null
          resultado_auditoria?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          tipo?: string
          identificador?: string
          identificador_norm?: string
          ementa?: string | null
          fonte_url?: string | null
          vigencia_inicio?: string | null
          vigencia_fim?: string | null
          status?: string
          revisado_em?: string | null
          revisado_por?: string | null
          observacoes?: string | null
          beneficio?: string | null
          aplicacao_tipo?: string | null
          data_referencia?: string | null
          aplicar_de?: string | null
          aplicar_ate?: string | null
          filiado_de?: string | null
          filiado_ate?: string | null
          ano_requisitos?: number | null
          condicao_alternativa?: string | null
          aplicar_quando?: string | null
          nao_aplicar?: string | null
          autorizacao_citacao?: string | null
          vigencia_vazia_motivo?: string | null
          resultado_auditoria?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      base_juridica_parametros: {
        Row: {
          id: string
          item_id: string | null
          chave: string
          beneficio: string | null
          sexo: string | null
          valor_numerico: number
          unidade: string | null
          vigencia_inicio: string | null
          vigencia_fim: string | null
          filiado_de: string | null
          filiado_ate: string | null
          ano_requisitos: number | null
          vigencia_vazia_motivo: string | null
          status: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          item_id?: string | null
          chave: string
          beneficio?: string | null
          sexo?: string | null
          valor_numerico: number
          unidade?: string | null
          vigencia_inicio?: string | null
          vigencia_fim?: string | null
          filiado_de?: string | null
          filiado_ate?: string | null
          ano_requisitos?: number | null
          vigencia_vazia_motivo?: string | null
          status?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          item_id?: string | null
          chave?: string
          beneficio?: string | null
          sexo?: string | null
          valor_numerico?: number
          unidade?: string | null
          vigencia_inicio?: string | null
          vigencia_fim?: string | null
          filiado_de?: string | null
          filiado_ate?: string | null
          ano_requisitos?: number | null
          vigencia_vazia_motivo?: string | null
          status?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      base_juridica_citacao_decisoes: {
        Row: {
          id: string
          document_id: string | null
          citacao: string
          citacao_norm: string | null
          decisao: string
          substituicao_identificador: string | null
          substituicao_item_id: string | null
          user_id: string
          created_at: string
        }
        Insert: {
          id?: string
          document_id?: string | null
          citacao: string
          citacao_norm?: string | null
          decisao: string
          substituicao_identificador?: string | null
          substituicao_item_id?: string | null
          user_id: string
          created_at?: string
        }
        Update: {
          id?: string
          document_id?: string | null
          citacao?: string
          citacao_norm?: string | null
          decisao?: string
          substituicao_identificador?: string | null
          substituicao_item_id?: string | null
          user_id?: string
          created_at?: string
        }
        Relationships: []
      }
      fontes_monitoradas: {
        Row: {
          id: string
          nome: string
          tipo: string
          url: string
          categoria: string
          frequencia: string
          ativo: boolean
          ultimo_hash: string | null
          ultima_checagem: string | null
          ultimo_erro: string | null
          erros_seguidos: number
          meta: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          nome: string
          tipo: string
          url: string
          categoria: string
          frequencia?: string
          ativo?: boolean
          ultimo_hash?: string | null
          ultima_checagem?: string | null
          ultimo_erro?: string | null
          erros_seguidos?: number
          meta?: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          nome?: string
          tipo?: string
          url?: string
          categoria?: string
          frequencia?: string
          ativo?: boolean
          ultimo_hash?: string | null
          ultima_checagem?: string | null
          ultimo_erro?: string | null
          erros_seguidos?: number
          meta?: Json
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      valores_oficiais: {
        Row: {
          id: string
          chave: string
          valor: number
          vigencia_inicio: string
          fonte_url: string
          trecho: string
          status: string
          aplicado_em: string | null
          aplicado_por: string
          versao_anterior: Json | null
          monitor_item_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          chave: string
          valor: number
          vigencia_inicio: string
          fonte_url: string
          trecho: string
          status?: string
          aplicado_em?: string | null
          aplicado_por: string
          versao_anterior?: Json | null
          monitor_item_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          chave?: string
          valor?: number
          vigencia_inicio?: string
          fonte_url?: string
          trecho?: string
          status?: string
          aplicado_em?: string | null
          aplicado_por?: string
          versao_anterior?: Json | null
          monitor_item_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      monitor_itens: {
        Row: {
          id: string
          fonte_id: string | null
          categoria: string
          nivel: string
          titulo: string
          resumo: string | null
          o_que_mudou: string | null
          vigencia_inicio: string | null
          normas_afetadas: string[]
          fonte_url: string
          trecho: string
          status: string
          valor_chave: string | null
          valor_numero: number | null
          base_juridica_item_id: string | null
          valores_oficiais_id: string | null
          aprovado_por: string | null
          aprovado_em: string | null
          comentario: string | null
          rejeitado_por: string | null
          rejeitado_em: string | null
          meta: Json
          lembrete_3d_em: string | null
          lembrete_7d_em: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          fonte_id?: string | null
          categoria: string
          nivel?: string
          titulo: string
          resumo?: string | null
          o_que_mudou?: string | null
          vigencia_inicio?: string | null
          normas_afetadas?: string[]
          fonte_url: string
          trecho: string
          status?: string
          valor_chave?: string | null
          valor_numero?: number | null
          base_juridica_item_id?: string | null
          valores_oficiais_id?: string | null
          aprovado_por?: string | null
          aprovado_em?: string | null
          comentario?: string | null
          rejeitado_por?: string | null
          rejeitado_em?: string | null
          meta?: Json
          lembrete_3d_em?: string | null
          lembrete_7d_em?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          fonte_id?: string | null
          categoria?: string
          nivel?: string
          titulo?: string
          resumo?: string | null
          o_que_mudou?: string | null
          vigencia_inicio?: string | null
          normas_afetadas?: string[]
          fonte_url?: string
          trecho?: string
          status?: string
          valor_chave?: string | null
          valor_numero?: number | null
          base_juridica_item_id?: string | null
          valores_oficiais_id?: string | null
          aprovado_por?: string | null
          aprovado_em?: string | null
          comentario?: string | null
          rejeitado_por?: string | null
          rejeitado_em?: string | null
          meta?: Json
          lembrete_3d_em?: string | null
          lembrete_7d_em?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      monitor_gasto_diario: {
        Row: {
          dia: string
          custo_brl: number
          custo_usd: number
          chamadas: number
          updated_at: string
        }
        Insert: {
          dia: string
          custo_brl?: number
          custo_usd?: number
          chamadas?: number
          updated_at?: string
        }
        Update: {
          dia?: string
          custo_brl?: number
          custo_usd?: number
          chamadas?: number
          updated_at?: string
        }
        Relationships: []
      }
      ia_faq: {
        Row: {
          id: string
          pergunta_canonica: string
          variacoes: string[]
          resposta_revisada: string
          fonte_item_id: string | null
          texto_busca: string
          status: string
          validade_ate: string | null
          revisado_em: string | null
          revisado_por: string | null
          usos_count: number
          observacoes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          pergunta_canonica: string
          variacoes?: string[]
          resposta_revisada: string
          fonte_item_id?: string | null
          texto_busca?: string
          status?: string
          validade_ate?: string | null
          revisado_em?: string | null
          revisado_por?: string | null
          usos_count?: number
          observacoes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          pergunta_canonica?: string
          variacoes?: string[]
          resposta_revisada?: string
          fonte_item_id?: string | null
          texto_busca?: string
          status?: string
          validade_ate?: string | null
          revisado_em?: string | null
          revisado_por?: string | null
          usos_count?: number
          observacoes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      clients: {
      Row: {
        id: string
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
        observacoes_relevantes: string | null
        created_at: string | null
        updated_at: string | null
        /** Base da retenção de anexos (migration 20261222_U) */
        caso_encerrado_em: string | null
        /** PROMPT Y — cliente fictício de exemplo */
        is_exemplo: boolean | null
        /** Opt-in WhatsApp (migration 20261227_Z3) */
        whatsapp_opt_in_em: string | null
        whatsapp_opt_out_em: string | null
      }
      Insert: {
        id?: string
        lawyer_id?: string | null
        office_id?: string | null
        assigned_lawyer_id?: string | null
        name?: string | null
        cpf?: string | null
        rg?: string | null
        birth_date?: string | null
        email?: string | null
        phone?: string | null
        whatsapp?: string | null
        profession?: string | null
        status?: string | null
        zone?: string | null
        sexo?: string | null
        cep?: string | null
        rua?: string | null
        numero?: string | null
        bairro?: string | null
        address?: string | null
        city?: string | null
        state?: string | null
        notes?: string | null
        observacoes_relevantes?: string | null
        created_at?: string | null
        updated_at?: string | null
        caso_encerrado_em?: string | null
        is_exemplo?: boolean | null
        whatsapp_opt_in_em?: string | null
        whatsapp_opt_out_em?: string | null
      }
      Update: {
        id?: string
        lawyer_id?: string | null
        office_id?: string | null
        assigned_lawyer_id?: string | null
        name?: string | null
        cpf?: string | null
        rg?: string | null
        birth_date?: string | null
        email?: string | null
        phone?: string | null
        whatsapp?: string | null
        profession?: string | null
        status?: string | null
        zone?: string | null
        sexo?: string | null
        cep?: string | null
        rua?: string | null
        numero?: string | null
        bairro?: string | null
        address?: string | null
        city?: string | null
        state?: string | null
        notes?: string | null
        observacoes_relevantes?: string | null
        created_at?: string | null
        updated_at?: string | null
        caso_encerrado_em?: string | null
        is_exemplo?: boolean | null
        whatsapp_opt_in_em?: string | null
        whatsapp_opt_out_em?: string | null
      }
      Relationships: []
    }
      offices: {
      Row: {
        id: string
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
        is_active: boolean | null
        /** sonnet | hibrido — Prompt L; default sonnet */
        peticao_modo: string | null
        /** Meses após encerramento do caso (migration 20261222_U); padrão 12 */
        retencao_anexos_meses: number | null
        /** zapsign | clicksign — Prompt Z5; null = não aprovado */
        assinatura_provedor: string | null
        /** Override limite conversas WhatsApp/mês (migration 20261227_Z3) */
        whatsapp_limite_mensal: number | null
        /** Prompt V / T-04 — início da janela pós-cancelamento */
        retencao_cancelamento_inicio: string | null
        /** Data prevista da exclusão definitiva dos dados do escritório */
        exclusao_programada_em: string | null
        retencao_aviso_d7_em: string | null
        retencao_aviso_d1_em: string | null
        /** Tarefa D — card Sobre; migration 20270108_D */
        sobre_slogan: string | null
        sobre_texto: string | null
        sobre_areas: string[]
        sobre_exibir: boolean
        /** left | center — migration 20270325 */
        logo_align: string | null
        /** Prompt B — conta interna (Prev Labs); migration 20270348 */
        is_conta_interna: boolean | null
        /** Migration 20270354 — preferência padrão folha de rosto */
        folha_rosto_posicao: string | null
      }
      Insert: {
        id?: string
        nome?: string | null
        cnpj?: string | null
        oab_sociedade?: string | null
        logo_url?: string | null
        cep?: string | null
        logradouro?: string | null
        numero?: string | null
        complemento?: string | null
        bairro?: string | null
        cidade?: string | null
        uf?: string | null
        email_intimacao?: string | null
        email_comercial?: string | null
        telefone?: string | null
        created_at?: string | null
        owner_id?: string | null
        team_name?: string | null
        parent_office_id?: string | null
        is_active?: boolean | null
        peticao_modo?: string | null
        retencao_anexos_meses?: number | null
        assinatura_provedor?: string | null
        whatsapp_limite_mensal?: number | null
        retencao_cancelamento_inicio?: string | null
        exclusao_programada_em?: string | null
        retencao_aviso_d7_em?: string | null
        retencao_aviso_d1_em?: string | null
        sobre_slogan?: string | null
        sobre_texto?: string | null
        sobre_areas?: string[]
        sobre_exibir?: boolean
        logo_align?: string | null
        is_conta_interna?: boolean | null
        folha_rosto_posicao?: string | null
      }
      Update: {
        id?: string
        nome?: string | null
        cnpj?: string | null
        oab_sociedade?: string | null
        logo_url?: string | null
        cep?: string | null
        logradouro?: string | null
        numero?: string | null
        complemento?: string | null
        bairro?: string | null
        cidade?: string | null
        uf?: string | null
        email_intimacao?: string | null
        email_comercial?: string | null
        telefone?: string | null
        created_at?: string | null
        owner_id?: string | null
        team_name?: string | null
        parent_office_id?: string | null
        is_active?: boolean | null
        peticao_modo?: string | null
        retencao_anexos_meses?: number | null
        assinatura_provedor?: string | null
        whatsapp_limite_mensal?: number | null
        retencao_cancelamento_inicio?: string | null
        exclusao_programada_em?: string | null
        retencao_aviso_d7_em?: string | null
        retencao_aviso_d1_em?: string | null
        sobre_slogan?: string | null
        sobre_texto?: string | null
        sobre_areas?: string[]
        sobre_exibir?: boolean
        logo_align?: string | null
        is_conta_interna?: boolean | null
        folha_rosto_posicao?: string | null
      }
      Relationships: []
    }
      office_members: {
      Row: {
        office_id: string
        lawyer_id: string
        role: string | null
        role_id: string | null
        display_name: string | null
        created_at: string | null
      }
      Insert: {
        office_id?: string
        lawyer_id?: string
        role?: string | null
        role_id?: string | null
        display_name?: string | null
        created_at?: string | null
      }
      Update: {
        office_id?: string
        lawyer_id?: string
        role?: string | null
        role_id?: string | null
        display_name?: string | null
        created_at?: string | null
      }
      Relationships: []
    }
      office_roles: {
      Row: {
        id: string
        nome: string | null
        cor: string | null
        is_system: boolean | null
        office_id: string | null
      }
      Insert: {
        id?: string
        nome?: string | null
        cor?: string | null
        is_system?: boolean | null
        office_id?: string | null
      }
      Update: {
        id?: string
        nome?: string | null
        cor?: string | null
        is_system?: boolean | null
        office_id?: string | null
      }
      Relationships: []
    }
      tasks: {
      Row: {
        id: string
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
        visibilidade: string | null
      }
      Insert: {
        id?: string
        office_id?: string | null
        titulo?: string | null
        descricao?: string | null
        criado_por?: string | null
        responsavel_id?: string | null
        status?: string | null
        prioridade?: string | null
        prazo?: string | null
        cliente_id?: string | null
        tipo_peticao?: string | null
        document_id?: string | null
        checklist?: Json | null
        tipo_tarefa?: string | null
        categoria?: string | null
        beneficio?: string | null
        created_at?: string | null
        concluida_em?: string | null
        iniciada_em?: string | null
        ocultar_criador?: boolean | null
        visibilidade?: string | null
      }
      Update: {
        id?: string
        office_id?: string | null
        titulo?: string | null
        descricao?: string | null
        criado_por?: string | null
        responsavel_id?: string | null
        status?: string | null
        prioridade?: string | null
        prazo?: string | null
        cliente_id?: string | null
        tipo_peticao?: string | null
        document_id?: string | null
        checklist?: Json | null
        tipo_tarefa?: string | null
        categoria?: string | null
        beneficio?: string | null
        created_at?: string | null
        concluida_em?: string | null
        iniciada_em?: string | null
        ocultar_criador?: boolean | null
        visibilidade?: string | null
      }
      Relationships: []
    }
      task_assignees: {
      Row: {
        task_id: string
        lawyer_id: string
        created_at: string | null
      }
      Insert: {
        task_id?: string
        lawyer_id?: string
        created_at?: string | null
      }
      Update: {
        task_id?: string
        lawyer_id?: string
        created_at?: string | null
      }
      Relationships: []
    }
      task_watchers: {
      Row: {
        task_id: string
        lawyer_id: string
      }
      Insert: {
        task_id?: string
        lawyer_id?: string
      }
      Update: {
        task_id?: string
        lawyer_id?: string
      }
      Relationships: []
    }
      office_checklist_templates: {
      Row: {
        office_id: string
        categoria: string
        beneficio: string
        itens: Json | null
        created_by: string | null
        updated_at: string | null
      }
      Insert: {
        office_id?: string
        categoria?: string
        beneficio?: string
        itens?: Json | null
        created_by?: string | null
        updated_at?: string | null
      }
      Update: {
        office_id?: string
        categoria?: string
        beneficio?: string
        itens?: Json | null
        created_by?: string | null
        updated_at?: string | null
      }
      Relationships: []
    }
      armazenamento_arquivos: {
      Row: {
        id: string
        lawyer_id: string
        office_id: string | null
        client_id: string | null
        bucket: string
        path: string
        nome: string
        mime: string
        size_bytes: number
        tipo: string
        contexto: string
        deleted_at: string | null
        deleted_by: string | null
        created_at: string
        updated_at: string
      }
      Insert: {
        id?: string
        lawyer_id: string
        office_id?: string | null
        client_id?: string | null
        bucket?: string
        path: string
        nome: string
        mime?: string
        size_bytes: number
        tipo?: string
        contexto?: string
        deleted_at?: string | null
        deleted_by?: string | null
        created_at?: string
        updated_at?: string
      }
      Update: {
        id?: string
        lawyer_id?: string
        office_id?: string | null
        client_id?: string | null
        bucket?: string
        path?: string
        nome?: string
        mime?: string
        size_bytes?: number
        tipo?: string
        contexto?: string
        deleted_at?: string | null
        deleted_by?: string | null
        created_at?: string
        updated_at?: string
      }
      Relationships: []
    }
      armazenamento_uso: {
      Row: {
        id: string
        escopo: string
        user_id: string | null
        office_id: string | null
        bytes_usados: number
        bytes_pdf: number
        bytes_imagem: number
        bytes_documento: number
        bytes_outro: number
        updated_at: string
        created_at: string
      }
      Insert: {
        id?: string
        escopo: string
        user_id?: string | null
        office_id?: string | null
        bytes_usados?: number
        bytes_pdf?: number
        bytes_imagem?: number
        bytes_documento?: number
        bytes_outro?: number
        updated_at?: string
        created_at?: string
      }
      Update: {
        id?: string
        escopo?: string
        user_id?: string | null
        office_id?: string | null
        bytes_usados?: number
        bytes_pdf?: number
        bytes_imagem?: number
        bytes_documento?: number
        bytes_outro?: number
        updated_at?: string
        created_at?: string
      }
      Relationships: []
    }
      armazenamento_cota_mensal: {
      Row: {
        id: string
        escopo: string
        user_id: string | null
        office_id: string | null
        periodo: string
        pdf_count: number
        imagem_count: number
        paginas_leitura: number
        updated_at: string
        created_at: string
      }
      Insert: {
        id?: string
        escopo: string
        user_id?: string | null
        office_id?: string | null
        periodo: string
        pdf_count?: number
        imagem_count?: number
        paginas_leitura?: number
        updated_at?: string
        created_at?: string
      }
      Update: {
        id?: string
        escopo?: string
        user_id?: string | null
        office_id?: string | null
        periodo?: string
        pdf_count?: number
        imagem_count?: number
        paginas_leitura?: number
        updated_at?: string
        created_at?: string
      }
      Relationships: []
    }
      cota_uso: {
      Row: {
        user_id: string | null
        office_id: string | null
        periodo: string
        escopo: string | null
        peticoes: number | null
        mensagens: number | null
        anexos: number | null
        contratos_ia: number | null
        updated_at: string | null
        created_at: string | null
      }
      Insert: {
        user_id?: string | null
        office_id?: string | null
        periodo?: string
        escopo?: string | null
        peticoes?: number | null
        mensagens?: number | null
        anexos?: number | null
        contratos_ia?: number | null
        updated_at?: string | null
        created_at?: string | null
      }
      Update: {
        user_id?: string | null
        office_id?: string | null
        periodo?: string
        escopo?: string | null
        peticoes?: number | null
        mensagens?: number | null
        anexos?: number | null
        contratos_ia?: number | null
        updated_at?: string | null
        created_at?: string | null
      }
      Relationships: []
    }
      assinaturas: {
      Row: {
        id: string
        lawyer_id: string | null
        office_id: string | null
        plano: string | null
        ciclo: string | null
        status: string | null
        valor_centavos: number | null
        current_period_end: string | null
        metadata: Json | null
        provedor: string | null
        provedor_customer_id: string | null
        provedor_subscription_id: string | null
        metodo_pagamento: string | null
        pix_checkout_url: string | null
        pix_order_nsu: string | null
        pix_lembrete_enviado_em: string | null
        acesso_bloqueado_em: string | null
        updated_at: string | null
        created_at: string | null
      }
      Insert: {
        id?: string
        lawyer_id?: string | null
        office_id?: string | null
        plano?: string | null
        ciclo?: string | null
        status?: string | null
        valor_centavos?: number | null
        current_period_end?: string | null
        metadata?: Json | null
        provedor?: string | null
        provedor_customer_id?: string | null
        provedor_subscription_id?: string | null
        metodo_pagamento?: string | null
        pix_checkout_url?: string | null
        pix_order_nsu?: string | null
        pix_lembrete_enviado_em?: string | null
        acesso_bloqueado_em?: string | null
        updated_at?: string | null
        created_at?: string | null
      }
      Update: {
        id?: string
        lawyer_id?: string | null
        office_id?: string | null
        plano?: string | null
        ciclo?: string | null
        status?: string | null
        valor_centavos?: number | null
        current_period_end?: string | null
        metadata?: Json | null
        provedor?: string | null
        provedor_customer_id?: string | null
        provedor_subscription_id?: string | null
        metodo_pagamento?: string | null
        pix_checkout_url?: string | null
        pix_order_nsu?: string | null
        pix_lembrete_enviado_em?: string | null
        acesso_bloqueado_em?: string | null
        updated_at?: string | null
        created_at?: string | null
      }
      Relationships: []
    }
      chat_conversations: {
      Row: {
        id: string
        office_id: string | null
        type: string | null
        name: string | null
        description: string | null
        photo_url: string | null
        fundo_url: string | null
        fechado: boolean | null
        created_by: string | null
        created_at: string | null
        updated_at: string | null
        last_message_content: string | null
        last_message_at: string | null
      }
      Insert: {
        id?: string
        office_id?: string | null
        type?: string | null
        name?: string | null
        description?: string | null
        photo_url?: string | null
        fundo_url?: string | null
        fechado?: boolean | null
        created_by?: string | null
        created_at?: string | null
        updated_at?: string | null
        last_message_content?: string | null
        last_message_at?: string | null
      }
      Update: {
        id?: string
        office_id?: string | null
        type?: string | null
        name?: string | null
        description?: string | null
        photo_url?: string | null
        fundo_url?: string | null
        fechado?: boolean | null
        created_by?: string | null
        created_at?: string | null
        updated_at?: string | null
        last_message_content?: string | null
        last_message_at?: string | null
      }
      Relationships: []
    }
      chat_conversation_members: {
      Row: {
        conversation_id: string
        user_id: string
        role: string | null
        joined_at: string | null
      }
      Insert: {
        conversation_id?: string
        user_id?: string
        role?: string | null
        joined_at?: string | null
      }
      Update: {
        conversation_id?: string
        user_id?: string
        role?: string | null
        joined_at?: string | null
      }
      Relationships: []
    }
      chat_messages: {
      Row: {
        id: string
        conversation_id: string | null
        sender_id: string | null
        sender_name: string | null
        content: string | null
        created_at: string | null
      }
      Insert: {
        id?: string
        conversation_id?: string | null
        sender_id?: string | null
        sender_name?: string | null
        content?: string | null
        created_at?: string | null
      }
      Update: {
        id?: string
        conversation_id?: string | null
        sender_id?: string | null
        sender_name?: string | null
        content?: string | null
        created_at?: string | null
      }
      Relationships: []
    }
      chat_reads: {
      Row: {
        conversation_id: string
        user_id: string
        last_read_at: string | null
      }
      Insert: {
        conversation_id?: string
        user_id?: string
        last_read_at?: string | null
      }
      Update: {
        conversation_id?: string
        user_id?: string
        last_read_at?: string | null
      }
      Relationships: []
    }
      oab_tabelas: {
      Row: {
        id: string
        uf: string
        ano: number | null
        nome: string | null
        itens: Json | null
        fonte_url: string | null
        consultado_em: string | null
        verificado_por: string | null
        atualizado_em: string | null
        meta: Json | null
      }
      Insert: {
        id?: string
        uf?: string
        ano?: number | null
        nome?: string | null
        itens?: Json | null
        fonte_url?: string | null
        consultado_em?: string | null
        verificado_por?: string | null
        atualizado_em?: string | null
        meta?: Json | null
      }
      Update: {
        id?: string
        uf?: string
        ano?: number | null
        nome?: string | null
        itens?: Json | null
        fonte_url?: string | null
        consultado_em?: string | null
        verificado_por?: string | null
        atualizado_em?: string | null
        meta?: Json | null
      }
      Relationships: []
    }
      contract_fees: {
      Row: {
        id: string
        client_id: string
        contract_id: string | null
        etapa: string
        tipo: string | null
        valor: number | null
        descricao: string | null
        meta: Json | null
        created_at: string | null
        updated_at: string | null
      }
      Insert: {
        id?: string
        client_id: string
        contract_id?: string | null
        etapa: string
        tipo?: string | null
        valor?: number | null
        descricao?: string | null
        meta?: Json | null
        created_at?: string | null
        updated_at?: string | null
      }
      Update: {
        id?: string
        client_id?: string
        contract_id?: string | null
        etapa?: string
        tipo?: string | null
        valor?: number | null
        descricao?: string | null
        meta?: Json | null
        created_at?: string | null
        updated_at?: string | null
      }
      Relationships: []
    }
      modelos_pessoais: {
      Row: {
        id: string
        lawyer_id: string | null
        autor_id: string | null
        office_id: string | null
        nome: string | null
        titulo: string | null
        tipo: string | null
        categoria: string | null
        compartilhado: boolean | null
        conteudo: string | null
        variaveis: Json | null
        origem_arquivo: string | null
        arquivo_original_path: string | null
        arquivo_original_nome: string | null
        arquivo_mime: string | null
        arquivo_template_path: string | null
        preview_original: string | null
        preview_clone: string | null
        versao: number | null
        aviso_pdf: boolean | null
        revisao_visual_confirmada: boolean | null
        pdf_escaneado: boolean | null
        usos_count: number | null
        visibilidade: string | null
        status: string | null
        /** Migration 20261219_N — data da última correção aprovada na fila */
        revisado_em: string | null
        /** Migration 20261221_R — regras IA por seção */
        regras_secoes: Json | null
        beneficio: string | null
        origem_criacao: string | null
        created_at: string | null
        updated_at: string | null
      }
      Insert: {
        id?: string
        lawyer_id?: string | null
        autor_id?: string | null
        office_id?: string | null
        nome?: string | null
        titulo?: string | null
        tipo?: string | null
        categoria?: string | null
        compartilhado?: boolean | null
        conteudo?: string | null
        variaveis?: Json | null
        origem_arquivo?: string | null
        arquivo_original_path?: string | null
        arquivo_original_nome?: string | null
        arquivo_mime?: string | null
        arquivo_template_path?: string | null
        preview_original?: string | null
        preview_clone?: string | null
        versao?: number | null
        aviso_pdf?: boolean | null
        revisao_visual_confirmada?: boolean | null
        pdf_escaneado?: boolean | null
        usos_count?: number | null
        visibilidade?: string | null
        status?: string | null
        revisado_em?: string | null
        regras_secoes?: Json | null
        beneficio?: string | null
        origem_criacao?: string | null
        created_at?: string | null
        updated_at?: string | null
      }
      Update: {
        id?: string
        lawyer_id?: string | null
        autor_id?: string | null
        office_id?: string | null
        nome?: string | null
        titulo?: string | null
        tipo?: string | null
        categoria?: string | null
        compartilhado?: boolean | null
        conteudo?: string | null
        variaveis?: Json | null
        origem_arquivo?: string | null
        arquivo_original_path?: string | null
        arquivo_original_nome?: string | null
        arquivo_mime?: string | null
        arquivo_template_path?: string | null
        preview_original?: string | null
        preview_clone?: string | null
        versao?: number | null
        aviso_pdf?: boolean | null
        revisao_visual_confirmada?: boolean | null
        pdf_escaneado?: boolean | null
        usos_count?: number | null
        visibilidade?: string | null
        status?: string | null
        revisado_em?: string | null
        regras_secoes?: Json | null
        beneficio?: string | null
        origem_criacao?: string | null
        created_at?: string | null
        updated_at?: string | null
      }
      Relationships: []
    }
      modelos_correcao_fila: {
      Row: {
        id: string
        escopo: string
        modelo_tipo: string
        modelo_ref: string
        modelo_nome: string
        modelo_pessoal_id: string | null
        lawyer_template_id: string | null
        padrao_id: string | null
        office_id: string | null
        trecho_atual: string
        trecho_sugerido: string
        motivo: string
        fonte_id: string | null
        fonte_citacao: string | null
        fonte_descricao: string | null
        origem: string
        origem_ref: string | null
        status: string
        decidido_por: string | null
        decidido_em: string | null
        motivo_rejeicao: string | null
        versao_aplicada: number | null
        mudanca_resumo: string | null
        revisado_em: string | null
        created_by: string | null
        created_at: string
        updated_at: string
      }
      Insert: {
        id?: string
        escopo: string
        modelo_tipo: string
        modelo_ref: string
        modelo_nome?: string
        modelo_pessoal_id?: string | null
        lawyer_template_id?: string | null
        padrao_id?: string | null
        office_id?: string | null
        trecho_atual?: string
        trecho_sugerido?: string
        motivo?: string
        fonte_id?: string | null
        fonte_citacao?: string | null
        fonte_descricao?: string | null
        origem?: string
        origem_ref?: string | null
        status?: string
        decidido_por?: string | null
        decidido_em?: string | null
        motivo_rejeicao?: string | null
        versao_aplicada?: number | null
        mudanca_resumo?: string | null
        revisado_em?: string | null
        created_by?: string | null
        created_at?: string
        updated_at?: string
      }
      Update: {
        id?: string
        escopo?: string
        modelo_tipo?: string
        modelo_ref?: string
        modelo_nome?: string
        modelo_pessoal_id?: string | null
        lawyer_template_id?: string | null
        padrao_id?: string | null
        office_id?: string | null
        trecho_atual?: string
        trecho_sugerido?: string
        motivo?: string
        fonte_id?: string | null
        fonte_citacao?: string | null
        fonte_descricao?: string | null
        origem?: string
        origem_ref?: string | null
        status?: string
        decidido_por?: string | null
        decidido_em?: string | null
        motivo_rejeicao?: string | null
        versao_aplicada?: number | null
        mudanca_resumo?: string | null
        revisado_em?: string | null
        created_by?: string | null
        created_at?: string
        updated_at?: string
      }
      Relationships: []
    }
      modelos_sistema_versoes: {
      Row: {
        id: string
        padrao_id: string
        versao: number
        conteudo: string
        mudanca_resumo: string
        sugestao_id: string | null
        revisado_em: string
        revisado_por: string | null
        created_at: string
      }
      Insert: {
        id?: string
        padrao_id: string
        versao?: number
        conteudo?: string
        mudanca_resumo?: string
        sugestao_id?: string | null
        revisado_em?: string
        revisado_por?: string | null
        created_at?: string
      }
      Update: {
        id?: string
        padrao_id?: string
        versao?: number
        conteudo?: string
        mudanca_resumo?: string
        sugestao_id?: string | null
        revisado_em?: string
        revisado_por?: string | null
        created_at?: string
      }
      Relationships: []
    }
      modelos_pessoais_usos: {
      Row: {
        id: string
        modelo_id: string | null
        lawyer_id: string | null
        client_id: string | null
        document_id: string | null
        task_id: string | null
        formato: string | null
        created_at: string | null
      }
      Insert: {
        id?: string
        modelo_id?: string | null
        lawyer_id?: string | null
        client_id?: string | null
        document_id?: string | null
        task_id?: string | null
        formato?: string | null
        created_at?: string | null
      }
      Update: {
        id?: string
        modelo_id?: string | null
        lawyer_id?: string | null
        client_id?: string | null
        document_id?: string | null
        task_id?: string | null
        formato?: string | null
        created_at?: string | null
      }
      Relationships: []
    }
      ia_memoria: {
      Row: {
        id: string
        lawyer_id: string | null
        office_id: string | null
        tipo: string | null
        conteudo: string | null
        created_at: string | null
      }
      Insert: {
        id?: string
        lawyer_id?: string | null
        office_id?: string | null
        tipo?: string | null
        conteudo?: string | null
        created_at?: string | null
      }
      Update: {
        id?: string
        lawyer_id?: string | null
        office_id?: string | null
        tipo?: string | null
        conteudo?: string | null
        created_at?: string | null
      }
      Relationships: []
    }
      aprovacoes_cliente: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      portal_cliente_links: {
      Row: {
        id: string
        client_id: string
        office_id: string | null
        token_hash: string
        status: string
        expires_at: string
        created_by: string | null
        created_at: string
        revoked_at: string | null
        identity_confirmed_at: string | null
        identity_method: string | null
        lgpd_aceito_em: string | null
        lgpd_aceito_ip: string | null
        lgpd_versao: string | null
        snapshot: Record<string, unknown>
      }
      Insert: {
        id?: string
        client_id: string
        office_id?: string | null
        token_hash: string
        status?: string
        expires_at: string
        created_by?: string | null
        created_at?: string
        revoked_at?: string | null
        identity_confirmed_at?: string | null
        identity_method?: string | null
        lgpd_aceito_em?: string | null
        lgpd_aceito_ip?: string | null
        lgpd_versao?: string | null
        snapshot?: Record<string, unknown>
      }
      Update: {
        id?: string
        client_id?: string
        office_id?: string | null
        token_hash?: string
        status?: string
        expires_at?: string
        created_by?: string | null
        created_at?: string
        revoked_at?: string | null
        identity_confirmed_at?: string | null
        identity_method?: string | null
        lgpd_aceito_em?: string | null
        lgpd_aceito_ip?: string | null
        lgpd_versao?: string | null
        snapshot?: Record<string, unknown>
      }
      Relationships: []
    }
      portal_cliente_acessos: {
      Row: {
        id: string
        link_id: string
        client_id: string
        office_id: string | null
        acao: string
        ip: string | null
        user_agent: string | null
        meta: Record<string, unknown>
        created_at: string
      }
      Insert: {
        id?: string
        link_id: string
        client_id: string
        office_id?: string | null
        acao?: string
        ip?: string | null
        user_agent?: string | null
        meta?: Record<string, unknown>
        created_at?: string
      }
      Update: {
        id?: string
        link_id?: string
        client_id?: string
        office_id?: string | null
        acao?: string
        ip?: string | null
        user_agent?: string | null
        meta?: Record<string, unknown>
        created_at?: string
      }
      Relationships: []
    }
      portal_checklist_itens: {
      Row: {
        id: string
        client_id: string
        office_id: string | null
        titulo: string
        descricao: string | null
        ordem: number
        obrigatorio: boolean
        status: string
        created_by: string | null
        created_at: string
        updated_at: string
      }
      Insert: {
        id?: string
        client_id: string
        office_id?: string | null
        titulo: string
        descricao?: string | null
        ordem?: number
        obrigatorio?: boolean
        status?: string
        created_by?: string | null
        created_at?: string
        updated_at?: string
      }
      Update: {
        id?: string
        client_id?: string
        office_id?: string | null
        titulo?: string
        descricao?: string | null
        ordem?: number
        obrigatorio?: boolean
        status?: string
        created_by?: string | null
        created_at?: string
        updated_at?: string
      }
      Relationships: []
    }
      portal_uploads: {
      Row: {
        id: string
        client_id: string
        office_id: string | null
        link_id: string | null
        checklist_item_id: string | null
        armazenamento_arquivo_id: string | null
        document_id: string | null
        bucket: string
        path: string
        nome: string
        mime: string | null
        size_bytes: number
        created_at: string
      }
      Insert: {
        id?: string
        client_id: string
        office_id?: string | null
        link_id?: string | null
        checklist_item_id?: string | null
        armazenamento_arquivo_id?: string | null
        document_id?: string | null
        bucket?: string
        path: string
        nome: string
        mime?: string | null
        size_bytes?: number
        created_at?: string
      }
      Update: {
        id?: string
        client_id?: string
        office_id?: string | null
        link_id?: string | null
        checklist_item_id?: string | null
        armazenamento_arquivo_id?: string | null
        document_id?: string | null
        bucket?: string
        path?: string
        nome?: string
        mime?: string | null
        size_bytes?: number
        created_at?: string
      }
      Relationships: []
    }
      portal_etapas: {
      Row: {
        id: string
        client_id: string
        office_id: string | null
        chave: string
        titulo: string
        ordem: number
        status: string
        updated_by: string | null
        created_at: string
        updated_at: string
      }
      Insert: {
        id?: string
        client_id: string
        office_id?: string | null
        chave: string
        titulo: string
        ordem?: number
        status?: string
        updated_by?: string | null
        created_at?: string
        updated_at?: string
      }
      Update: {
        id?: string
        client_id?: string
        office_id?: string | null
        chave?: string
        titulo?: string
        ordem?: number
        status?: string
        updated_by?: string | null
        created_at?: string
        updated_at?: string
      }
      Relationships: []
    }
      portal_recados: {
      Row: {
        id: string
        client_id: string
        office_id: string | null
        texto: string
        created_by: string | null
        created_at: string
        lido_em: string | null
      }
      Insert: {
        id?: string
        client_id: string
        office_id?: string | null
        texto: string
        created_by?: string | null
        created_at?: string
        lido_em?: string | null
      }
      Update: {
        id?: string
        client_id?: string
        office_id?: string | null
        texto?: string
        created_by?: string | null
        created_at?: string
        lido_em?: string | null
      }
      Relationships: []
    }
      artigos: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      audit_logs: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      chat_active_views: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      chat_acoes_log: {
      Row: {
        id: string
        user_id: string
        office_id: string | null
        acao: string
        entrada_resumo: string
        resultado: string
        sucesso: boolean
        reversivel: boolean
        undo_token: string | null
        undo_expires_at: string | null
        undo_usado_em: string | null
        undo_payload: Record<string, unknown> | null
        conversation_id: string | null
        created_at: string
      }
      Insert: {
        id?: string
        user_id: string
        office_id?: string | null
        acao: string
        entrada_resumo?: string
        resultado?: string
        sucesso?: boolean
        reversivel?: boolean
        undo_token?: string | null
        undo_expires_at?: string | null
        undo_usado_em?: string | null
        undo_payload?: Record<string, unknown> | null
        conversation_id?: string | null
        created_at?: string
      }
      Update: {
        id?: string
        user_id?: string
        office_id?: string | null
        acao?: string
        entrada_resumo?: string
        resultado?: string
        sucesso?: boolean
        reversivel?: boolean
        undo_token?: string | null
        undo_expires_at?: string | null
        undo_usado_em?: string | null
        undo_payload?: Record<string, unknown> | null
        conversation_id?: string | null
        created_at?: string
      }
      Relationships: []
    }
      chat_acoes_pendentes: {
      Row: {
        id: string
        token: string
        user_id: string
        office_id: string | null
        acao: string
        input: Record<string, unknown>
        resumo: string
        cota_info: Record<string, unknown> | null
        conversation_id: string | null
        expires_at: string
        used_at: string | null
        cancelled_at: string | null
        created_at: string
      }
      Insert: {
        id?: string
        token: string
        user_id: string
        office_id?: string | null
        acao: string
        input?: Record<string, unknown>
        resumo?: string
        cota_info?: Record<string, unknown> | null
        conversation_id?: string | null
        expires_at: string
        used_at?: string | null
        cancelled_at?: string | null
        created_at?: string
      }
      Update: {
        id?: string
        token?: string
        user_id?: string
        office_id?: string | null
        acao?: string
        input?: Record<string, unknown>
        resumo?: string
        cota_info?: Record<string, unknown> | null
        conversation_id?: string | null
        expires_at?: string
        used_at?: string | null
        cancelled_at?: string | null
        created_at?: string
      }
      Relationships: []
    }
      chat_user_prefs: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      checkout_pagamentos: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      client_imports: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      client_notes: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      cota_eventos: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      cota_pacotes: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      cota_rate_hora: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      custom_agents: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      document_avaliacoes: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      email_lembretes: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      /** Migration 20270363 — erros técnicos do cliente (MRP-*) */
      erros_cliente: {
        Row: {
          id: string
          codigo: string
          tipo: string
          origem: string | null
          origem_registro: string
          lawyer_id: string
          office_id: string | null
          rota_tela: string | null
          rota_api: string | null
          metodo: string | null
          status_http: number | null
          mensagem_tecnica: string | null
          horario_cliente: string | null
          versao_app: string | null
          navegador: string | null
          sentry_event_id: string | null
          feedback_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          codigo: string
          tipo: string
          origem?: string | null
          origem_registro?: string
          lawyer_id: string
          office_id?: string | null
          rota_tela?: string | null
          rota_api?: string | null
          metodo?: string | null
          status_http?: number | null
          mensagem_tecnica?: string | null
          horario_cliente?: string | null
          versao_app?: string | null
          navegador?: string | null
          sentry_event_id?: string | null
          feedback_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          codigo?: string
          tipo?: string
          origem?: string | null
          origem_registro?: string
          lawyer_id?: string
          office_id?: string | null
          rota_tela?: string | null
          rota_api?: string | null
          metodo?: string | null
          status_http?: number | null
          mensagem_tecnica?: string | null
          horario_cliente?: string | null
          versao_app?: string | null
          navegador?: string | null
          sentry_event_id?: string | null
          feedback_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      feature_flags: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      finance_categories: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      finance_lancamentos: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      ia_anexos_resumo: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      ia_conversations: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      /** Migration 20270350 — compartilhamento Marple IA */
      conversa_compartilhamentos: {
        Row: {
          id: string
          conversa_id: string
          usuario_id: string
          papel: 'visualizador' | 'editor'
          criado_por: string
          criado_em: string
        }
        Insert: {
          id?: string
          conversa_id: string
          usuario_id: string
          papel: 'visualizador' | 'editor'
          criado_por: string
          criado_em?: string
        }
        Update: {
          id?: string
          conversa_id?: string
          usuario_id?: string
          papel?: 'visualizador' | 'editor'
          criado_por?: string
          criado_em?: string
        }
        Relationships: []
      }
      conversa_pedidos_acesso: {
        Row: {
          id: string
          conversa_id: string
          usuario_id: string
          status: 'pendente' | 'aprovado' | 'recusado' | 'cancelado'
          papel_sugerido: 'visualizador' | 'editor' | null
          resolvido_por: string | null
          resolvido_em: string | null
          criado_em: string
        }
        Insert: {
          id?: string
          conversa_id: string
          usuario_id: string
          status?: 'pendente' | 'aprovado' | 'recusado' | 'cancelado'
          papel_sugerido?: 'visualizador' | 'editor' | null
          resolvido_por?: string | null
          resolvido_em?: string | null
          criado_em?: string
        }
        Update: {
          id?: string
          conversa_id?: string
          usuario_id?: string
          status?: 'pendente' | 'aprovado' | 'recusado' | 'cancelado'
          papel_sugerido?: 'visualizador' | 'editor' | null
          resolvido_por?: string | null
          resolvido_em?: string | null
          criado_em?: string
        }
        Relationships: []
      }
      ia_usage: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      jurisprudencia_uso: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      jurisprudencia_visualizacoes: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      jurisprudencias: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      lawyer_oabs: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      lawyer_templates: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      logos: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      lgpd_acesso_documentos_log: {
      Row: {
        id: string
        office_id: string | null
        lawyer_id: string
        client_id: string | null
        document_id: string | null
        storage_path: string | null
        titulo: string | null
        categoria: string
        /** visualizacao | download — migration 20270109_LGPD2 */
        acao: string | null
        created_at: string
      }
      Insert: {
        id?: string
        office_id?: string | null
        lawyer_id: string
        client_id?: string | null
        document_id?: string | null
        storage_path?: string | null
        titulo?: string | null
        categoria?: string
        acao?: string | null
        created_at?: string
      }
      Update: {
        id?: string
        office_id?: string | null
        lawyer_id?: string
        client_id?: string | null
        document_id?: string | null
        storage_path?: string | null
        titulo?: string | null
        categoria?: string
        acao?: string | null
        created_at?: string
      }
      Relationships: []
    }
      lgpd_exclusoes_log: {
      Row: {
        id: string
        office_id: string | null
        client_id: string | null
        client_nome: string | null
        acionado_por: string | null
        origem: string
        resumo: Json
        created_at: string
      }
      Insert: {
        id?: string
        office_id?: string | null
        client_id?: string | null
        client_nome?: string | null
        acionado_por?: string | null
        origem?: string
        resumo?: Json
        created_at?: string
      }
      Update: {
        id?: string
        office_id?: string | null
        client_id?: string | null
        client_nome?: string | null
        acionado_por?: string | null
        origem?: string
        resumo?: Json
        created_at?: string
      }
      Relationships: []
    }
      lgpd_retencao_avisos: {
      Row: {
        id: string
        client_id: string
        office_id: string | null
        avisado_em: string
        exclusao_prevista_em: string
      }
      Insert: {
        id?: string
        client_id: string
        office_id?: string | null
        avisado_em?: string
        exclusao_prevista_em: string
      }
      Update: {
        id?: string
        client_id?: string
        office_id?: string | null
        avisado_em?: string
        exclusao_prevista_em?: string
      }
      Relationships: []
    }
      /** Prompt V — pedidos de Exportar tudo */
      exportacao_solicitacoes: {
        Row: {
          id: string
          office_id: string
          lawyer_id: string
          escopo: string
          status: string
          storage_bucket: string
          storage_path: string | null
          tamanho_bytes: number | null
          itens_resumo: Json
          erro_mensagem: string | null
          link_expira_em: string | null
          notificado_em: string | null
          email_enviado_em: string | null
          started_at: string | null
          finished_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          office_id: string
          lawyer_id: string
          escopo?: string
          status?: string
          storage_bucket?: string
          storage_path?: string | null
          tamanho_bytes?: number | null
          itens_resumo?: Json
          erro_mensagem?: string | null
          link_expira_em?: string | null
          notificado_em?: string | null
          email_enviado_em?: string | null
          started_at?: string | null
          finished_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          office_id?: string
          lawyer_id?: string
          escopo?: string
          status?: string
          storage_bucket?: string
          storage_path?: string | null
          tamanho_bytes?: number | null
          itens_resumo?: Json
          erro_mensagem?: string | null
          link_expira_em?: string | null
          notificado_em?: string | null
          email_enviado_em?: string | null
          started_at?: string | null
          finished_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      /** Prompt V / T-04 — auditoria retenção pós-cancelamento */
      retencao_cancelamento_log: {
        Row: {
          id: string
          office_id: string | null
          office_nome: string | null
          owner_id: string | null
          origem: string
          acao: string
          resumo: Json
          created_at: string
        }
        Insert: {
          id?: string
          office_id?: string | null
          office_nome?: string | null
          owner_id?: string | null
          origem?: string
          acao: string
          resumo?: Json
          created_at?: string
        }
        Update: {
          id?: string
          office_id?: string | null
          office_nome?: string | null
          owner_id?: string | null
          origem?: string
          acao?: string
          resumo?: Json
          created_at?: string
        }
        Relationships: []
      }
      cnis_extracoes: {
      Row: {
        id: string
        office_id: string
        client_id: string | null
        lawyer_id: string
        document_id: string | null
        storage_path: string | null
        nome_arquivo: string | null
        nit: string | null
        cpf_segurado: string | null
        nome_segurado: string | null
        vinculos: Json
        remuneracoes: Json
        indicadores: Json
        calculos_resumo: Json
        texto_bruto_chars: number | null
        usou_haiku: boolean
        status: string
        revisado_em: string | null
        created_at: string
        updated_at: string
      }
      Insert: {
        id?: string
        office_id: string
        client_id?: string | null
        lawyer_id: string
        document_id?: string | null
        storage_path?: string | null
        nome_arquivo?: string | null
        nit?: string | null
        cpf_segurado?: string | null
        nome_segurado?: string | null
        vinculos?: Json
        remuneracoes?: Json
        indicadores?: Json
        calculos_resumo?: Json
        texto_bruto_chars?: number | null
        usou_haiku?: boolean
        status?: string
        revisado_em?: string | null
        created_at?: string
        updated_at?: string
      }
      Update: {
        id?: string
        office_id?: string
        client_id?: string | null
        lawyer_id?: string
        document_id?: string | null
        storage_path?: string | null
        nome_arquivo?: string | null
        nit?: string | null
        cpf_segurado?: string | null
        nome_segurado?: string | null
        vinculos?: Json
        remuneracoes?: Json
        indicadores?: Json
        calculos_resumo?: Json
        texto_bruto_chars?: number | null
        usou_haiku?: boolean
        status?: string
        revisado_em?: string | null
        created_at?: string
        updated_at?: string
      }
      Relationships: []
    }
      assinaturas_digitais: {
      Row: {
        id: string
        office_id: string
        client_id: string | null
        lawyer_id: string
        document_id: string | null
        tipo_documento: string
        titulo: string | null
        provedor: string
        status: string
        external_doc_id: string | null
        external_envelope_id: string | null
        signers: Json
        webhook_events: Json
        signed_pdf_path: string | null
        signed_pdf_url: string | null
        erro_mensagem: string | null
        enviado_em: string | null
        assinado_em: string | null
        created_at: string
        updated_at: string
      }
      Insert: {
        id?: string
        office_id: string
        client_id?: string | null
        lawyer_id: string
        document_id?: string | null
        tipo_documento?: string
        titulo?: string | null
        provedor?: string
        status?: string
        external_doc_id?: string | null
        external_envelope_id?: string | null
        signers?: Json
        webhook_events?: Json
        signed_pdf_path?: string | null
        signed_pdf_url?: string | null
        erro_mensagem?: string | null
        enviado_em?: string | null
        assinado_em?: string | null
        created_at?: string
        updated_at?: string
      }
      Update: {
        id?: string
        office_id?: string
        client_id?: string | null
        lawyer_id?: string
        document_id?: string | null
        tipo_documento?: string
        titulo?: string | null
        provedor?: string
        status?: string
        external_doc_id?: string | null
        external_envelope_id?: string | null
        signers?: Json
        webhook_events?: Json
        signed_pdf_path?: string | null
        signed_pdf_url?: string | null
        erro_mensagem?: string | null
        enviado_em?: string | null
        assinado_em?: string | null
        created_at?: string
        updated_at?: string
      }
      Relationships: []
    }
      member_permission_overrides: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      modelos_pessoais_revisao_itens: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      modelos_pessoais_revisoes: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      modelos_pessoais_versoes: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      newsletter_envios: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      newsletter_envios_destinatarios: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      newsletter_eventos: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      newsletter_subscribers: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      notification_preferences: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      notifications: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      office_invites: {
      Row: {
        code: string
        office_id: string
        created_by: string | null
        expires_at: string | null
        used: boolean | null
        email: string | null
        role_id: string | null
        status: string | null
        invite_type: string | null
        revoked_at: string | null
        accepted_at: string | null
        accepted_by: string | null
        created_at: string | null
      }
      Insert: {
        code: string
        office_id: string
        created_by?: string | null
        expires_at?: string | null
        used?: boolean | null
        email?: string | null
        role_id?: string | null
        status?: string | null
        invite_type?: string | null
        revoked_at?: string | null
        accepted_at?: string | null
        accepted_by?: string | null
        created_at?: string | null
      }
      Update: {
        code?: string
        office_id?: string
        created_by?: string | null
        expires_at?: string | null
        used?: boolean | null
        email?: string | null
        role_id?: string | null
        status?: string | null
        invite_type?: string | null
        revoked_at?: string | null
        accepted_at?: string | null
        accepted_by?: string | null
        created_at?: string | null
      }
      Relationships: []
    }
      payments: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      peticao_ab_avaliacoes: {
      Row: {
        id: string
        user_id: string
        office_id: string | null
        agent_type: string
        client_id: string | null
        sessao_id: string | null
        caso_codigo: string | null
        caso_rotulo: string | null
        versao_a: string
        versao_b: string
        texto_a: string
        texto_b: string
        tokens_a: number | null
        tokens_b: number | null
        custo_a_brl: number | null
        custo_b_brl: number | null
        tempo_a_ms: number | null
        tempo_b_ms: number | null
        notas_a: Json | null
        notas_b: Json | null
        form_data: Json | null
        vencedor: string | null
        comentario: string | null
        created_at: string
        avaliado_em: string | null
      }
      Insert: {
        id?: string
        user_id: string
        office_id?: string | null
        agent_type?: string
        client_id?: string | null
        sessao_id?: string | null
        caso_codigo?: string | null
        caso_rotulo?: string | null
        versao_a: string
        versao_b: string
        texto_a: string
        texto_b: string
        tokens_a?: number | null
        tokens_b?: number | null
        custo_a_brl?: number | null
        custo_b_brl?: number | null
        tempo_a_ms?: number | null
        tempo_b_ms?: number | null
        notas_a?: Json | null
        notas_b?: Json | null
        form_data?: Json | null
        vencedor?: string | null
        comentario?: string | null
        created_at?: string
        avaliado_em?: string | null
      }
      Update: {
        id?: string
        user_id?: string
        office_id?: string | null
        agent_type?: string
        client_id?: string | null
        sessao_id?: string | null
        caso_codigo?: string | null
        caso_rotulo?: string | null
        versao_a?: string
        versao_b?: string
        texto_a?: string
        texto_b?: string
        tokens_a?: number | null
        tokens_b?: number | null
        custo_a_brl?: number | null
        custo_b_brl?: number | null
        tempo_a_ms?: number | null
        tempo_b_ms?: number | null
        notas_a?: Json | null
        notas_b?: Json | null
        form_data?: Json | null
        vencedor?: string | null
        comentario?: string | null
        created_at?: string
        avaliado_em?: string | null
      }
      Relationships: []
    }
      peticao_ab_sessoes: {
      Row: {
        id: string
        user_id: string
        office_id: string | null
        status: string
        agent_type: string
        casos_codigos: string[]
        media_sonnet: Json | null
        media_hibrido: Json | null
        custo_medio_sonnet: number | null
        custo_medio_hibrido: number | null
        tempo_medio_sonnet_ms: number | null
        tempo_medio_hibrido_ms: number | null
        criterio_aceite_ok: boolean | null
        mensagem_aceite: string | null
        created_at: string
        concluida_em: string | null
      }
      Insert: {
        id?: string
        user_id: string
        office_id?: string | null
        status?: string
        agent_type?: string
        casos_codigos?: string[]
        media_sonnet?: Json | null
        media_hibrido?: Json | null
        custo_medio_sonnet?: number | null
        custo_medio_hibrido?: number | null
        tempo_medio_sonnet_ms?: number | null
        tempo_medio_hibrido_ms?: number | null
        criterio_aceite_ok?: boolean | null
        mensagem_aceite?: string | null
        created_at?: string
        concluida_em?: string | null
      }
      Update: {
        id?: string
        user_id?: string
        office_id?: string | null
        status?: string
        agent_type?: string
        casos_codigos?: string[]
        media_sonnet?: Json | null
        media_hibrido?: Json | null
        custo_medio_sonnet?: number | null
        custo_medio_hibrido?: number | null
        tempo_medio_sonnet_ms?: number | null
        tempo_medio_hibrido_ms?: number | null
        criterio_aceite_ok?: boolean | null
        mensagem_aceite?: string | null
        created_at?: string
        concluida_em?: string | null
      }
      Relationships: []
    }
      peticao_regressao_casos: {
      Row: {
        id: string
        codigo: string
        titulo: string
        agent_type: string
        entrada: Json
        esperado: Json
        validado_por_fernando: boolean
        ativo: boolean
        ordem: number
        notas: string | null
        created_at: string
        updated_at: string
      }
      Insert: {
        id?: string
        codigo: string
        titulo: string
        agent_type?: string
        entrada?: Json
        esperado?: Json
        validado_por_fernando?: boolean
        ativo?: boolean
        ordem?: number
        notas?: string | null
        created_at?: string
        updated_at?: string
      }
      Update: {
        id?: string
        codigo?: string
        titulo?: string
        agent_type?: string
        entrada?: Json
        esperado?: Json
        validado_por_fernando?: boolean
        ativo?: boolean
        ordem?: number
        notas?: string | null
        created_at?: string
        updated_at?: string
      }
      Relationships: []
    }
      peticao_regressao_runs: {
      Row: {
        id: string
        user_id: string | null
        modo: string
        trigger_motivo: string
        total_casos: number
        casos_ok: number
        taxa_acerto: number
        taxa_minima: number
        passou: boolean
        detalhes: Json
        mensagem: string | null
        created_at: string
      }
      Insert: {
        id?: string
        user_id?: string | null
        modo: string
        trigger_motivo?: string
        total_casos?: number
        casos_ok?: number
        taxa_acerto?: number
        taxa_minima?: number
        passou?: boolean
        detalhes?: Json
        mensagem?: string | null
        created_at?: string
      }
      Update: {
        id?: string
        user_id?: string | null
        modo?: string
        trigger_motivo?: string
        total_casos?: number
        casos_ok?: number
        taxa_acerto?: number
        taxa_minima?: number
        passou?: boolean
        detalhes?: Json
        mensagem?: string | null
        created_at?: string
      }
      Relationships: []
    }
      peticao_qa_gate: {
      Row: {
        chave: string
        ab_aceite_ok: boolean
        ab_sessao_id: string | null
        regressao_ok: boolean
        regressao_run_id: string | null
        pode_ativar: boolean
        mensagem: string | null
        updated_at: string
        updated_by: string | null
      }
      Insert: {
        chave: string
        ab_aceite_ok?: boolean
        ab_sessao_id?: string | null
        regressao_ok?: boolean
        regressao_run_id?: string | null
        pode_ativar?: boolean
        mensagem?: string | null
        updated_at?: string
        updated_by?: string | null
      }
      Update: {
        chave?: string
        ab_aceite_ok?: boolean
        ab_sessao_id?: string | null
        regressao_ok?: boolean
        regressao_run_id?: string | null
        pode_ativar?: boolean
        mensagem?: string | null
        updated_at?: string
        updated_by?: string | null
      }
      Relationships: []
    }
      prazos: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      processos: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      processos_alertas_enviados: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      provas: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      stripe_events: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      support_chat_history: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      support_tickets: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      task_comments: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      task_events: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      trial_signup_ips: {
      Row: { [key: string]: any }
      Insert: { [key: string]: any }
      Update: { [key: string]: any }
      Relationships: []
    }
      /** FASE 4 / Prompt Q — modelos prontos + curso + visibilidade */
      conteudo_modelos_prontos: {
        Row: { [key: string]: unknown }
        Insert: { [key: string]: unknown }
        Update: { [key: string]: unknown }
        Relationships: []
      }
      conteudo_acessos: {
        Row: { [key: string]: unknown }
        Insert: { [key: string]: unknown }
        Update: { [key: string]: unknown }
        Relationships: []
      }
      conteudo_compras: {
        Row: { [key: string]: unknown }
        Insert: { [key: string]: unknown }
        Update: { [key: string]: unknown }
        Relationships: []
      }
      conteudo_curso_modulos: {
        Row: { [key: string]: unknown }
        Insert: { [key: string]: unknown }
        Update: { [key: string]: unknown }
        Relationships: []
      }
      conteudo_curso_aulas: {
        Row: { [key: string]: unknown }
        Insert: { [key: string]: unknown }
        Update: { [key: string]: unknown }
        Relationships: []
      }
      conteudo_curso_materiais: {
        Row: { [key: string]: unknown }
        Insert: { [key: string]: unknown }
        Update: { [key: string]: unknown }
        Relationships: []
      }
      conteudo_aula_progresso: {
        Row: { [key: string]: unknown }
        Insert: { [key: string]: unknown }
        Update: { [key: string]: unknown }
        Relationships: []
      }
      /** PROMPT Y — relatos de problema */
      feedback_problemas: {
        Row: {
          id: string
          lawyer_id: string
          office_id: string | null
          descricao: string
          pagina_atual: string | null
          navegador: string | null
          screenshot_data: string | null
          console_erros: Json
          meta: Json
          status: string
          admin_resposta: string | null
          resolvido_em: string | null
          resolvido_por: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          lawyer_id: string
          office_id?: string | null
          descricao: string
          pagina_atual?: string | null
          navegador?: string | null
          screenshot_data?: string | null
          console_erros?: Json
          meta?: Json
          status?: string
          admin_resposta?: string | null
          resolvido_em?: string | null
          resolvido_por?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          lawyer_id?: string
          office_id?: string | null
          descricao?: string
          pagina_atual?: string | null
          navegador?: string | null
          screenshot_data?: string | null
          console_erros?: Json
          meta?: Json
          status?: string
          admin_resposta?: string | null
          resolvido_em?: string | null
          resolvido_por?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      /** PROMPT Y — NPS 0–10 */
      feedback_nps: {
        Row: {
          id: string
          lawyer_id: string
          office_id: string | null
          nota: number
          comentario: string | null
          gatilho: string
          created_at: string
        }
        Insert: {
          id?: string
          lawyer_id: string
          office_id?: string | null
          nota: number
          comentario?: string | null
          gatilho?: string
          created_at?: string
        }
        Update: {
          id?: string
          lawyer_id?: string
          office_id?: string | null
          nota?: number
          comentario?: string | null
          gatilho?: string
          created_at?: string
        }
        Relationships: []
      }
      /** PROMPT Y — log de alertas de custo IA */
      ia_custo_alertas: {
        Row: {
          id: string
          tipo: string
          office_id: string | null
          lawyer_id: string | null
          referencia: string
          detalhe: Json
          created_at: string
        }
        Insert: {
          id?: string
          tipo: string
          office_id?: string | null
          lawyer_id?: string | null
          referencia: string
          detalhe?: Json
          created_at?: string
        }
        Update: {
          id?: string
          tipo?: string
          office_id?: string | null
          lawyer_id?: string | null
          referencia?: string
          detalhe?: Json
          created_at?: string
        }
        Relationships: []
      }
      /** Cron diário consolidado — auditoria de execuções (20270105_CRONS) */
      cron_execucoes: {
        Row: {
          id: string
          tarefa: string
          status: string
          inicio: string
          fim: string
          duracao_ms: number
          resultado: Json
          erro: string | null
          origem: string
          acionado_por: string | null
          created_at: string
        }
        Insert: {
          id?: string
          tarefa: string
          status: string
          inicio: string
          fim: string
          duracao_ms?: number
          resultado?: Json
          erro?: string | null
          origem?: string
          acionado_por?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          tarefa?: string
          status?: string
          inicio?: string
          fim?: string
          duracao_ms?: number
          resultado?: Json
          erro?: string | null
          origem?: string
          acionado_por?: string | null
          created_at?: string
        }
        Relationships: []
      }
      /** PROMPT Z4 — indicação */
      indicacoes: {
        Row: {
          id: string
          indicador_id: string
          indicado_id: string
          codigo: string
          status: string
          motivo_bloqueio: string | null
          ip_cadastro: string | null
          dispositivo_hash: string | null
          cartao_hash: string | null
          primeiro_pagamento_id: string | null
          primeiro_pagamento_em: string | null
          elegivel_em: string | null
          recompensa_tipo: string | null
          recompensa_valor: number | null
          recompensa_liberada_em: string | null
          metadata: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          indicador_id: string
          indicado_id: string
          codigo: string
          status?: string
          motivo_bloqueio?: string | null
          ip_cadastro?: string | null
          dispositivo_hash?: string | null
          cartao_hash?: string | null
          primeiro_pagamento_id?: string | null
          primeiro_pagamento_em?: string | null
          elegivel_em?: string | null
          recompensa_tipo?: string | null
          recompensa_valor?: number | null
          recompensa_liberada_em?: string | null
          metadata?: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          indicador_id?: string
          indicado_id?: string
          codigo?: string
          status?: string
          motivo_bloqueio?: string | null
          ip_cadastro?: string | null
          dispositivo_hash?: string | null
          cartao_hash?: string | null
          primeiro_pagamento_id?: string | null
          primeiro_pagamento_em?: string | null
          elegivel_em?: string | null
          recompensa_tipo?: string | null
          recompensa_valor?: number | null
          recompensa_liberada_em?: string | null
          metadata?: Json
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      /** PROMPT Z3 — WhatsApp Cloud API */
      whatsapp_consentimentos: {
        Row: {
          id: string
          client_id: string
          office_id: string | null
          telefone_e164: string
          status: string
          origem: string
          registrado_em: string
          ip: string | null
          user_agent: string | null
          meta: Json
          created_at: string
        }
        Insert: {
          id?: string
          client_id: string
          office_id?: string | null
          telefone_e164: string
          status: string
          origem?: string
          registrado_em?: string
          ip?: string | null
          user_agent?: string | null
          meta?: Json
          created_at?: string
        }
        Update: {
          id?: string
          client_id?: string
          office_id?: string | null
          telefone_e164?: string
          status?: string
          origem?: string
          registrado_em?: string
          ip?: string | null
          user_agent?: string | null
          meta?: Json
          created_at?: string
        }
        Relationships: []
      }
      whatsapp_conversas: {
        Row: {
          id: string
          office_id: string
          client_id: string | null
          telefone_e164: string
          meta_conversation_id: string | null
          categoria: string
          iniciada_em: string
          expira_em: string | null
          mes_ref: string
          custo_estimado_usd: number
          custo_estimado_brl: number
          billable: boolean
          meta: Json
          created_at: string
        }
        Insert: {
          id?: string
          office_id: string
          client_id?: string | null
          telefone_e164: string
          meta_conversation_id?: string | null
          categoria?: string
          iniciada_em?: string
          expira_em?: string | null
          mes_ref: string
          custo_estimado_usd?: number
          custo_estimado_brl?: number
          billable?: boolean
          meta?: Json
          created_at?: string
        }
        Update: {
          id?: string
          office_id?: string
          client_id?: string | null
          telefone_e164?: string
          meta_conversation_id?: string | null
          categoria?: string
          iniciada_em?: string
          expira_em?: string | null
          mes_ref?: string
          custo_estimado_usd?: number
          custo_estimado_brl?: number
          billable?: boolean
          meta?: Json
          created_at?: string
        }
        Relationships: []
      }
      whatsapp_mensagens: {
        Row: {
          id: string
          office_id: string
          client_id: string | null
          conversa_id: string | null
          wamid: string | null
          direcao: string
          template_nome: string | null
          corpo: string | null
          status: string
          status_em: string | null
          erro_codigo: string | null
          erro_mensagem: string | null
          telefone_e164: string | null
          meta: Json
          created_at: string
        }
        Insert: {
          id?: string
          office_id: string
          client_id?: string | null
          conversa_id?: string | null
          wamid?: string | null
          direcao: string
          template_nome?: string | null
          corpo?: string | null
          status?: string
          status_em?: string | null
          erro_codigo?: string | null
          erro_mensagem?: string | null
          telefone_e164?: string | null
          meta?: Json
          created_at?: string
        }
        Update: {
          id?: string
          office_id?: string
          client_id?: string | null
          conversa_id?: string | null
          wamid?: string | null
          direcao?: string
          template_nome?: string | null
          corpo?: string | null
          status?: string
          status_em?: string | null
          erro_codigo?: string | null
          erro_mensagem?: string | null
          telefone_e164?: string | null
          meta?: Json
          created_at?: string
        }
        Relationships: []
      }
      whatsapp_uso_mensal: {
        Row: {
          id: string
          office_id: string
          mes_ref: string
          conversas_count: number
          custo_estimado_brl: number
          aviso_80_enviado_em: string | null
          limite_atingido_em: string | null
          updated_at: string
        }
        Insert: {
          id?: string
          office_id: string
          mes_ref: string
          conversas_count?: number
          custo_estimado_brl?: number
          aviso_80_enviado_em?: string | null
          limite_atingido_em?: string | null
          updated_at?: string
        }
        Update: {
          id?: string
          office_id?: string
          mes_ref?: string
          conversas_count?: number
          custo_estimado_brl?: number
          aviso_80_enviado_em?: string | null
          limite_atingido_em?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      /** Tarefa B — Institucional */
      secoes_institucionais: {
        Row: {
          id: string
          office_id: string
          nome: string
          icone: string
          ordem: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          office_id: string
          nome: string
          icone?: string
          ordem?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          office_id?: string
          nome?: string
          icone?: string
          ordem?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      conteudo_institucional: {
        Row: {
          id: string
          tipo: string
          secao_id: string | null
          titulo: string
          corpo: string
          arquivo_path: string | null
          origem: string
          office_id: string | null
          owner_id: string | null
          visibilidade: string
          ativo: boolean
          ordem: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          tipo: string
          secao_id?: string | null
          titulo: string
          corpo?: string
          arquivo_path?: string | null
          origem: string
          office_id?: string | null
          owner_id?: string | null
          visibilidade?: string
          ativo?: boolean
          ordem?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          tipo?: string
          secao_id?: string | null
          titulo?: string
          corpo?: string
          arquivo_path?: string | null
          origem?: string
          office_id?: string | null
          owner_id?: string | null
          visibilidade?: string
          ativo?: boolean
          ordem?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      cartilha_links_publicos: {
        Row: {
          id: string
          token: string
          conteudo_id: string
          expira_em: string
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          token: string
          conteudo_id: string
          expira_em: string
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          token?: string
          conteudo_id?: string
          expira_em?: string
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      uso_eventos: {
        Row: {
          id: string
          office_id: string | null
          user_id: string | null
          recurso: string
          acao: string
          item_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          office_id?: string | null
          user_id?: string | null
          recurso: string
          acao: string
          item_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          office_id?: string | null
          user_id?: string | null
          recurso?: string
          acao?: string
          item_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      personalizacao: {
        Row: {
          id: string
          escopo: string
          office_id: string | null
          user_id: string | null
          chave: string
          ativo: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          escopo: string
          office_id?: string | null
          user_id?: string | null
          chave: string
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          escopo?: string
          office_id?: string | null
          user_id?: string | null
          chave?: string
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      conteudo_versoes: {
        Row: {
          id: string
          alvo_tipo: string
          alvo_id: string
          versao: number
          arquivo_path: string
          arquivo_nome: string | null
          arquivo_bytes: number | null
          mime: string | null
          status: string
          publicado_em: string | null
          publicado_por: string | null
          publicado_forcado: boolean
          criado_por: string | null
          created_at: string
          meta: Json
        }
        Insert: {
          id?: string
          alvo_tipo: string
          alvo_id: string
          versao?: number
          arquivo_path: string
          arquivo_nome?: string | null
          arquivo_bytes?: number | null
          mime?: string | null
          status?: string
          publicado_em?: string | null
          publicado_por?: string | null
          publicado_forcado?: boolean
          criado_por?: string | null
          created_at?: string
          meta?: Json
        }
        Update: {
          id?: string
          alvo_tipo?: string
          alvo_id?: string
          versao?: number
          arquivo_path?: string
          arquivo_nome?: string | null
          arquivo_bytes?: number | null
          mime?: string | null
          status?: string
          publicado_em?: string | null
          publicado_por?: string | null
          publicado_forcado?: boolean
          criado_por?: string | null
          created_at?: string
          meta?: Json
        }
        Relationships: []
      }
      revisao_conteudo: {
        Row: {
          id: string
          versao_id: string
          status: string
          hash_texto: string | null
          pontos: Json
          resumo: Json
          ia_cache: Json | null
          erros_abertos: number
          atencoes: number
          sugestoes: number
          bloqueio_lgpd: boolean
          criado_por: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          versao_id: string
          status?: string
          hash_texto?: string | null
          pontos?: Json
          resumo?: Json
          ia_cache?: Json | null
          erros_abertos?: number
          atencoes?: number
          sugestoes?: number
          bloqueio_lgpd?: boolean
          criado_por?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          versao_id?: string
          status?: string
          hash_texto?: string | null
          pontos?: Json
          resumo?: Json
          ia_cache?: Json | null
          erros_abertos?: number
          atencoes?: number
          sugestoes?: number
          bloqueio_lgpd?: boolean
          criado_por?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      revisao_conteudo_ignorados: {
        Row: {
          id: string
          revisao_id: string
          ponto_id: string
          justificativa: string
          ignorado_por: string | null
          created_at: string
        }
        Insert: {
          id?: string
          revisao_id: string
          ponto_id: string
          justificativa: string
          ignorado_por?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          revisao_id?: string
          ponto_id?: string
          justificativa?: string
          ignorado_por?: string | null
          created_at?: string
        }
        Relationships: []
      }
      /** SEC-2 — proteção */
      rate_limit_janelas: {
        Row: { chave: string; janela_inicio: string; contagem: number }
        Insert: { chave: string; janela_inicio: string; contagem?: number }
        Update: { chave?: string; janela_inicio?: string; contagem?: number }
        Relationships: []
      }
      webhook_eventos: {
        Row: {
          id: string
          origem: string
          evento_id: string
          processado_em: string
          payload_resumo: Json
        }
        Insert: {
          id?: string
          origem: string
          evento_id: string
          processado_em?: string
          payload_resumo?: Json
        }
        Update: {
          id?: string
          origem?: string
          evento_id?: string
          processado_em?: string
          payload_resumo?: Json
        }
        Relationships: []
      }
      seguranca_eventos: {
        Row: {
          id: string
          tipo: string
          severidade: string
          ip: string | null
          user_id: string | null
          office_id: string | null
          rota: string | null
          detalhe: Json
          created_at: string
        }
        Insert: {
          id?: string
          tipo: string
          severidade?: string
          ip?: string | null
          user_id?: string | null
          office_id?: string | null
          rota?: string | null
          detalhe?: Json
          created_at?: string
        }
        Update: {
          id?: string
          tipo?: string
          severidade?: string
          ip?: string | null
          user_id?: string | null
          office_id?: string | null
          rota?: string | null
          detalhe?: Json
          created_at?: string
        }
        Relationships: []
      }
      trial_identidades: {
        Row: {
          id: string
          tipo: string
          valor_hash: string
          user_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          tipo: string
          valor_hash: string
          user_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          tipo?: string
          valor_hash?: string
          user_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      ia_pausa: {
        Row: {
          id: string
          escopo: string
          office_id: string | null
          motivo: string
          ativo: boolean
          criado_por: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          escopo: string
          office_id?: string | null
          motivo: string
          ativo?: boolean
          criado_por?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          escopo?: string
          office_id?: string | null
          motivo?: string
          ativo?: boolean
          criado_por?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      login_falhas: {
        Row: {
          id: string
          email_norm: string
          ip: string
          tentativas: number
          ultima_em: string
        }
        Insert: {
          id?: string
          email_norm: string
          ip?: string
          tentativas?: number
          ultima_em?: string
        }
        Update: {
          id?: string
          email_norm?: string
          ip?: string
          tentativas?: number
          ultima_em?: string
        }
        Relationships: []
      }
      admin_totp: {
        Row: {
          user_id: string
          secret_encrypted: string
          habilitado: boolean
          backup_codes_hash: string[]
          verificado_em: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id: string
          secret_encrypted: string
          habilitado?: boolean
          backup_codes_hash?: string[]
          verificado_em?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          secret_encrypted?: string
          habilitado?: boolean
          backup_codes_hash?: string[]
          verificado_em?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    // RPCs abertas — Args obrigatório p/ satisfazer GenericSchema do supabase-js.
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

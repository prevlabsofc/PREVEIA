# Segurança Supabase — Security Advisor (SEC)

Documento da classificação das funções `SECURITY DEFINER` e das correções da migration `20261213_SEC_advisor`.

**Arquivo para colar no SQL Editor:** `_COPIAR_NO_SUPABASE_20261213_SEC_advisor.sql`  
**Não** rode `supabase db push` / `migration up` neste fluxo — aplique manualmente no Dashboard.

---

## 1) Policies corrigidas

| Objeto | Antes | Depois |
|--------|--------|--------|
| `office_invites` (`invites_update` / `office_invites_update`) | UPDATE permissivo (`true` ou amplo) | Só dono, quem tem `invite_members`, ou `is_super_admin()` |
| Aceite de convite | UPDATE direto pelo navegador | Somente RPC `accept_office_invite` (valida código, validade, usado/revogado, e-mail) |
| `support_tickets` (`tickets_update_admin`) | UPDATE amplo | `support_tickets_update_admin` (super admin) + `support_tickets_update_own` (autor, sem transferir `lawyer_id`) |

---

## 2) Classificação das funções SECURITY DEFINER

### (a) Triggers — sem `GRANT EXECUTE` a `authenticated` / `anon` / `PUBLIC`

Disparadas pelo Postgres; roles da API não precisam de EXECUTE.

- `chat_add_office_member_to_geral`, `chat_add_to_geral`, `chat_after_member_leave`
- `chat_messages_update_guard`, `chat_notify_members`, `chat_reads_mark_notifications`
- `chat_update_conversation_ts`, `notifications_sync_chat_read`
- `office_members_notify_role_change`, `offices_after_insert_chat`
- `trg_office_invites_apply_ttl`, `trg_office_roles_protect_system`, `trg_offices_seed_roles`
- `trg_modelos_pessoais_updated_at`, `trg_finance_lancamentos_updated_at`, `trg_modelos_pessoais_usos_count`
- `fn_updated_at`, `fn_increment_docs` (se existirem)
- Demais `trg_*` no schema `public`

### (b) Internas / cron / servidor — só `service_role`

| Função | Uso no app |
|--------|------------|
| `consumir_cota` | `lib/planos/cota.ts` via `tryCreateAdminClient()`; limite vem do plano no servidor |
| `consumir_rate_mensagens_hora` | `lib/planos/anti-abuso.ts` via admin |
| `criar_notificacao` | `lib/notifications.ts` prefere admin; triggers/DEFINER ainda chamam como owner |
| `chat_insert_system_message` | Só outras RPCs/triggers DEFINER |
| `armazenamento_somar_bytes` | `lib/armazenamento/uso.ts` (admin) |
| `armazenamento_lixeira_expirada` | `app/api/cron/armazenamento-lixeira` (admin) |

### (c) RPCs do app — `authenticated` (+ `service_role`)

Usam `auth.uid()` / helpers de permissão; não confiar em IDs do cliente sem checagem.

- Escritório: `salvar_escritorio`, `salvar_modulos_ativos`, `modulos_ativos_do_escritorio`, `ensure_office_default_roles` (agora exige membro/dono/super admin se houver JWT)
- Dashboard: `dashboard_resumo`, `dashboard_produtividade`
- Convite: `accept_office_invite`
- Chat: `abrir_conversa_pessoal`, `criar_grupo`, `chat_create_group`, `chat_add_group_members`, `chat_remove_group_member`, `chat_set_group_admin`, `chat_set_grupo_fechado`, `chat_update_group`, `chat_delete_group`, `chat_ensure_participante`, `chat_hide_conversation`, `chat_set_muted`, `chat_set_silenciada`, `chat_unread_*`
- Notificações (marca/limpa): `notifications_mark_*`, `notifications_clear_all`
- Financeiro: `finance_sync_honorarios_contrato`, `finance_notify_vencimentos`, `finance_sync_atrasados`, `finance_lancar_exito` (JWT exige `office_id` + acesso)
- Clientes/tarefas: `mesclar_clientes_duplicados`, `clientes_visiveis`, `cliente_visivel`, `atualizar_cliente_basico`, `tarefas_do_cliente`, `mover_cliente_escritorio`, `concluir_tarefas_por_peticao`
- Conteúdo/curso: `conteudo_*`, `ia_faq_registrar_uso`
- Chat multi-unidade: `ensure_chat_geral_unidade`, `ensure_chat_geral_todas_unidades`, `ensure_finance_default_categories`

### (d) Helpers de RLS — `authenticated` (+ `service_role`), preferência `STABLE`

Não vazam dados de outros escritórios: filtram por `auth.uid()` / membership.

- `is_office_member`, `is_office_dono`, `can`, `can_access_office`, `can_manage_task`, `can_see_task`
- `mesmo_escritorio`, `is_membro_conversa`, `sou_membro_conversa`, `sou_admin_conversa`
- `is_participante`, `is_admin_grupo`, `is_dono_grupo`, `is_gestor_unidade`, `is_matriz_dono`
- `is_super_admin`, `is_task_assignee`, `is_task_watcher`, `is_task_office_member`
- `current_office_id`, `user_has_office_permission`, `user_office_permissions`, `accessible_office_ids`
- `chat_office_*`, `chat_usuario_membro_office`, `chat_pref_esta_silenciada`, `chat_nome_membro`, `pode_criar_grupo`
- `notif_pref_enabled`, `meu_acesso_total`, `meu_cargo`, `meu_office_role`, `default_role_permissions`

---

## 3) `search_path`

Fixado em `public` (ou `public, pg_temp` nas DEFINER restantes) para:

- `default_role_permissions`, `fn_increment_docs`, `fn_updated_at`
- `modulos_ativos_do_escritorio`, `vos_do_escritorio`
- `trg_modelos_pessoais_updated_at`, `trg_finance_lancamentos_updated_at`
- `chat_pref_esta_silenciada`

Loop adicional: toda DEFINER em `public` sem `search_path` recebe `public, pg_temp`.

---

## 4) Storage

| Bucket | Mudança |
|--------|---------|
| `selfies` | Privado; SELECT só dono da pasta, colegas do mesmo escritório ou super admin; app usa `createSignedUrl` |
| `logos` | Continua público para `getPublicUrl`; removida policy de listagem ampla `logos_select`; INSERT/UPDATE/DELETE restritos ao dono |

`lawyers.selfie_url` passa a guardar path (`<uid>/selfie.jpg`); URLs públicas antigas são convertidas na migration.

---

## 5) Código do app alterado

- `app/(auth)/registro/page.tsx` — remove UPDATE em `office_invites`; usa `accept_office_invite`
- `lib/selfie/upload.ts` — signed URL; helpers de path/resolução
- `components/selfie/SelfieField.tsx` — preview assinado
- `lib/perfil/obterPerfilAdvogado.ts`, `lib/equipe.ts` — assinam selfie para UI
- `app/advogados/page.tsx`, `app/advogado/[slug]/page.tsx` — diretório público com URL assinada (admin)
- `lib/notifications.ts` — RPC `criar_notificacao` via service role

---

## 6) Pendências de teste manual

Após colar o SQL no Dashboard:

1. Aceitar convite (novo usuário em `/convite/[codigo]` e fluxo logado em `/api/convites/aceitar`)
2. Registro sem convite + `salvar_escritorio`
3. Chat: abrir DM, criar grupo, silenciar
4. Gerar petição (consumo de cota via admin)
5. Upload selfie (preview + avatar na sidebar) e logo do escritório
6. Painel financeiro (sync honorários / avisos de vencimento)
7. Ticket de suporte: autor edita o próprio; super admin edita qualquer

Confirmar no **Security Advisor** que avisos de policies sempre-verdadeiras, EXECUTE para `anon` e buckets públicos indevidos caíram.

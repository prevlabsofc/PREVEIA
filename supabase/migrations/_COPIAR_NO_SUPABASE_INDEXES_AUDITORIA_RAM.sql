-- =====================================================================
-- COPIAR E COLAR NO SUPABASE SQL EDITOR
-- Espelho de: 20270314_indexes_auditoria_ram.sql
-- NÃO rode via CLI neste fluxo — cole manualmente no Dashboard.
-- =====================================================================

-- Índices de auditoria (RAM / listagens frequentes).
-- Idempotente. NÃO aplicar via CLI neste fluxo — copiar no SQL Editor.
-- Colunas reais conforme docs/schema-producao.md + migrations anteriores.

-- lawyers
create index if not exists lawyers_office_id_idx
  on public.lawyers (office_id);

create index if not exists lawyers_email_idx
  on public.lawyers (email);

-- office_members (já cobertos em 20270312; IF NOT EXISTS é no-op se existirem)
create index if not exists office_members_office_idx
  on public.office_members (office_id);

create index if not exists office_members_lawyer_idx
  on public.office_members (lawyer_id);

-- tasks
create index if not exists tasks_office_created_idx
  on public.tasks (office_id, created_at desc);

-- task_assignees
create index if not exists task_assignees_lawyer_id_idx
  on public.task_assignees (lawyer_id);

create index if not exists task_assignees_task_id_idx
  on public.task_assignees (task_id);

-- notifications
create index if not exists notifications_lawyer_read_created_idx
  on public.notifications (lawyer_id, read, created_at desc);

create index if not exists notifications_user_created_desc_idx
  on public.notifications (user_id, created_at desc);

-- chat
create index if not exists chat_messages_conversation_created_desc_idx
  on public.chat_messages (conversation_id, created_at desc);

create index if not exists chat_conversation_members_user_id_idx
  on public.chat_conversation_members (user_id);

create index if not exists chat_conversation_members_conversation_id_idx
  on public.chat_conversation_members (conversation_id);

-- documents
create index if not exists documents_office_created_idx
  on public.documents (office_id, created_at desc);

create index if not exists documents_client_id_idx
  on public.documents (client_id);

-- clients
create index if not exists clients_office_id_idx
  on public.clients (office_id);

-- cota_uso
create index if not exists cota_uso_user_periodo_idx
  on public.cota_uso (user_id, periodo);

create index if not exists cota_uso_office_periodo_idx
  on public.cota_uso (office_id, periodo);

-- assinaturas
create index if not exists assinaturas_office_id_idx
  on public.assinaturas (office_id);

create index if not exists assinaturas_lawyer_id_idx
  on public.assinaturas (lawyer_id);

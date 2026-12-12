-- Índices para listagens filtradas (dashboard, clientes, docs, chat).
-- Colunas reais: office_id, lawyer_id, conversation_id, created_at.

create index if not exists documents_office_created_idx
  on public.documents (office_id, created_at desc);

create index if not exists documents_lawyer_created_idx
  on public.documents (lawyer_id, created_at desc);

create index if not exists clients_office_id_idx
  on public.clients (office_id);

create index if not exists clients_lawyer_id_idx
  on public.clients (lawyer_id);

create index if not exists office_members_lawyer_idx
  on public.office_members (lawyer_id);

create index if not exists office_members_office_idx
  on public.office_members (office_id);

create index if not exists chat_messages_conversation_created_idx
  on public.chat_messages (conversation_id, created_at desc);

create index if not exists cota_uso_office_periodo_idx
  on public.cota_uso (office_id, periodo);

create index if not exists cota_uso_user_periodo_idx
  on public.cota_uso (user_id, periodo);

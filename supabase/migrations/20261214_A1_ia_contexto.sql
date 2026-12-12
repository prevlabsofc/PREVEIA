-- ============================================================================
-- Marple — F1-01/F1-02: contexto IA (resumo de anexo + compactação de conversa)
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- 1) Estado de compactação na conversa da IA Geral
alter table public.ia_conversations
  add column if not exists contexto_resumo text;

alter table public.ia_conversations
  add column if not exists fatos_fixos jsonb not null default '{}'::jsonb;

alter table public.ia_conversations
  add column if not exists tokens_estimados int;

alter table public.ia_conversations
  add column if not exists compactado_em timestamptz;

comment on column public.ia_conversations.contexto_resumo is
  'Resumo compactado (~2–4k tokens) da conversa para envio à API; histórico completo permanece em messages.';

comment on column public.ia_conversations.fatos_fixos is
  'Fatos fixos (cliente, NB, decisões, datas) que nunca são resumidos — passam inteiros entre compactações.';

comment on column public.ia_conversations.tokens_estimados is
  'Última estimativa/contagem de tokens do contexto enviado à Anthropic.';

comment on column public.ia_conversations.compactado_em is
  'Quando a última compactação automática ocorreu.';

-- 2) Resumos estruturados de anexos (1× no upload/análise; chat/petição usam o resumo)
create table if not exists public.ia_anexos_resumo (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid references public.lawyers(id) on delete set null,
  office_id           uuid references public.offices(id) on delete set null,
  storage_path        text,
  nome_arquivo        text not null,
  mime                text,
  resumo_estruturado  jsonb not null default '{}'::jsonb,
  resumo_texto        text not null default '',
  conversation_id     uuid,
  client_id           uuid references public.clients(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists ia_anexos_resumo_path_idx
  on public.ia_anexos_resumo (storage_path)
  where storage_path is not null;

create index if not exists ia_anexos_resumo_user_created_idx
  on public.ia_anexos_resumo (user_id, created_at desc);

create index if not exists ia_anexos_resumo_office_created_idx
  on public.ia_anexos_resumo (office_id, created_at desc);

create index if not exists ia_anexos_resumo_client_idx
  on public.ia_anexos_resumo (client_id)
  where client_id is not null;

alter table public.ia_anexos_resumo enable row level security;

grant select on public.ia_anexos_resumo to authenticated;

drop policy if exists ia_anexos_resumo_select on public.ia_anexos_resumo;
create policy ia_anexos_resumo_select on public.ia_anexos_resumo
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (office_id is not null and public.is_office_member(office_id))
    or public.is_super_admin()
  );

-- Inserts tipicamente via service role (registrarIaUsage / resumo-anexo).
comment on table public.ia_anexos_resumo is
  'Resumo estruturado de anexos (CNIS, datas, laudos/CID, indeferimento, valores) gerado 1× pelo Haiku.';

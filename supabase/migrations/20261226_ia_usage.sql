-- Registro de uso de IA (tokens + custo R$) para painel Admin.
-- Inserts via service role; leitura pelo próprio usuário ou super admin.

create table if not exists public.ia_usage (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid references public.lawyers(id) on delete set null,
  office_id             uuid references public.offices(id) on delete set null,
  acao                  text not null,
  modelo                text not null,
  input_tokens          int not null default 0,
  output_tokens         int not null default 0,
  cache_creation_tokens int not null default 0,
  cache_read_tokens     int not null default 0,
  custo_brl             numeric(12, 4) not null default 0,
  document_id           uuid references public.documents(id) on delete set null,
  agent_type            text,
  meta                  jsonb not null default '{}'::jsonb,
  created_at            timestamptz not null default now()
);

create index if not exists ia_usage_created_at_idx
  on public.ia_usage (created_at desc);

create index if not exists ia_usage_user_id_idx
  on public.ia_usage (user_id, created_at desc);

create index if not exists ia_usage_office_id_idx
  on public.ia_usage (office_id, created_at desc);

create index if not exists ia_usage_acao_idx
  on public.ia_usage (acao, created_at desc);

alter table public.ia_usage enable row level security;

drop policy if exists ia_usage_select_own_or_admin on public.ia_usage;
create policy ia_usage_select_own_or_admin on public.ia_usage
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

-- Sem policy de INSERT para authenticated: gravação apenas via service role.

comment on table public.ia_usage is
  'Eventos de consumo de IA (Anthropic) com estimativa de custo em BRL.';
-- ============================================================================
-- Marple — T-03: custo real por função (USD + BRL) em ia_usage
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- Garante tabela base (caso ambiente ainda não tenha 20261226_ia_usage)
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
  document_id           uuid,
  agent_type            text,
  meta                  jsonb not null default '{}'::jsonb,
  created_at            timestamptz not null default now()
);

alter table public.ia_usage
  add column if not exists custo_usd numeric(14, 6) not null default 0;

comment on column public.ia_usage.custo_usd is
  'Custo estimado em US$ (preços em lib/ia/modelos.ts; câmbio separado em custo_brl).';

comment on column public.ia_usage.custo_brl is
  'Custo estimado em R$ (custo_usd × USD_PARA_BRL da constante do app).';

create index if not exists ia_usage_created_at_idx
  on public.ia_usage (created_at desc);

create index if not exists ia_usage_user_id_idx
  on public.ia_usage (user_id, created_at desc);

create index if not exists ia_usage_office_id_idx
  on public.ia_usage (office_id, created_at desc);

create index if not exists ia_usage_acao_idx
  on public.ia_usage (acao, created_at desc);

alter table public.ia_usage enable row level security;

grant select on public.ia_usage to authenticated;

drop policy if exists ia_usage_select_own_or_admin on public.ia_usage;
create policy ia_usage_select_own_or_admin on public.ia_usage
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

-- Sem policy de INSERT para authenticated: gravação preferencial via service role.

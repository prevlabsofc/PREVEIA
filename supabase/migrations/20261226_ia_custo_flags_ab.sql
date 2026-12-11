-- ============================================================================
-- Marple — Redução de custo IA: usage, feature flags, avaliações A/B, qualidade
-- Idempotente. RLS: próprio usuário lê o seu; super admin lê tudo.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) ia_usage — cada chamada à Anthropic
-- ---------------------------------------------------------------------------

create table if not exists public.ia_usage (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid references public.lawyers(id) on delete set null,
  office_id              uuid,
  acao                   text not null,
  modelo                 text not null,
  input_tokens           int not null default 0,
  output_tokens          int not null default 0,
  cache_creation_tokens  int not null default 0,
  cache_read_tokens      int not null default 0,
  custo_brl              numeric(12, 4) not null default 0,
  document_id            uuid,
  agent_type             text,
  meta                   jsonb not null default '{}'::jsonb,
  created_at             timestamptz not null default now()
);

create index if not exists ia_usage_created_idx
  on public.ia_usage (created_at desc);

create index if not exists ia_usage_user_created_idx
  on public.ia_usage (user_id, created_at desc);

create index if not exists ia_usage_office_created_idx
  on public.ia_usage (office_id, created_at desc);

create index if not exists ia_usage_acao_created_idx
  on public.ia_usage (acao, created_at desc);

alter table public.ia_usage enable row level security;

grant select on public.ia_usage to authenticated;
-- Inserts tipicamente via service role; allow authenticated insert own
grant insert on public.ia_usage to authenticated;

drop policy if exists ia_usage_select on public.ia_usage;
create policy ia_usage_select on public.ia_usage
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

drop policy if exists ia_usage_insert_own on public.ia_usage;
create policy ia_usage_insert_own on public.ia_usage
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

-- ---------------------------------------------------------------------------
-- 2) feature_flags — liga/desliga sem deploy
-- ---------------------------------------------------------------------------

create table if not exists public.feature_flags (
  chave        text primary key,
  enabled      boolean not null default false,
  descricao    text,
  meta         jsonb not null default '{}'::jsonb,
  updated_at   timestamptz not null default now(),
  updated_by   uuid references public.lawyers(id) on delete set null
);

alter table public.feature_flags enable row level security;

grant select on public.feature_flags to authenticated;
grant insert, update on public.feature_flags to authenticated;

drop policy if exists feature_flags_select on public.feature_flags;
create policy feature_flags_select on public.feature_flags
  for select to authenticated
  using (true);

drop policy if exists feature_flags_write_admin on public.feature_flags;
create policy feature_flags_write_admin on public.feature_flags
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

insert into public.feature_flags (chave, enabled, descricao)
values (
  'peticao_hibrida_salario_maternidade_rural',
  false,
  'Petição híbrida (blocos fixos + IA) para Salário-Maternidade Segurada Especial Rural. OFF até Fernando aprovar no modo comparação.'
)
on conflict (chave) do nothing;

-- ---------------------------------------------------------------------------
-- 3) peticao_ab_avaliacoes — comparação cega A/B (híbrida vs atual)
-- ---------------------------------------------------------------------------

create table if not exists public.peticao_ab_avaliacoes (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.lawyers(id) on delete cascade,
  office_id       uuid,
  agent_type      text not null default 'salario-maternidade-rural',
  client_id       uuid,
  versao_a        text not null, -- 'atual' | 'hibrida' (sorteado; não mostrado na UI)
  versao_b        text not null,
  texto_a         text not null,
  texto_b         text not null,
  tokens_a        int,
  tokens_b        int,
  custo_a_brl     numeric(12, 4),
  custo_b_brl     numeric(12, 4),
  vencedor        text check (vencedor in ('A', 'B', 'iguais', null)),
  comentario      text,
  created_at      timestamptz not null default now(),
  avaliado_em     timestamptz
);

create index if not exists peticao_ab_user_idx
  on public.peticao_ab_avaliacoes (user_id, created_at desc);

alter table public.peticao_ab_avaliacoes enable row level security;

grant select, insert, update on public.peticao_ab_avaliacoes to authenticated;

drop policy if exists peticao_ab_select on public.peticao_ab_avaliacoes;
create policy peticao_ab_select on public.peticao_ab_avaliacoes
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

drop policy if exists peticao_ab_insert on public.peticao_ab_avaliacoes;
create policy peticao_ab_insert on public.peticao_ab_avaliacoes
  for insert to authenticated
  with check (user_id = (select auth.uid()) or public.is_super_admin());

drop policy if exists peticao_ab_update on public.peticao_ab_avaliacoes;
create policy peticao_ab_update on public.peticao_ab_avaliacoes
  for update to authenticated
  using (user_id = (select auth.uid()) or public.is_super_admin())
  with check (user_id = (select auth.uid()) or public.is_super_admin());

-- ---------------------------------------------------------------------------
-- 4) documents — métricas de regeração / edição pós-geração
-- ---------------------------------------------------------------------------

alter table public.documents
  add column if not exists geracao_modo text;

alter table public.documents
  add column if not exists regeneracoes int not null default 0;

alter table public.documents
  add column if not exists edicoes_pos_geracao int not null default 0;

alter table public.documents
  add column if not exists primeira_geracao_em timestamptz;

comment on column public.documents.geracao_modo is
  'atual | hibrida | modelo | ia_personalizada';

comment on column public.documents.regeneracoes is
  'Quantas vezes a petição foi regenerada depois da primeira geração';

comment on column public.documents.edicoes_pos_geracao is
  'Contagem de edições/ajustes com IA após gerar';

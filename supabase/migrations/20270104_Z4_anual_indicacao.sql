-- ============================================================================
-- Marple — PROMPT Z4: Plano anual (ciclo já em assinaturas) + indicação
-- Código/link por advogado, antifraude, recompensa após 1º pagamento + 7 dias.
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Código de indicação no lawyer (+ quem o indicou)
-- ---------------------------------------------------------------------------

alter table public.lawyers
  add column if not exists codigo_indicacao text;

alter table public.lawyers
  add column if not exists indicado_por_id uuid references public.lawyers(id) on delete set null;

create unique index if not exists lawyers_codigo_indicacao_uidx
  on public.lawyers (codigo_indicacao)
  where codigo_indicacao is not null;

create index if not exists lawyers_indicado_por_id_idx
  on public.lawyers (indicado_por_id)
  where indicado_por_id is not null;

comment on column public.lawyers.codigo_indicacao is
  'Código curto do link marple.com.br/r/CODIGO (PROMPT Z4).';
comment on column public.lawyers.indicado_por_id is
  'Advogado que indicou este cadastro (denormalizado; fonte: indicacoes).';

-- ---------------------------------------------------------------------------
-- 2) Indicações (relação indicador → indicado)
-- ---------------------------------------------------------------------------

create table if not exists public.indicacoes (
  id                      uuid primary key default gen_random_uuid(),
  indicador_id            uuid not null references public.lawyers(id) on delete cascade,
  indicado_id             uuid not null references public.lawyers(id) on delete cascade,
  codigo                  text not null,
  status                  text not null default 'pendente'
                          check (status in (
                            'pendente',
                            'aguardando_arrependimento',
                            'liberada',
                            'bloqueada',
                            'cancelada'
                          )),
  motivo_bloqueio         text,
  ip_cadastro             text,
  dispositivo_hash        text,
  cartao_hash             text,
  primeiro_pagamento_id   text,
  primeiro_pagamento_em   timestamptz,
  elegivel_em             timestamptz,
  recompensa_tipo         text,
  recompensa_valor        numeric(12, 2),
  recompensa_liberada_em  timestamptz,
  metadata                jsonb not null default '{}'::jsonb,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique (indicado_id)
);

create index if not exists indicacoes_indicador_status_idx
  on public.indicacoes (indicador_id, status, created_at desc);

create index if not exists indicacoes_elegivel_idx
  on public.indicacoes (status, elegivel_em)
  where status = 'aguardando_arrependimento';

create unique index if not exists indicacoes_primeiro_pagamento_uidx
  on public.indicacoes (primeiro_pagamento_id)
  where primeiro_pagamento_id is not null;

comment on table public.indicacoes is
  'Indicações Z4: recompensa só após 1º pagamento confirmado + prazo de arrependimento.';

alter table public.indicacoes enable row level security;

grant select on public.indicacoes to authenticated;
grant select, insert, update, delete on public.indicacoes to service_role;

drop policy if exists indicacoes_select_own_or_admin on public.indicacoes;
create policy indicacoes_select_own_or_admin on public.indicacoes
  for select to authenticated
  using (
    indicador_id = (select auth.uid())
    or indicado_id = (select auth.uid())
    or public.is_super_admin()
  );

-- Escrita só via service_role (APIs / webhooks). Sem policy authenticated INSERT/UPDATE.

-- ---------------------------------------------------------------------------
-- 3) Lawyer pode ler o próprio codigo_indicacao (já coberto por RLS de lawyers)
-- ---------------------------------------------------------------------------

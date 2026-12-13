-- ============================================================================
-- Marple — CRONS consolidados (Hobby: 1 cron diário)
-- Tabela de auditoria das execuções. Idempotente.
-- NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

create table if not exists public.cron_execucoes (
  id uuid primary key default gen_random_uuid(),
  tarefa text not null,
  status text not null
    check (status in ('ok', 'erro', 'pulado')),
  inicio timestamptz not null,
  fim timestamptz not null,
  duracao_ms integer not null default 0,
  resultado jsonb not null default '{}'::jsonb,
  erro text,
  origem text not null default 'cron'
    check (origem in ('cron', 'admin', 'manual')),
  acionado_por uuid references public.lawyers(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists cron_execucoes_tarefa_inicio_idx
  on public.cron_execucoes (tarefa, inicio desc);

create index if not exists cron_execucoes_created_idx
  on public.cron_execucoes (created_at desc);

comment on table public.cron_execucoes is
  'Log de execuções do cron diário consolidado e disparos manuais/admin.';

alter table public.cron_execucoes enable row level security;

grant select on public.cron_execucoes to authenticated;
grant select, insert, update, delete on public.cron_execucoes to service_role;

drop policy if exists cron_execucoes_select_super on public.cron_execucoes;
create policy cron_execucoes_select_super on public.cron_execucoes
  for select to authenticated
  using (public.is_super_admin());

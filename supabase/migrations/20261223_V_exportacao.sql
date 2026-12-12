-- ============================================================================
-- Marple — TRANSVERSAL · PROMPT V: Exportação, backup e retenção pós-cancelamento (T-04)
-- Solicitações de "Exportar tudo", bucket de zips, flags de exclusão programada
-- após cancelamento / bloqueio por falta de pagamento.
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Flags de retenção pós-cancelamento no escritório
-- ---------------------------------------------------------------------------

alter table public.offices
  add column if not exists retencao_cancelamento_inicio timestamptz;

alter table public.offices
  add column if not exists exclusao_programada_em timestamptz;

alter table public.offices
  add column if not exists retencao_aviso_d7_em timestamptz;

alter table public.offices
  add column if not exists retencao_aviso_d1_em timestamptz;

comment on column public.offices.retencao_cancelamento_inicio is
  'Início da janela de retenção pós-cancelamento/bloqueio (Prompt V / T-04).';
comment on column public.offices.exclusao_programada_em is
  'Data prevista da exclusão definitiva dos dados do escritório (início + DIAS_RETENCAO_POS_CANCELAMENTO).';
comment on column public.offices.retencao_aviso_d7_em is
  'Quando o aviso D-7 (e-mail + app) de exclusão pós-cancelamento foi enviado.';
comment on column public.offices.retencao_aviso_d1_em is
  'Quando o aviso D-1 (e-mail + app) de exclusão pós-cancelamento foi enviado.';

create index if not exists offices_exclusao_programada_idx
  on public.offices (exclusao_programada_em)
  where exclusao_programada_em is not null;

-- ---------------------------------------------------------------------------
-- 2) Solicitações de exportação completa
-- ---------------------------------------------------------------------------

create table if not exists public.exportacao_solicitacoes (
  id                uuid primary key default gen_random_uuid(),
  office_id         uuid not null references public.offices(id) on delete cascade,
  lawyer_id         uuid not null references public.lawyers(id) on delete cascade,
  escopo            text not null default 'membro'
                    check (escopo in ('escritorio', 'membro')),
  status            text not null default 'pendente'
                    check (status in (
                      'pendente',
                      'processando',
                      'pronto',
                      'erro',
                      'expirado'
                    )),
  storage_bucket    text not null default 'exportacoes',
  storage_path      text,
  tamanho_bytes     bigint,
  itens_resumo      jsonb not null default '{}'::jsonb,
  erro_mensagem     text,
  link_expira_em    timestamptz,
  notificado_em     timestamptz,
  email_enviado_em  timestamptz,
  started_at        timestamptz,
  finished_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists exportacao_solicitacoes_office_idx
  on public.exportacao_solicitacoes (office_id, created_at desc);

create index if not exists exportacao_solicitacoes_lawyer_idx
  on public.exportacao_solicitacoes (lawyer_id, created_at desc);

create index if not exists exportacao_solicitacoes_status_idx
  on public.exportacao_solicitacoes (status, created_at desc);

comment on table public.exportacao_solicitacoes is
  'Pedidos de Exportar tudo (zip com petições, modelos, clientes, anexos). Link assinado expira em 7 dias.';

-- ---------------------------------------------------------------------------
-- 3) Auditoria de exclusão pós-cancelamento
-- ---------------------------------------------------------------------------

create table if not exists public.retencao_cancelamento_log (
  id              uuid primary key default gen_random_uuid(),
  office_id       uuid,
  office_nome     text,
  owner_id        uuid,
  origem          text not null default 'cron'
                  check (origem in ('cron', 'manual', 'reativacao')),
  acao            text not null
                  check (acao in (
                    'agendada',
                    'aviso_d7',
                    'aviso_d1',
                    'exclusao',
                    'cancelada_reativacao'
                  )),
  resumo          jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);

create index if not exists retencao_cancelamento_log_office_idx
  on public.retencao_cancelamento_log (office_id, created_at desc);

comment on table public.retencao_cancelamento_log is
  'Auditoria da retenção/exclusão pós-cancelamento (T-04).';

-- ---------------------------------------------------------------------------
-- 4) RLS
-- ---------------------------------------------------------------------------

alter table public.exportacao_solicitacoes enable row level security;
alter table public.retencao_cancelamento_log enable row level security;

grant select, insert, update on public.exportacao_solicitacoes to authenticated;
grant select, insert, update, delete on public.exportacao_solicitacoes to service_role;

grant select on public.retencao_cancelamento_log to authenticated;
grant select, insert, update, delete on public.retencao_cancelamento_log to service_role;

drop policy if exists exportacao_solicitacoes_select on public.exportacao_solicitacoes;
create policy exportacao_solicitacoes_select on public.exportacao_solicitacoes
  for select to authenticated
  using (
    lawyer_id = (select auth.uid())
    or exists (
      select 1 from public.offices o
       where o.id = exportacao_solicitacoes.office_id
         and o.owner_id = (select auth.uid())
    )
  );

drop policy if exists exportacao_solicitacoes_insert on public.exportacao_solicitacoes;
create policy exportacao_solicitacoes_insert on public.exportacao_solicitacoes
  for insert to authenticated
  with check (
    lawyer_id = (select auth.uid())
    and (
      exists (
        select 1 from public.offices o
         where o.id = office_id
           and o.owner_id = (select auth.uid())
      )
      or exists (
        select 1 from public.office_members m
         where m.office_id = exportacao_solicitacoes.office_id
           and m.lawyer_id = (select auth.uid())
      )
      or exists (
        select 1 from public.lawyers l
         where l.id = (select auth.uid())
           and l.office_id = exportacao_solicitacoes.office_id
      )
    )
  );

drop policy if exists exportacao_solicitacoes_update on public.exportacao_solicitacoes;
create policy exportacao_solicitacoes_update on public.exportacao_solicitacoes
  for update to authenticated
  using (lawyer_id = (select auth.uid()))
  with check (lawyer_id = (select auth.uid()));

drop policy if exists retencao_cancelamento_log_select on public.retencao_cancelamento_log;
create policy retencao_cancelamento_log_select on public.retencao_cancelamento_log
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    or exists (
      select 1 from public.offices o
       where o.id = retencao_cancelamento_log.office_id
         and o.owner_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- 5) Bucket privado para zips de exportação
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'exportacoes',
  'exportacoes',
  false,
  524288000, -- 500 MB
  array[
    'application/zip',
    'application/x-zip-compressed',
    'application/octet-stream'
  ]::text[]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Objetos só via service role / signed URL (sem policy authenticated de listagem ampla)
drop policy if exists exportacoes_storage_select on storage.objects;
drop policy if exists exportacoes_storage_insert on storage.objects;
drop policy if exists exportacoes_storage_update on storage.objects;
drop policy if exists exportacoes_storage_delete on storage.objects;

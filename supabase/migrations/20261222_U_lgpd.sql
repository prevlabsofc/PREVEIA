-- ============================================================================
-- Marple — TRANSVERSAL · PROMPT U: LGPD e OAB (T-01 / T-02)
-- Aceite de termos, retenção de anexos, exclusão de dados do cliente,
-- log de acesso a documentos sensíveis.
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Aceite de termos no cadastro (versão + data/hora + IP)
-- ---------------------------------------------------------------------------

alter table public.lawyers
  add column if not exists termos_versao text;

alter table public.lawyers
  add column if not exists termos_aceito_em timestamptz;

alter table public.lawyers
  add column if not exists termos_aceito_ip text;

comment on column public.lawyers.termos_versao is
  'Versão dos Termos/Privacidade aceita no cadastro (ex.: 2026-12-12).';
comment on column public.lawyers.termos_aceito_em is
  'Data/hora UTC do aceite dos Termos de Uso e Política de Privacidade.';
comment on column public.lawyers.termos_aceito_ip is
  'IP registrado no aceite (LGPD / auditoria).';

-- ---------------------------------------------------------------------------
-- 2) Retenção de anexos por escritório (caso ativo + X meses; padrão 12)
-- ---------------------------------------------------------------------------

alter table public.offices
  add column if not exists retencao_anexos_meses int not null default 12;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'offices_retencao_anexos_meses_check'
  ) then
    alter table public.offices
      add constraint offices_retencao_anexos_meses_check
      check (retencao_anexos_meses >= 1 and retencao_anexos_meses <= 120);
  end if;
end $$;

comment on column public.offices.retencao_anexos_meses is
  'Meses de retenção de anexos após encerramento do caso (padrão 12). Enquanto o caso estiver ativo, anexos permanecem.';

alter table public.clients
  add column if not exists caso_encerrado_em timestamptz;

comment on column public.clients.caso_encerrado_em is
  'Quando o caso deixou de estar ativo (status archived). Base para retenção de anexos.';

-- Marca encerramento ao arquivar; limpa ao reativar
create or replace function public.trg_clients_caso_encerrado()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if lower(coalesce(new.status, '')) = 'archived'
     and lower(coalesce(old.status, '')) is distinct from 'archived'
  then
    new.caso_encerrado_em := coalesce(new.caso_encerrado_em, now());
  elsif lower(coalesce(new.status, '')) = 'active'
        and lower(coalesce(old.status, '')) = 'archived'
  then
    new.caso_encerrado_em := null;
  end if;
  return new;
end;
$$;

drop trigger if exists clients_caso_encerrado on public.clients;
create trigger clients_caso_encerrado
  before update of status on public.clients
  for each row
  execute function public.trg_clients_caso_encerrado();

-- Backfill: arquivados sem data → created_at
-- (clients não tem updated_at em produção)
update public.clients
   set caso_encerrado_em = coalesce(created_at, now())
 where lower(coalesce(status, '')) = 'archived'
   and caso_encerrado_em is null;

-- ---------------------------------------------------------------------------
-- 3) Log de exclusões LGPD (retenção automática ou apagar dados do cliente)
-- ---------------------------------------------------------------------------

create table if not exists public.lgpd_exclusoes_log (
  id              uuid primary key default gen_random_uuid(),
  office_id       uuid references public.offices(id) on delete set null,
  client_id       uuid,
  client_nome     text,
  acionado_por    uuid references public.lawyers(id) on delete set null,
  origem          text not null default 'manual'
                  check (origem in ('manual', 'retencao_cron')),
  resumo          jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);

create index if not exists lgpd_exclusoes_log_office_idx
  on public.lgpd_exclusoes_log (office_id, created_at desc);

create index if not exists lgpd_exclusoes_log_client_idx
  on public.lgpd_exclusoes_log (client_id, created_at desc);

comment on table public.lgpd_exclusoes_log is
  'Auditoria de exclusões de dados de cliente (manual ou cron de retenção).';

alter table public.lgpd_exclusoes_log enable row level security;

grant select, insert on public.lgpd_exclusoes_log to authenticated;
grant select, insert, update, delete on public.lgpd_exclusoes_log to service_role;

drop policy if exists lgpd_exclusoes_log_select on public.lgpd_exclusoes_log;
create policy lgpd_exclusoes_log_select on public.lgpd_exclusoes_log
  for select to authenticated
  using (
    office_id is not null
    and exists (
      select 1 from public.offices o
       where o.id = lgpd_exclusoes_log.office_id
         and o.owner_id = (select auth.uid())
    )
    or acionado_por = (select auth.uid())
    or public.is_super_admin()
  );

drop policy if exists lgpd_exclusoes_log_insert on public.lgpd_exclusoes_log;
create policy lgpd_exclusoes_log_insert on public.lgpd_exclusoes_log
  for insert to authenticated
  with check (
    acionado_por = (select auth.uid())
    or public.is_super_admin()
  );

-- ---------------------------------------------------------------------------
-- 4) Log de acesso a documentos sensíveis (laudos, perícias, CNIS)
-- ---------------------------------------------------------------------------

create table if not exists public.lgpd_acesso_documentos_log (
  id              uuid primary key default gen_random_uuid(),
  office_id       uuid references public.offices(id) on delete set null,
  lawyer_id       uuid not null references public.lawyers(id) on delete cascade,
  client_id       uuid references public.clients(id) on delete set null,
  document_id     uuid,
  storage_path    text,
  titulo          text,
  categoria       text not null default 'sensivel'
                  check (categoria in ('laudo', 'pericia', 'cnis', 'sensivel', 'outro')),
  created_at      timestamptz not null default now()
);

create index if not exists lgpd_acesso_documentos_office_idx
  on public.lgpd_acesso_documentos_log (office_id, created_at desc);

create index if not exists lgpd_acesso_documentos_lawyer_idx
  on public.lgpd_acesso_documentos_log (lawyer_id, created_at desc);

comment on table public.lgpd_acesso_documentos_log is
  'Quem abriu documentos sensíveis (laudos, perícias, CNIS) e quando.';

alter table public.lgpd_acesso_documentos_log enable row level security;

grant select, insert on public.lgpd_acesso_documentos_log to authenticated;
grant select, insert, update, delete on public.lgpd_acesso_documentos_log to service_role;

drop policy if exists lgpd_acesso_documentos_select on public.lgpd_acesso_documentos_log;
create policy lgpd_acesso_documentos_select on public.lgpd_acesso_documentos_log
  for select to authenticated
  using (
    lawyer_id = (select auth.uid())
    or (
      office_id is not null
      and exists (
        select 1 from public.offices o
         where o.id = lgpd_acesso_documentos_log.office_id
           and o.owner_id = (select auth.uid())
      )
    )
    or public.is_super_admin()
  );

drop policy if exists lgpd_acesso_documentos_insert on public.lgpd_acesso_documentos_log;
create policy lgpd_acesso_documentos_insert on public.lgpd_acesso_documentos_log
  for insert to authenticated
  with check (
    lawyer_id = (select auth.uid())
  );

-- ---------------------------------------------------------------------------
-- 5) Controle de avisos de retenção (evita spam 7 dias antes)
-- ---------------------------------------------------------------------------

create table if not exists public.lgpd_retencao_avisos (
  id              uuid primary key default gen_random_uuid(),
  client_id       uuid not null references public.clients(id) on delete cascade,
  office_id       uuid references public.offices(id) on delete set null,
  avisado_em      timestamptz not null default now(),
  exclusao_prevista_em timestamptz not null,
  unique (client_id)
);

comment on table public.lgpd_retencao_avisos is
  'Um aviso por cliente, 7 dias antes da exclusão por retenção.';

alter table public.lgpd_retencao_avisos enable row level security;

grant select, insert, update, delete on public.lgpd_retencao_avisos to service_role;
grant select on public.lgpd_retencao_avisos to authenticated;

drop policy if exists lgpd_retencao_avisos_select on public.lgpd_retencao_avisos;
create policy lgpd_retencao_avisos_select on public.lgpd_retencao_avisos
  for select to authenticated
  using (
    office_id is not null
    and exists (
      select 1 from public.offices o
       where o.id = lgpd_retencao_avisos.office_id
         and o.owner_id = (select auth.uid())
    )
    or public.is_super_admin()
  );

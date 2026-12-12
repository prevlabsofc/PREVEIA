-- =====================================================================
-- COPIAR E COLAR NO SUPABASE SQL EDITOR
-- Espelho de: 20261215_D_cota_eventos.sql
-- NÃO rode via CLI neste fluxo — cole manualmente no Dashboard.
-- =====================================================================

-- ============================================================================
-- Marple — Histórico de consumo (F1-05 / F1-06) — PROMPT D
-- Amplia cota_eventos com origem/referência; libera tipo armazenamento em cota_pacotes.
-- Idempotente.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) cota_eventos — origem (app/chat) + referência (documento/conversa)
-- ---------------------------------------------------------------------------

create table if not exists public.cota_eventos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references public.lawyers(id) on delete set null,
  office_id  uuid references public.offices(id) on delete set null,
  tipo       text not null,
  quantidade int not null default 1,
  periodo    text not null,
  meta       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.cota_eventos
  add column if not exists origem text;

alter table public.cota_eventos
  add column if not exists referencia text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'cota_eventos_origem_check'
       and conrelid = 'public.cota_eventos'::regclass
  ) then
    alter table public.cota_eventos
      add constraint cota_eventos_origem_check
      check (origem is null or origem in ('app', 'chat'));
  end if;
end $$;

comment on column public.cota_eventos.origem is
  'Onde o consumo ocorreu: app (UI) ou chat (IA Geral / conversa).';

comment on column public.cota_eventos.referencia is
  'UUID do documento, conversa ou outro recurso relacionado (texto livre).';

create index if not exists cota_eventos_user_created_idx
  on public.cota_eventos (user_id, created_at desc);

create index if not exists cota_eventos_office_created_idx
  on public.cota_eventos (office_id, created_at desc);

create index if not exists cota_eventos_periodo_idx
  on public.cota_eventos (periodo, created_at desc);

alter table public.cota_eventos enable row level security;

drop policy if exists cota_eventos_select_own_or_admin on public.cota_eventos;
create policy cota_eventos_select_own_or_admin on public.cota_eventos
  for select to authenticated
  using (
    public.is_super_admin()
    or user_id = (select auth.uid())
    or (
      office_id is not null
      and public.can_access_office(office_id)
    )
  );

grant select on public.cota_eventos to authenticated;

comment on table public.cota_eventos is
  'Eventos de consumo de cota (auditoria / Meu plano). Escrita via service role.';

-- ---------------------------------------------------------------------------
-- 2) cota_pacotes — aceitar tipo armazenamento (+10 GB)
-- ---------------------------------------------------------------------------

do $$
declare
  conname text;
begin
  select c.conname into conname
    from pg_constraint c
   where c.conrelid = 'public.cota_pacotes'::regclass
     and c.contype = 'c'
     and pg_get_constraintdef(c.oid) ilike '%peticao%mensagem%';
  if conname is not null then
    execute format('alter table public.cota_pacotes drop constraint %I', conname);
  end if;
exception when undefined_table then
  null;
end $$;

do $$
begin
  if exists (
    select 1 from information_schema.tables
     where table_schema = 'public' and table_name = 'cota_pacotes'
  ) and not exists (
    select 1 from pg_constraint
     where conname = 'cota_pacotes_tipo_check'
       and conrelid = 'public.cota_pacotes'::regclass
  ) then
    alter table public.cota_pacotes
      add constraint cota_pacotes_tipo_check
      check (tipo in (
        'peticao', 'mensagem', 'anexo', 'contrato_ia', 'armazenamento'
      ));
  end if;
end $$;

comment on table public.cota_pacotes is
  'Pacotes avulsos: petições/mensagens (mês) e armazenamento (+GB, mensal).';

-- Marple — Tarefas: categoria (administrativo/judicial), benefício e modelos de checklist do escritório.
-- Idempotente.

-- ---------------------------------------------------------------------------
-- 1) Colunas em tasks
-- ---------------------------------------------------------------------------
alter table public.tasks
  add column if not exists categoria text;

alter table public.tasks
  add column if not exists beneficio text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'tasks_categoria_check'
       and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint tasks_categoria_check
      check (categoria is null or categoria in ('administrativo', 'judicial'));
  end if;
end $$;

create index if not exists tasks_categoria_idx
  on public.tasks (office_id, categoria)
  where categoria is not null;

create index if not exists tasks_beneficio_idx
  on public.tasks (office_id, beneficio)
  where beneficio is not null;

-- ---------------------------------------------------------------------------
-- 2) Modelos de checklist por escritório (categoria × benefício)
-- ---------------------------------------------------------------------------
create table if not exists public.office_checklist_templates (
  id uuid primary key default gen_random_uuid(),
  office_id uuid not null references public.offices(id) on delete cascade,
  categoria text not null,
  beneficio text not null,
  itens jsonb not null default '[]'::jsonb,
  created_by uuid references public.lawyers(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint office_checklist_templates_categoria_check
    check (categoria in ('administrativo', 'judicial')),
  constraint office_checklist_templates_beneficio_not_blank
    check (length(trim(beneficio)) > 0),
  constraint office_checklist_templates_unique
    unique (office_id, categoria, beneficio)
);

create index if not exists office_checklist_templates_office_idx
  on public.office_checklist_templates (office_id, categoria, beneficio);

alter table public.office_checklist_templates enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'public'
       and tablename = 'office_checklist_templates'
       and policyname = 'office_checklist_templates_select'
  ) then
    create policy office_checklist_templates_select
      on public.office_checklist_templates
      for select
      using (public.is_office_member(office_id));
  end if;

  if not exists (
    select 1 from pg_policies
     where schemaname = 'public'
       and tablename = 'office_checklist_templates'
       and policyname = 'office_checklist_templates_write'
  ) then
    create policy office_checklist_templates_write
      on public.office_checklist_templates
      for all
      using (
        public.is_office_member(office_id)
        and public.user_has_office_permission('create_assign_tasks', office_id)
      )
      with check (
        public.is_office_member(office_id)
        and public.user_has_office_permission('create_assign_tasks', office_id)
      );
  end if;
end $$;

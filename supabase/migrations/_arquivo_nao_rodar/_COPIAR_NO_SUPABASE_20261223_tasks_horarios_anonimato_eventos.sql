-- Marple — Tarefas: horários de andamento, anonimato, visibilidade, eventos e comentários.
-- Idempotente. Depende de 20261213_tasks.sql e 20261217_tasks_tipo_assignees_watchers.sql.

-- ---------------------------------------------------------------------------
-- 1) Colunas em tasks
-- ---------------------------------------------------------------------------
alter table public.tasks
  add column if not exists iniciada_em timestamptz;

alter table public.tasks
  add column if not exists ocultar_criador boolean not null default false;

alter table public.tasks
  add column if not exists visibilidade text;

update public.tasks
   set visibilidade = 'equipe'
 where visibilidade is null;

alter table public.tasks
  alter column visibilidade set default 'equipe';

alter table public.tasks
  alter column visibilidade set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'tasks_visibilidade_check'
       and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint tasks_visibilidade_check
      check (visibilidade in ('equipe', 'responsavel'));
  end if;
end $$;

create index if not exists tasks_iniciada_em_idx
  on public.tasks (office_id, responsavel_id, iniciada_em)
  where iniciada_em is not null;

create index if not exists tasks_visibilidade_idx
  on public.tasks (office_id, visibilidade)
  where office_id is not null;

-- ---------------------------------------------------------------------------
-- 2) Histórico de atividades
-- ---------------------------------------------------------------------------
create table if not exists public.task_events (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  actor_id uuid references public.lawyers(id) on delete set null,
  tipo text not null,
  mensagem text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint task_events_tipo_not_blank check (length(trim(tipo)) > 0)
);

create index if not exists task_events_task_idx
  on public.task_events (task_id, created_at desc);

create index if not exists task_events_actor_idx
  on public.task_events (actor_id, created_at desc)
  where actor_id is not null;

-- ---------------------------------------------------------------------------
-- 3) Comentários com @menções
-- ---------------------------------------------------------------------------
create table if not exists public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  autor_id uuid not null references public.lawyers(id) on delete cascade,
  corpo text not null,
  mentions uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint task_comments_corpo_not_blank check (length(trim(corpo)) > 0)
);

create index if not exists task_comments_task_idx
  on public.task_comments (task_id, created_at asc);

-- ---------------------------------------------------------------------------
-- 4) can_see_task: respeita visibilidade privada
-- ---------------------------------------------------------------------------
create or replace function public.can_see_task(p_task_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.tasks t
     where t.id = p_task_id
       and (
         (
           t.office_id is null
           and (
             t.criado_por = (select auth.uid())
             or t.responsavel_id = (select auth.uid())
             or public.is_task_assignee(t.id)
             or public.is_task_watcher(t.id)
           )
         )
         or (
           t.office_id is not null
           and public.is_office_member(t.office_id)
           and (
             t.criado_por = (select auth.uid())
             or t.responsavel_id = (select auth.uid())
             or public.is_task_assignee(t.id)
             or public.is_task_watcher(t.id)
             or (
               coalesce(t.visibilidade, 'equipe') = 'equipe'
               and public.user_has_office_permission('view_all_tasks', t.office_id)
             )
           )
         )
       )
  );
$$;

revoke all on function public.can_see_task(uuid) from public, anon;
grant execute on function public.can_see_task(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) RLS tasks (visibilidade privada)
-- ---------------------------------------------------------------------------
drop policy if exists tasks_select on public.tasks;
create policy tasks_select on public.tasks
  for select to authenticated
  using (
    (
      office_id is null
      and (
        criado_por = (select auth.uid())
        or responsavel_id = (select auth.uid())
        or public.is_task_assignee(id)
        or public.is_task_watcher(id)
      )
    )
    or (
      office_id is not null
      and public.is_office_member(office_id)
      and (
        responsavel_id = (select auth.uid())
        or criado_por = (select auth.uid())
        or public.is_task_assignee(id)
        or public.is_task_watcher(id)
        or (
          coalesce(visibilidade, 'equipe') = 'equipe'
          and public.user_has_office_permission('view_all_tasks', office_id)
        )
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 6) RLS task_events
-- ---------------------------------------------------------------------------
alter table public.task_events enable row level security;

drop policy if exists task_events_select on public.task_events;
create policy task_events_select on public.task_events
  for select to authenticated
  using (public.can_see_task(task_id));

drop policy if exists task_events_insert on public.task_events;
create policy task_events_insert on public.task_events
  for insert to authenticated
  with check (
    public.can_see_task(task_id)
    and (actor_id is null or actor_id = (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- 7) RLS task_comments
-- ---------------------------------------------------------------------------
alter table public.task_comments enable row level security;

drop policy if exists task_comments_select on public.task_comments;
create policy task_comments_select on public.task_comments
  for select to authenticated
  using (public.can_see_task(task_id));

drop policy if exists task_comments_insert on public.task_comments;
create policy task_comments_insert on public.task_comments
  for insert to authenticated
  with check (
    autor_id = (select auth.uid())
    and public.can_see_task(task_id)
  );

drop policy if exists task_comments_delete on public.task_comments;
create policy task_comments_delete on public.task_comments
  for delete to authenticated
  using (
    autor_id = (select auth.uid())
    or exists (
      select 1 from public.tasks t
       where t.id = task_id
         and t.office_id is not null
         and public.user_has_office_permission('create_assign_tasks', t.office_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 8) Grants Data API
-- ---------------------------------------------------------------------------
grant select, insert on public.task_events to authenticated;
grant select, insert, delete on public.task_comments to authenticated;

-- Marple — Tarefas genéricas: tipo, responsáveis múltiplos, observadores,
-- tarefas pessoais (office_id nulo). Idempotente.
-- Depende de 20261213_tasks.sql e user_has_office_permission.

-- ---------------------------------------------------------------------------
-- 1) Coluna tipo_tarefa + office_id opcional
-- ---------------------------------------------------------------------------
alter table public.tasks
  add column if not exists tipo_tarefa text;

update public.tasks
   set tipo_tarefa = 'peticao'
 where tipo_tarefa is null
   and tipo_peticao is not null
   and length(trim(tipo_peticao)) > 0;

update public.tasks
   set tipo_tarefa = 'outro'
 where tipo_tarefa is null;

alter table public.tasks
  alter column tipo_tarefa set default 'outro';

alter table public.tasks
  alter column tipo_tarefa set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'tasks_tipo_tarefa_check'
       and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint tasks_tipo_tarefa_check
      check (tipo_tarefa in (
        'peticao',
        'ligar_contatar',
        'reuniao_atendimento',
        'protocolo',
        'prazo_processual',
        'juntar_documentos',
        'pericia_audiencia',
        'administrativo',
        'outro'
      ));
  end if;
end $$;

-- Permite tarefas pessoais (sem escritório)
alter table public.tasks
  alter column office_id drop not null;

create index if not exists tasks_tipo_tarefa_idx
  on public.tasks (office_id, tipo_tarefa)
  where office_id is not null;

create index if not exists tasks_pessoais_criador_idx
  on public.tasks (criado_por, status)
  where office_id is null;

-- ---------------------------------------------------------------------------
-- 2) Responsáveis múltiplos
-- ---------------------------------------------------------------------------
create table if not exists public.task_assignees (
  task_id uuid not null references public.tasks(id) on delete cascade,
  lawyer_id uuid not null references public.lawyers(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (task_id, lawyer_id)
);

create index if not exists task_assignees_lawyer_idx
  on public.task_assignees (lawyer_id, task_id);

-- Backfill a partir de responsavel_id
insert into public.task_assignees (task_id, lawyer_id)
select t.id, t.responsavel_id
  from public.tasks t
 where t.responsavel_id is not null
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 3) Observadores (acompanhar)
-- ---------------------------------------------------------------------------
create table if not exists public.task_watchers (
  task_id uuid not null references public.tasks(id) on delete cascade,
  lawyer_id uuid not null references public.lawyers(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (task_id, lawyer_id)
);

create index if not exists task_watchers_lawyer_idx
  on public.task_watchers (lawyer_id, task_id);

-- ---------------------------------------------------------------------------
-- 4) Helpers (security invoker via SQL; checagens usam auth.uid())
-- ---------------------------------------------------------------------------
create or replace function public.is_task_assignee(p_task_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.task_assignees a
     where a.task_id = p_task_id
       and a.lawyer_id = (select auth.uid())
  )
  or exists (
    select 1 from public.tasks t
     where t.id = p_task_id
       and t.responsavel_id = (select auth.uid())
  );
$$;

create or replace function public.is_task_watcher(p_task_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.task_watchers w
     where w.task_id = p_task_id
       and w.lawyer_id = (select auth.uid())
  );
$$;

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
             or public.user_has_office_permission('view_all_tasks', t.office_id)
           )
         )
       )
  );
$$;

revoke all on function public.is_task_assignee(uuid) from public, anon;
revoke all on function public.is_task_watcher(uuid) from public, anon;
revoke all on function public.can_see_task(uuid) from public, anon;
grant execute on function public.is_task_assignee(uuid) to authenticated;
grant execute on function public.is_task_watcher(uuid) to authenticated;
grant execute on function public.can_see_task(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) RLS tasks (atualizado)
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
        or public.user_has_office_permission('view_all_tasks', office_id)
      )
    )
  );

drop policy if exists tasks_insert on public.tasks;
create policy tasks_insert on public.tasks
  for insert to authenticated
  with check (
    criado_por = (select auth.uid())
    and (
      (
        office_id is null
        and responsavel_id = (select auth.uid())
      )
      or (
        office_id is not null
        and public.is_office_member(office_id)
        and (
          responsavel_id = (select auth.uid())
          or public.user_has_office_permission('create_assign_tasks', office_id)
        )
      )
    )
  );

drop policy if exists tasks_update on public.tasks;
create policy tasks_update on public.tasks
  for update to authenticated
  using (
    (
      office_id is null
      and (
        criado_por = (select auth.uid())
        or responsavel_id = (select auth.uid())
        or public.is_task_assignee(id)
      )
    )
    or (
      office_id is not null
      and public.is_office_member(office_id)
      and (
        responsavel_id = (select auth.uid())
        or criado_por = (select auth.uid())
        or public.is_task_assignee(id)
        or public.user_has_office_permission('create_assign_tasks', office_id)
      )
    )
  )
  with check (
    (
      office_id is null
      and (
        criado_por = (select auth.uid())
        or responsavel_id = (select auth.uid())
      )
    )
    or (
      office_id is not null
      and public.is_office_member(office_id)
      and (
        public.user_has_office_permission('create_assign_tasks', office_id)
        or responsavel_id = (select auth.uid())
        or public.is_task_assignee(id)
      )
    )
  );

drop policy if exists tasks_delete on public.tasks;
create policy tasks_delete on public.tasks
  for delete to authenticated
  using (
    (
      office_id is null
      and criado_por = (select auth.uid())
    )
    or (
      office_id is not null
      and public.is_office_member(office_id)
      and (
        criado_por = (select auth.uid())
        or public.user_has_office_permission('create_assign_tasks', office_id)
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 6) RLS assignees / watchers
-- ---------------------------------------------------------------------------
alter table public.task_assignees enable row level security;
alter table public.task_watchers enable row level security;

drop policy if exists task_assignees_select on public.task_assignees;
create policy task_assignees_select on public.task_assignees
  for select to authenticated
  using (public.can_see_task(task_id));

drop policy if exists task_assignees_insert on public.task_assignees;
create policy task_assignees_insert on public.task_assignees
  for insert to authenticated
  with check (
    exists (
      select 1 from public.tasks t
       where t.id = task_id
         and t.criado_por = (select auth.uid())
    )
    or exists (
      select 1 from public.tasks t
       where t.id = task_id
         and t.office_id is not null
         and public.user_has_office_permission('create_assign_tasks', t.office_id)
    )
  );

drop policy if exists task_assignees_delete on public.task_assignees;
create policy task_assignees_delete on public.task_assignees
  for delete to authenticated
  using (
    exists (
      select 1 from public.tasks t
       where t.id = task_id
         and t.criado_por = (select auth.uid())
    )
    or exists (
      select 1 from public.tasks t
       where t.id = task_id
         and t.office_id is not null
         and public.user_has_office_permission('create_assign_tasks', t.office_id)
    )
  );

drop policy if exists task_watchers_select on public.task_watchers;
create policy task_watchers_select on public.task_watchers
  for select to authenticated
  using (public.can_see_task(task_id));

drop policy if exists task_watchers_insert on public.task_watchers;
create policy task_watchers_insert on public.task_watchers
  for insert to authenticated
  with check (
    exists (
      select 1 from public.tasks t
       where t.id = task_id
         and t.criado_por = (select auth.uid())
    )
    or exists (
      select 1 from public.tasks t
       where t.id = task_id
         and t.office_id is not null
         and public.user_has_office_permission('create_assign_tasks', t.office_id)
    )
  );

drop policy if exists task_watchers_delete on public.task_watchers;
create policy task_watchers_delete on public.task_watchers
  for delete to authenticated
  using (
    exists (
      select 1 from public.tasks t
       where t.id = task_id
         and t.criado_por = (select auth.uid())
    )
    or exists (
      select 1 from public.tasks t
       where t.id = task_id
         and t.office_id is not null
         and public.user_has_office_permission('create_assign_tasks', t.office_id)
    )
  );

grant select, insert, delete on public.task_assignees to authenticated;
grant select, insert, delete on public.task_watchers to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Auto-conclusão só para tipo peticao (+ assignees)
-- ---------------------------------------------------------------------------
create or replace function public.concluir_tarefas_por_peticao(
  p_office_id uuid,
  p_lawyer_id uuid,
  p_cliente_id uuid,
  p_tipo_peticao text,
  p_document_id uuid
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer := 0;
  r record;
  v_checklist jsonb;
  v_item jsonb;
  v_novo jsonb;
  v_i integer;
  v_texto text;
begin
  if p_office_id is null or p_lawyer_id is null or p_cliente_id is null
     or p_tipo_peticao is null or length(trim(p_tipo_peticao)) = 0 then
    return 0;
  end if;

  for r in
    select distinct t.id, t.checklist
      from public.tasks t
      left join public.task_assignees a on a.task_id = t.id
     where t.office_id = p_office_id
       and t.cliente_id = p_cliente_id
       and t.tipo_peticao = p_tipo_peticao
       and t.status <> 'concluida'
       and coalesce(t.tipo_tarefa, 'peticao') = 'peticao'
       and (
         t.responsavel_id = p_lawyer_id
         or a.lawyer_id = p_lawyer_id
       )
  loop
    v_checklist := coalesce(r.checklist, '[]'::jsonb);
    if jsonb_typeof(v_checklist) <> 'array' then
      v_checklist := '[]'::jsonb;
    end if;

    v_novo := '[]'::jsonb;
    for v_i in 0 .. greatest(jsonb_array_length(v_checklist) - 1, -1) loop
      v_item := v_checklist -> v_i;
      v_texto := lower(coalesce(v_item ->> 'texto', ''));
      if v_texto like '%gerar peti%' or v_texto = 'gerar peticao' or v_texto = 'gerar petição' then
        v_item := v_item || jsonb_build_object('feito', true);
      end if;
      v_novo := v_novo || jsonb_build_array(v_item);
    end loop;

    update public.tasks
       set status = 'concluida',
           concluida_em = coalesce(concluida_em, now()),
           document_id = coalesce(document_id, p_document_id),
           checklist = v_novo
     where id = r.id;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

comment on column public.tasks.tipo_tarefa is
  'Tipo genérico da tarefa (peticao, protocolo, etc.). Auto-conclusão só para peticao.';
comment on table public.task_assignees is
  'Responsáveis da tarefa (múltiplos). responsavel_id permanece como principal/legado.';
comment on table public.task_watchers is
  'Observadores que acompanham a tarefa e recebem notificações.';

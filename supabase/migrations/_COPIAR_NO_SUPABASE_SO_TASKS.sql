-- Marple — Sistema de Tarefas da equipe
-- Idempotente. Depende de offices, office_members, office_roles e
-- user_has_office_permission (20261212_office_roles_permissoes_convites.sql).
-- Permissões create_assign_tasks / view_all_tasks já estão no seed de cargos.

-- ---------------------------------------------------------------------------
-- 1) Tabela tasks
-- ---------------------------------------------------------------------------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  office_id uuid not null references public.offices(id) on delete cascade,
  titulo text not null,
  descricao text,
  criado_por uuid not null references public.lawyers(id) on delete cascade,
  responsavel_id uuid not null references public.lawyers(id) on delete cascade,
  status text not null default 'a_fazer'
    check (status in ('a_fazer', 'em_andamento', 'concluida')),
  prioridade text not null default 'normal'
    check (prioridade in ('baixa', 'normal', 'alta', 'urgente')),
  prazo date,
  cliente_id uuid references public.clients(id) on delete set null,
  tipo_peticao text,
  document_id uuid references public.documents(id) on delete set null,
  checklist jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  concluida_em timestamptz,
  constraint tasks_titulo_not_blank check (length(trim(titulo)) > 0)
);

create index if not exists tasks_office_id_idx
  on public.tasks (office_id);

create index if not exists tasks_responsavel_idx
  on public.tasks (office_id, responsavel_id, status);

create index if not exists tasks_status_idx
  on public.tasks (office_id, status);

create index if not exists tasks_prazo_idx
  on public.tasks (prazo)
  where status <> 'concluida' and prazo is not null;

create index if not exists tasks_cliente_peticao_idx
  on public.tasks (office_id, cliente_id, tipo_peticao, responsavel_id)
  where status <> 'concluida' and cliente_id is not null and tipo_peticao is not null;

create index if not exists tasks_concluida_em_idx
  on public.tasks (office_id, responsavel_id, concluida_em)
  where status = 'concluida';

-- ---------------------------------------------------------------------------
-- 2) Notificações: coluna read para bolinha de não lidas
-- ---------------------------------------------------------------------------
alter table public.notifications
  add column if not exists read boolean not null default false;

create index if not exists notifications_lawyer_unread_idx
  on public.notifications (lawyer_id, created_at desc)
  where read = false;

-- ---------------------------------------------------------------------------
-- 2b) Garante user_has_office_permission (caso roles não tenha commitado)
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = 'user_has_office_permission'
       and pg_get_function_identity_arguments(p.oid) = 'p_permission text, p_office_id uuid'
  ) and not exists (
    select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = 'user_has_office_permission'
  ) then
    create function public.user_has_office_permission(
      p_permission text,
      p_office_id uuid default null
    )
    returns boolean
    language sql
    stable
    security definer
    set search_path = public, pg_temp
    as $f$
      select coalesce(public.is_office_dono(coalesce(
        p_office_id,
        (select l.office_id from public.lawyers l where l.id = auth.uid())
      )), false);
    $f$;
    revoke all on function public.user_has_office_permission(text, uuid) from public, anon;
    grant execute on function public.user_has_office_permission(text, uuid) to authenticated;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3) RLS
-- ---------------------------------------------------------------------------
alter table public.tasks enable row level security;

-- SELECT: membro do escritório vê as próprias; quem tem view_all_tasks vê todas
drop policy if exists tasks_select on public.tasks;
create policy tasks_select on public.tasks
  for select to authenticated
  using (
    public.is_office_member(office_id)
    and (
      responsavel_id = auth.uid()
      or criado_por = auth.uid()
      or public.user_has_office_permission('view_all_tasks', office_id)
    )
  );

-- INSERT: membro; se atribuir a outro, precisa create_assign_tasks
drop policy if exists tasks_insert on public.tasks;
create policy tasks_insert on public.tasks
  for insert to authenticated
  with check (
    public.is_office_member(office_id)
    and criado_por = auth.uid()
    and (
      responsavel_id = auth.uid()
      or public.user_has_office_permission('create_assign_tasks', office_id)
    )
  );

-- UPDATE: criador, responsável ou quem atribui tarefas.
-- WITH CHECK: sem create_assign_tasks, o responsável precisa continuar sendo
-- o próprio usuário (impede reatribuição indevida).
drop policy if exists tasks_update on public.tasks;
create policy tasks_update on public.tasks
  for update to authenticated
  using (
    public.is_office_member(office_id)
    and (
      responsavel_id = auth.uid()
      or criado_por = auth.uid()
      or public.user_has_office_permission('create_assign_tasks', office_id)
    )
  )
  with check (
    public.is_office_member(office_id)
    and (
      public.user_has_office_permission('create_assign_tasks', office_id)
      or responsavel_id = auth.uid()
    )
  );

-- DELETE: criador ou quem atribui
drop policy if exists tasks_delete on public.tasks;
create policy tasks_delete on public.tasks
  for delete to authenticated
  using (
    public.is_office_member(office_id)
    and (
      criado_por = auth.uid()
      or public.user_has_office_permission('create_assign_tasks', office_id)
    )
  );

grant select, insert, update, delete on public.tasks to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Auto-conclusão ao gerar petição (RPC usada pelo backend com service role
--    ou pelo próprio usuário autenticado).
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
    select id, checklist
      from public.tasks
     where office_id = p_office_id
       and responsavel_id = p_lawyer_id
       and cliente_id = p_cliente_id
       and tipo_peticao = p_tipo_peticao
       and status <> 'concluida'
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

revoke all on function public.concluir_tarefas_por_peticao(uuid, uuid, uuid, text, uuid)
  from public, anon;
grant execute on function public.concluir_tarefas_por_peticao(uuid, uuid, uuid, text, uuid)
  to authenticated, service_role;

comment on table public.tasks is
  'Tarefas da equipe do escritório. Atribuição a terceiros exige create_assign_tasks.';
comment on function public.concluir_tarefas_por_peticao(uuid, uuid, uuid, text, uuid) is
  'Marca tarefas ligadas a cliente+tipo_peticao como concluídas e checa item Gerar petição.';

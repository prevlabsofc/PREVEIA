-- Cole este arquivo inteiro no SQL Editor do Supabase e rode.
-- Equipe: escritório ativo + RLS membros se enxergam + dono único (offices.owner_id).
-- Espelho de: 20270114_equipe_mesmo_escritorio_rls.sql

-- Equipe: escritório ativo do membro + RLS para membros se enxergarem + dono único.
-- Idempotente. NÃO apaga dados.
-- Fonte de aplicação manual: _COPIAR_NO_SUPABASE_EQUIPE_MESMO_ESCRITORIO.sql
-- Depende de: is_office_member, can_access_office, is_dono_grupo, is_gestor_unidade
--   (20261214 / 20270113).

-- ---------------------------------------------------------------------------
-- 0) Stubs se 20270113 ainda não foi aplicada
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.is_dono_grupo(uuid)') is null then
    execute $f$
      create function public.is_dono_grupo(p_office_id uuid)
      returns boolean
      language sql stable security definer
      set search_path = public, pg_temp
      as $body$
        select exists (
          select 1 from public.offices o
           where o.id = p_office_id and o.owner_id = auth.uid()
        )
        or exists (
          select 1 from public.office_members om
           where om.office_id = p_office_id
             and om.lawyer_id = auth.uid()
             and om.role = 'dono'
        );
      $body$
    $f$;
    execute 'grant execute on function public.is_dono_grupo(uuid) to authenticated';
  end if;

  if to_regprocedure('public.is_gestor_unidade(uuid)') is null then
    execute $f$
      create function public.is_gestor_unidade(p_office_id uuid)
      returns boolean
      language sql stable security definer
      set search_path = public, pg_temp
      as $body$
        select public.is_dono_grupo(p_office_id)
        or exists (
          select 1 from public.office_members om
           where om.office_id = p_office_id
             and om.lawyer_id = auth.uid()
             and om.role in ('dono', 'gestor')
        );
      $body$
    $f$;
    execute 'grant execute on function public.is_gestor_unidade(uuid) to authenticated';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1) Backfill: lawyers.office_id nulo → primeiro office_members
-- ---------------------------------------------------------------------------
update public.lawyers l
   set office_id = sub.office_id,
       office_role = coalesce(nullif(trim(l.office_role), ''), 'member')
  from (
    select distinct on (om.lawyer_id)
           om.lawyer_id,
           om.office_id
      from public.office_members om
     order by om.lawyer_id, om.created_at asc nulls last
  ) sub
 where l.id = sub.lawyer_id
   and l.office_id is null;

-- Também: office_id aponta para escritório individual (owner = self)
-- mas há membership em outro escritório (ex.: entrou por convite).
update public.lawyers l
   set office_id = sub.office_id,
       office_role = 'member'
  from (
    select distinct on (om.lawyer_id)
           om.lawyer_id,
           om.office_id
      from public.office_members om
      join public.offices o on o.id = om.office_id
     where o.owner_id is distinct from om.lawyer_id
     order by om.lawyer_id, om.created_at asc nulls last
  ) sub
  join public.offices cur on cur.id = (
    select l2.office_id from public.lawyers l2 where l2.id = sub.lawyer_id
  )
 where l.id = sub.lawyer_id
   and l.office_id is not null
   and l.office_id is distinct from sub.office_id
   and cur.owner_id = l.id;

-- ---------------------------------------------------------------------------
-- 2) mesmo_escritorio(a, b): compartilham office_members (matriz/filiais)
-- ---------------------------------------------------------------------------
create or replace function public.mesmo_escritorio(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when a is null or b is null then false
    when a = b then true
    else exists (
      -- Mesmo office_id em office_members
      select 1
        from public.office_members ma
        join public.office_members mb
          on mb.office_id = ma.office_id
       where ma.lawyer_id = a
         and mb.lawyer_id = b
    )
    or exists (
      -- Mesmo grupo matriz/filial (coalesce parent, id)
      select 1
        from public.office_members ma
        join public.offices oa on oa.id = ma.office_id
        join public.office_members mb on mb.lawyer_id = b
        join public.offices ob on ob.id = mb.office_id
       where ma.lawyer_id = a
         and coalesce(oa.parent_office_id, oa.id) = coalesce(ob.parent_office_id, ob.id)
    )
  end;
$$;

revoke all on function public.mesmo_escritorio(uuid, uuid) from public, anon;
grant execute on function public.mesmo_escritorio(uuid, uuid) to authenticated;

-- Helpers SECURITY DEFINER para policies sem recursão
create or replace function public.is_task_office_member(p_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.tasks t
     where t.id = p_task_id
       and t.office_id is not null
       and public.is_office_member(t.office_id)
  );
$$;

create or replace function public.can_manage_task(p_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.tasks t
     where t.id = p_task_id
       and (
         t.criado_por = (select auth.uid())
         or t.responsavel_id = (select auth.uid())
         or public.is_task_assignee(t.id)
         or (
           t.office_id is not null
           and (
             public.is_gestor_unidade(t.office_id)
             or public.is_dono_grupo(t.office_id)
             or exists (
               select 1 from public.offices o
                where o.id = t.office_id
                  and o.owner_id = (select auth.uid())
             )
           )
         )
       )
  );
$$;

revoke all on function public.is_task_office_member(uuid) from public, anon;
revoke all on function public.can_manage_task(uuid) from public, anon;
grant execute on function public.is_task_office_member(uuid) to authenticated;
grant execute on function public.can_manage_task(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) lawyers SELECT: próprio OU mesmo_escritorio
-- ---------------------------------------------------------------------------
alter table public.lawyers enable row level security;

drop policy if exists lawyers_select on public.lawyers;
drop policy if exists lawyers_select_own on public.lawyers;
drop policy if exists lawyers_select_team on public.lawyers;
create policy lawyers_select on public.lawyers
  for select to authenticated
  using (
    id = (select auth.uid())
    or public.mesmo_escritorio((select auth.uid()), id)
  );

-- UPDATE/INSERT só o próprio (não sobrescreve policies mais específicas se já existirem com outros nomes)
drop policy if exists lawyers_update_own on public.lawyers;
create policy lawyers_update_own on public.lawyers
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists lawyers_insert_own on public.lawyers;
create policy lawyers_insert_own on public.lawyers
  for insert to authenticated
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 4) office_members SELECT: escritórios em que o usuário é membro
-- ---------------------------------------------------------------------------
drop policy if exists office_members_select on public.office_members;
create policy office_members_select on public.office_members
  for select to authenticated
  using (
    public.is_office_member(office_id)
    or public.can_access_office(office_id)
    or public.is_dono_grupo(office_id)
  );

-- ---------------------------------------------------------------------------
-- 5) office_roles SELECT: cargos dos escritórios em que o usuário é membro
-- ---------------------------------------------------------------------------
drop policy if exists office_roles_select on public.office_roles;
create policy office_roles_select on public.office_roles
  for select to authenticated
  using (
    public.is_office_member(office_id)
    or public.can_access_office(office_id)
  );

-- ---------------------------------------------------------------------------
-- 6) tasks: membros veem tarefas do office (exceto privadas)
-- ---------------------------------------------------------------------------
create or replace function public.can_see_task(p_task_id uuid)
returns boolean
language sql
stable
security definer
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
             coalesce(t.visibilidade, 'equipe') = 'equipe'
             or t.criado_por = (select auth.uid())
             or t.responsavel_id = (select auth.uid())
             or public.is_task_assignee(t.id)
             or public.is_task_watcher(t.id)
             or public.is_gestor_unidade(t.office_id)
             or public.is_dono_grupo(t.office_id)
           )
         )
       )
  );
$$;

revoke all on function public.can_see_task(uuid) from public, anon;
grant execute on function public.can_see_task(uuid) to authenticated;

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
        coalesce(visibilidade, 'equipe') = 'equipe'
        or criado_por = (select auth.uid())
        or responsavel_id = (select auth.uid())
        or public.is_task_assignee(id)
        or public.is_task_watcher(id)
        or public.is_gestor_unidade(office_id)
        or public.is_dono_grupo(office_id)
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
        and (responsavel_id is null or responsavel_id = (select auth.uid()))
      )
      or (
        office_id is not null
        and public.is_office_member(office_id)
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
        criado_por = (select auth.uid())
        or responsavel_id = (select auth.uid())
        or public.is_task_assignee(id)
        or public.is_gestor_unidade(office_id)
        or public.is_dono_grupo(office_id)
        or exists (
          select 1 from public.offices o
           where o.id = office_id and o.owner_id = (select auth.uid())
        )
      )
    )
  )
  with check (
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
        criado_por = (select auth.uid())
        or responsavel_id = (select auth.uid())
        or public.is_task_assignee(id)
        or public.is_gestor_unidade(office_id)
        or public.is_dono_grupo(office_id)
        or exists (
          select 1 from public.offices o
           where o.id = office_id and o.owner_id = (select auth.uid())
        )
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 7) task_assignees / watchers / comments / events
-- ---------------------------------------------------------------------------
drop policy if exists task_assignees_select on public.task_assignees;
create policy task_assignees_select on public.task_assignees
  for select to authenticated
  using (
    public.can_see_task(task_id)
    or public.is_task_office_member(task_id)
  );

drop policy if exists task_assignees_insert on public.task_assignees;
create policy task_assignees_insert on public.task_assignees
  for insert to authenticated
  with check (
    public.can_manage_task(task_id)
    or exists (
      select 1 from public.tasks t
       where t.id = task_id
         and t.office_id is not null
         and public.is_office_member(t.office_id)
         and t.criado_por = (select auth.uid())
    )
  );

drop policy if exists task_watchers_select on public.task_watchers;
create policy task_watchers_select on public.task_watchers
  for select to authenticated
  using (
    public.can_see_task(task_id)
    or public.is_task_office_member(task_id)
  );

drop policy if exists task_watchers_insert on public.task_watchers;
create policy task_watchers_insert on public.task_watchers
  for insert to authenticated
  with check (
    public.can_manage_task(task_id)
    or exists (
      select 1 from public.tasks t
       where t.id = task_id
         and t.office_id is not null
         and public.is_office_member(t.office_id)
         and t.criado_por = (select auth.uid())
    )
  );

drop policy if exists task_comments_select on public.task_comments;
create policy task_comments_select on public.task_comments
  for select to authenticated
  using (
    public.can_see_task(task_id)
    or public.is_task_office_member(task_id)
  );

drop policy if exists task_comments_insert on public.task_comments;
create policy task_comments_insert on public.task_comments
  for insert to authenticated
  with check (
    autor_id = (select auth.uid())
    and public.can_see_task(task_id)
  );

drop policy if exists task_events_select on public.task_events;
create policy task_events_select on public.task_events
  for select to authenticated
  using (
    public.can_see_task(task_id)
    or public.is_task_office_member(task_id)
  );

drop policy if exists task_events_insert on public.task_events;
create policy task_events_insert on public.task_events
  for insert to authenticated
  with check (
    public.can_see_task(task_id)
    and (actor_id is null or actor_id = (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- 8) Dono único: cargo CEO só para offices.owner_id
-- ---------------------------------------------------------------------------
insert into public.office_roles (office_id, nome, cor, nivel, permissoes, is_system)
select distinct
  om.office_id,
  'Advogado',
  '#94A3B8',
  50,
  case
    when to_regprocedure('public.default_role_permissions(text)') is not null
    then public.default_role_permissions('advogado')
    else '{}'::jsonb
  end,
  false
from public.office_members om
join public.offices o on o.id = om.office_id
left join public.office_roles r on r.id = om.role_id
where (o.owner_id is distinct from om.lawyer_id)
  and (
    om.role = 'dono'
    or (
      r.id is not null
      and (
        r.is_system is true
        or lower(trim(r.nome)) in ('ceo / dono', 'dono', 'ceo', 'owner')
      )
    )
  )
  and not exists (
    select 1
      from public.office_roles r2
     where r2.office_id = om.office_id
       and lower(trim(r2.nome)) = 'advogado'
  );

update public.office_members om
   set role = case when om.role = 'gestor' then 'gestor' else 'advogado' end,
       role_id = adv.id
  from public.offices o
  join public.office_roles adv
    on adv.office_id = o.id
   and lower(trim(adv.nome)) = 'advogado'
 where om.office_id = o.id
   and o.owner_id is distinct from om.lawyer_id
   and (
     om.role = 'dono'
     or exists (
       select 1
         from public.office_roles ceo
        where ceo.id = om.role_id
          and (
            ceo.is_system is true
            or lower(trim(ceo.nome)) in ('ceo / dono', 'dono', 'ceo', 'owner')
          )
     )
   );

-- Garante role/role_id do owner real
update public.office_members om
   set role = 'dono',
       role_id = coalesce(
         (
           select r.id
             from public.office_roles r
            where r.office_id = om.office_id
              and (
                r.is_system is true
                or lower(trim(r.nome)) in ('ceo / dono', 'dono', 'ceo')
              )
            order by r.nivel desc nulls last
            limit 1
         ),
         om.role_id
       )
  from public.offices o
 where om.office_id = o.id
   and om.lawyer_id = o.owner_id;

update public.lawyers l
   set office_role = 'member'
 where lower(trim(coalesce(l.office_role, ''))) in ('owner', 'dono')
   and not exists (
     select 1
       from public.offices o
      where o.owner_id = l.id
   );

-- ---------------------------------------------------------------------------
-- 9) RPC accept_office_invite: sync office_id se vazio/individual (sem apagar outros)
-- ---------------------------------------------------------------------------
create or replace function public.accept_office_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_invite public.office_invites%rowtype;
  v_uid uuid := auth.uid();
  v_role text := 'advogado';
  v_role_id uuid;
  v_owner_id uuid;
  v_nome text;
  v_office_nome text;
  v_atual_office uuid;
  v_atual_owner uuid;
  v_deve_sync boolean := false;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Não autenticado');
  end if;

  select * into v_invite
    from public.office_invites
   where code = p_code
   for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Convite inválido');
  end if;

  if v_invite.status = 'revogado' or v_invite.revoked_at is not null then
    return jsonb_build_object('ok', false, 'error', 'Convite revogado');
  end if;

  if v_invite.used or v_invite.status = 'aceito' then
    return jsonb_build_object('ok', false, 'error', 'Convite já utilizado');
  end if;

  if v_invite.expires_at is not null and v_invite.expires_at < now() then
    update public.office_invites set status = 'expirado' where id = v_invite.id;
    return jsonb_build_object('ok', false, 'error', 'Convite expirado');
  end if;

  v_role_id := v_invite.role_id;
  if v_role_id is null then
    select id into v_role_id
      from public.office_roles
     where office_id = v_invite.office_id and lower(nome) = 'advogado'
     limit 1;
  end if;

  -- Não apaga outros memberships (multi-escritório)
  insert into public.office_members (office_id, lawyer_id, role, role_id)
  values (v_invite.office_id, v_uid, v_role, v_role_id)
  on conflict (office_id, lawyer_id) do update
    set role = excluded.role,
        role_id = excluded.role_id;

  select office_id into v_atual_office from public.lawyers where id = v_uid;
  if v_atual_office is null then
    v_deve_sync := true;
  elsif v_atual_office is distinct from v_invite.office_id then
    select owner_id into v_atual_owner from public.offices where id = v_atual_office;
    if v_atual_owner = v_uid then
      v_deve_sync := true;
    end if;
  end if;

  if v_deve_sync then
    update public.lawyers
       set office_id = v_invite.office_id,
           office_role = 'member'
     where id = v_uid;
  end if;

  update public.office_invites
     set used = true,
         status = 'aceito',
         accepted_at = now(),
         accepted_by = v_uid
   where id = v_invite.id;

  select coalesce(nullif(trim(name), ''), email, 'Novo membro') into v_nome
    from public.lawyers where id = v_uid;

  select coalesce(nullif(trim(nome), ''), 'escritório') into v_office_nome
    from public.offices where id = v_invite.office_id;

  select owner_id into v_owner_id from public.offices where id = v_invite.office_id;

  begin
    if v_owner_id is not null and v_owner_id <> v_uid then
      perform public.criar_notificacao(
        v_owner_id,
        v_nome || ' aceitou o convite',
        'invite_accepted',
        'Entrou no ' || v_office_nome,
        '/equipe',
        v_invite.office_id,
        v_uid,
        v_invite.id::text,
        'sistema',
        null, 'done', 100,
        jsonb_build_object('event', 'invite_accepted')
      );
    end if;
  exception when undefined_function or others then
    null;
  end;

  return jsonb_build_object(
    'ok', true,
    'office_id', v_invite.office_id,
    'office_nome', v_office_nome,
    'role', v_role,
    'role_id', v_role_id
  );
end;
$$;

revoke all on function public.accept_office_invite(text) from public, anon;
grant execute on function public.accept_office_invite(text) to authenticated;

revoke all on function public.accept_office_invite(text) from public, anon;
grant execute on function public.accept_office_invite(text) to authenticated;

-- is_task_assignee / is_task_watcher em SECURITY DEFINER (evita recursão RLS)
create or replace function public.is_task_assignee(p_task_id uuid)
returns boolean
language sql
stable
security definer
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
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.task_watchers w
     where w.task_id = p_task_id
       and w.lawyer_id = (select auth.uid())
  );
$$;

revoke all on function public.is_task_assignee(uuid) from public, anon;
revoke all on function public.is_task_watcher(uuid) from public, anon;
grant execute on function public.is_task_assignee(uuid) to authenticated;
grant execute on function public.is_task_watcher(uuid) to authenticated;

-- COPIAR NO SUPABASE SQL EDITOR
-- Espelho de 20270113_escritorio_matriz_filiais_rls.sql
-- Escritório: matriz + filiais — helpers RLS, herança de modelos, chat por unidade.
-- Idempotente. NÃO apaga dados existentes.

-- ---------------------------------------------------------------------------
-- 1) Colunas de configuração da unidade
-- ---------------------------------------------------------------------------
alter table public.offices
  add column if not exists herda_modelos_matriz boolean not null default true;

alter table public.offices
  add column if not exists herda_checklists_matriz boolean not null default true;

comment on column public.offices.herda_modelos_matriz is
  'Filial herda modelos/templates da matriz (padrão true).';
comment on column public.offices.herda_checklists_matriz is
  'Filial herda checklists da matriz (padrão true).';

-- ---------------------------------------------------------------------------
-- 2) is_dono_grupo: dono/CEO da matriz do grupo (ou super admin via lawyers)
-- ---------------------------------------------------------------------------
create or replace function public.is_dono_grupo(p_office_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_raiz uuid;
  v_parent uuid;
begin
  if v_uid is null or p_office_id is null then
    return false;
  end if;

  if exists (
    select 1 from public.lawyers l
     where l.id = v_uid and coalesce(l.is_super_admin, false)
  ) then
    return true;
  end if;

  select coalesce(o.parent_office_id, o.id) into v_raiz
    from public.offices o
   where o.id = p_office_id;

  if v_raiz is null then
    return false;
  end if;

  -- Dono da matriz (owner_id ou membership role dono na raiz)
  if exists (
    select 1 from public.offices o
     where o.id = v_raiz and o.owner_id = v_uid
  ) then
    return true;
  end if;

  if exists (
    select 1 from public.office_members om
     where om.office_id = v_raiz
       and om.lawyer_id = v_uid
       and om.role = 'dono'
  ) then
    return true;
  end if;

  return false;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3) is_gestor_unidade: gestor (ou dono) da unidade específica
-- ---------------------------------------------------------------------------
create or replace function public.is_gestor_unidade(p_office_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when auth.uid() is null or p_office_id is null then false
    when public.is_dono_grupo(p_office_id) then true
    else exists (
      select 1 from public.office_members om
       where om.office_id = p_office_id
         and om.lawyer_id = auth.uid()
         and om.role in ('dono', 'gestor')
    )
  end;
$$;

revoke all on function public.is_dono_grupo(uuid) from public, anon;
revoke all on function public.is_gestor_unidade(uuid) from public, anon;
grant execute on function public.is_dono_grupo(uuid) to authenticated;
grant execute on function public.is_gestor_unidade(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) RLS offices: leitura por can_access; gestão por dono do grupo / gestor
-- ---------------------------------------------------------------------------
drop policy if exists offices_select on public.offices;
create policy offices_select on public.offices
  for select to authenticated
  using (
    public.can_access_office(id)
    or public.is_dono_grupo(id)
  );

drop policy if exists offices_insert on public.offices;
create policy offices_insert on public.offices
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (
      parent_office_id is null
      or public.is_dono_grupo(parent_office_id)
    )
  );

do $$
begin
  drop policy if exists offices_update on public.offices;
  if exists (
    select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = 'user_has_office_permission'
  ) then
    execute $p$
      create policy offices_update on public.offices
        for update to authenticated
        using (
          public.is_dono_grupo(id)
          or public.is_gestor_unidade(id)
          or public.user_has_office_permission('edit_office', id)
        )
        with check (
          public.is_dono_grupo(id)
          or public.is_gestor_unidade(id)
          or public.user_has_office_permission('edit_office', id)
        )
    $p$;
  else
    execute $p$
      create policy offices_update on public.offices
        for update to authenticated
        using (
          public.is_dono_grupo(id)
          or public.is_gestor_unidade(id)
        )
        with check (
          public.is_dono_grupo(id)
          or public.is_gestor_unidade(id)
        )
    $p$;
  end if;
end $$;

-- Exclusão de filial: só dono do grupo (app valida clientes/docs antes)
drop policy if exists offices_delete on public.offices;
create policy offices_delete on public.offices
  for delete to authenticated
  using (
    parent_office_id is not null
    and public.is_dono_grupo(id)
  );

-- office_members: gestor da unidade também gerencia
drop policy if exists office_members_select on public.office_members;
create policy office_members_select on public.office_members
  for select to authenticated
  using (
    public.can_access_office(office_id)
    or public.is_dono_grupo(office_id)
  );

drop policy if exists office_members_insert on public.office_members;
create policy office_members_insert on public.office_members
  for insert to authenticated
  with check (
    lawyer_id = (select auth.uid())
    or public.is_dono_grupo(office_id)
    or public.is_gestor_unidade(office_id)
  );

drop policy if exists office_members_update on public.office_members;
create policy office_members_update on public.office_members
  for update to authenticated
  using (
    public.is_dono_grupo(office_id)
    or public.is_gestor_unidade(office_id)
  )
  with check (
    public.is_dono_grupo(office_id)
    or public.is_gestor_unidade(office_id)
  );

drop policy if exists office_members_delete on public.office_members;
create policy office_members_delete on public.office_members
  for delete to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_dono_grupo(office_id)
    or public.is_gestor_unidade(office_id)
  );

-- ---------------------------------------------------------------------------
-- 5) Chat: garantir Geral por unidade + "Geral — Todas as unidades" na matriz
-- ---------------------------------------------------------------------------
create or replace function public.ensure_chat_geral_unidade(p_office_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_geral uuid;
  v_owner uuid;
begin
  if p_office_id is null then
    return null;
  end if;

  if to_regclass('public.chat_conversations') is null then
    return null;
  end if;

  select id into v_geral
    from public.chat_conversations
   where office_id = p_office_id
     and type = 'general'
     and coalesce(name, '') not ilike '%todas as unidades%'
   order by created_at asc nulls last
   limit 1;

  if v_geral is null then
    select owner_id into v_owner from public.offices where id = p_office_id;
    insert into public.chat_conversations (office_id, type, name, created_by)
    values (p_office_id, 'general', 'Geral', v_owner)
    returning id into v_geral;
  end if;

  -- Membros só desta unidade
  insert into public.chat_conversation_members (conversation_id, user_id, role)
  select v_geral, om.lawyer_id, 'member'
    from public.office_members om
   where om.office_id = p_office_id
  on conflict do nothing;

  return v_geral;
end;
$$;

create or replace function public.ensure_chat_geral_todas_unidades(p_matriz_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_conv uuid;
  v_owner uuid;
  v_parent uuid;
begin
  if p_matriz_id is null then
    return null;
  end if;

  if to_regclass('public.chat_conversations') is null then
    return null;
  end if;

  select parent_office_id, owner_id into v_parent, v_owner
    from public.offices where id = p_matriz_id;
  if v_parent is not null then
    -- Só matrizes
    return null;
  end if;

  select id into v_conv
    from public.chat_conversations
   where office_id = p_matriz_id
     and type = 'group'
     and name = 'Geral — Todas as unidades'
   limit 1;

  if v_conv is null then
    insert into public.chat_conversations (office_id, type, name, description, created_by)
    values (
      p_matriz_id,
      'group',
      'Geral — Todas as unidades',
      'Canal compartilhado entre matriz e filiais',
      v_owner
    )
    returning id into v_conv;
  end if;

  -- Membros da matriz + filiais ativas
  insert into public.chat_conversation_members (conversation_id, user_id, role)
  select v_conv, om.lawyer_id,
         case when om.lawyer_id = v_owner then 'admin' else 'member' end
    from public.office_members om
   where om.office_id = p_matriz_id
      or om.office_id in (
           select o.id from public.offices o
            where o.parent_office_id = p_matriz_id
              and coalesce(o.is_active, true)
         )
  on conflict do nothing;

  return v_conv;
end;
$$;

revoke all on function public.ensure_chat_geral_unidade(uuid) from public, anon;
revoke all on function public.ensure_chat_geral_todas_unidades(uuid) from public, anon;
grant execute on function public.ensure_chat_geral_unidade(uuid) to authenticated;
grant execute on function public.ensure_chat_geral_todas_unidades(uuid) to authenticated;

-- Ao criar filial (INSERT offices com parent), seed do chat
create or replace function public.offices_after_insert_chat()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.ensure_chat_geral_unidade(new.id);
  if new.parent_office_id is null then
    perform public.ensure_chat_geral_todas_unidades(new.id);
  else
    perform public.ensure_chat_geral_todas_unidades(new.parent_office_id);
  end if;
  return new;
exception when others then
  raise warning 'offices_after_insert_chat: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists offices_after_insert_chat on public.offices;
create trigger offices_after_insert_chat
  after insert on public.offices
  for each row execute function public.offices_after_insert_chat();

-- Backfill leve: Geral por unidade + Todas as unidades nas matrizes
do $$
declare
  r record;
begin
  if to_regclass('public.chat_conversations') is null then
    return;
  end if;
  for r in select id, parent_office_id from public.offices loop
    perform public.ensure_chat_geral_unidade(r.id);
    if r.parent_office_id is null then
      perform public.ensure_chat_geral_todas_unidades(r.id);
    end if;
  end loop;
end $$;

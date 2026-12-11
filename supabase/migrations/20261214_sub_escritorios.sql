-- Sub-escritórios (matriz + filiais), vários gestores e office_id nos dados.
-- Idempotente: IF NOT EXISTS / DROP POLICY IF EXISTS / CREATE OR REPLACE.
-- NÃO apaga colunas existentes.

-- ---------------------------------------------------------------------------
-- 1) Hierarquia e status em offices
-- ---------------------------------------------------------------------------
alter table public.offices
  add column if not exists parent_office_id uuid references public.offices(id) on delete set null;

alter table public.offices
  add column if not exists is_active boolean not null default true;

create index if not exists offices_parent_office_id_idx
  on public.offices (parent_office_id)
  where parent_office_id is not null;

create index if not exists offices_is_active_idx
  on public.offices (is_active);

-- ---------------------------------------------------------------------------
-- 2) Vários gestores: remove "apenas 1 dono" e permite role gestor
-- ---------------------------------------------------------------------------
drop index if exists public.office_members_one_dono_per_office_idx;

do $$
declare
  cname text;
begin
  select conname into cname
    from pg_constraint
   where conrelid = 'public.office_members'::regclass
     and contype = 'c'
     and pg_get_constraintdef(oid) ilike '%role%';
  if cname is not null then
    execute format('alter table public.office_members drop constraint %I', cname);
  end if;
exception when others then
  raise notice 'office_members role check: %', SQLERRM;
end $$;

alter table public.office_members
  drop constraint if exists office_members_role_check;

alter table public.office_members
  add constraint office_members_role_check
  check (role = any (array['dono'::text, 'gestor'::text, 'advogado'::text]));

-- ---------------------------------------------------------------------------
-- 3) office_id nas tabelas de dados (clientes, docs/petições/contratos/procurações,
--    prazos/tarefas, processos, chat). Contratos/procurações = documents.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'clients',
    'documents',
    'prazos',
    'processos',
    'ia_conversations',
    'chat_escritorio',
    'contract_fees',
    'notifications',
    'tasks'
  ] loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;
    execute format(
      'alter table public.%I add column if not exists office_id uuid references public.offices(id) on delete set null',
      t
    );
    execute format(
      'create index if not exists %I on public.%I (office_id)',
      t || '_office_id_idx',
      t
    );
  end loop;
end $$;

-- chat_escritorio.office_id pode ter sido text no legado; normaliza para uuid se possível
do $$
begin
  if to_regclass('public.chat_escritorio') is null then
    return;
  end if;
  -- Se a coluna ainda for text, cria uuid auxiliar e copia
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'chat_escritorio'
       and column_name = 'office_id' and data_type in ('text', 'character varying')
  ) then
    alter table public.chat_escritorio add column if not exists office_id_uuid uuid;
    update public.chat_escritorio c
       set office_id_uuid = c.office_id::uuid
     where c.office_id_uuid is null
       and c.office_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
    -- Mantém office_id text (não apaga); usa office_id_uuid nas policies via can_access
    -- App novo grava uuid em ambas quando possível.
  end if;
exception when others then
  raise notice 'chat_escritorio office_id normalize: %', SQLERRM;
end $$;

-- ---------------------------------------------------------------------------
-- 4) Backfill: office_id do criador (lawyers.office_id)
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.clients') is not null then
    update public.clients c
       set office_id = l.office_id
      from public.lawyers l
     where c.lawyer_id = l.id
       and c.office_id is null
       and l.office_id is not null;
  end if;

  if to_regclass('public.documents') is not null then
    update public.documents d
       set office_id = l.office_id
      from public.lawyers l
     where d.lawyer_id = l.id
       and d.office_id is null
       and l.office_id is not null;
  end if;

  if to_regclass('public.prazos') is not null then
    update public.prazos p
       set office_id = l.office_id
      from public.lawyers l
     where p.lawyer_id = l.id
       and p.office_id is null
       and l.office_id is not null;
  end if;

  if to_regclass('public.processos') is not null then
    update public.processos p
       set office_id = l.office_id
      from public.lawyers l
     where p.lawyer_id = l.id
       and p.office_id is null
       and l.office_id is not null;
  end if;

  if to_regclass('public.ia_conversations') is not null then
    update public.ia_conversations i
       set office_id = l.office_id
      from public.lawyers l
     where i.lawyer_id = l.id
       and i.office_id is null
       and l.office_id is not null;
  end if;

  if to_regclass('public.notifications') is not null then
    update public.notifications n
       set office_id = l.office_id
      from public.lawyers l
     where n.lawyer_id = l.id
       and n.office_id is null
       and l.office_id is not null;
  end if;

  if to_regclass('public.contract_fees') is not null
     and exists (
       select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'contract_fees' and column_name = 'lawyer_id'
     ) then
    update public.contract_fees cf
       set office_id = l.office_id
      from public.lawyers l
     where cf.lawyer_id = l.id
       and cf.office_id is null
       and l.office_id is not null;
  end if;

  -- chat: se office_id já for uuid válido apontando para offices, ok;
  -- se for legado (id do dono), remapeia via office_members
  if to_regclass('public.chat_escritorio') is not null then
    begin
      update public.chat_escritorio c
         set office_id = om.office_id
        from public.office_members om
       where om.lawyer_id = c.office_id
         and om.role = 'dono'
         and not exists (select 1 from public.offices o where o.id = c.office_id);
    exception when others then
      raise notice 'chat backfill: %', SQLERRM;
    end;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 5) Funções SECURITY DEFINER (sem recursão nas policies)
-- ---------------------------------------------------------------------------

-- Dono OU gestor do escritório (vários permitidos)
create or replace function public.is_office_dono(p_office_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.office_members om
     where om.office_id = p_office_id
       and om.lawyer_id = auth.uid()
       and om.role in ('dono', 'gestor')
  );
$$;

create or replace function public.is_office_member(p_office_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.office_members om
     where om.office_id = p_office_id
       and om.lawyer_id = auth.uid()
  );
$$;

-- Acesso direto (membro) OU CEO/dono/gestor de ancestral (matriz → filiais).
-- Loop limitado dentro da função; policies só chamam esta função.
create or replace function public.can_access_office(p_office_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_cur uuid;
  v_parent uuid;
  i int;
begin
  if v_uid is null or p_office_id is null then
    return false;
  end if;

  if exists (
    select 1 from public.office_members om
     where om.office_id = p_office_id and om.lawyer_id = v_uid
  ) then
    return true;
  end if;

  v_cur := p_office_id;
  for i in 1..12 loop
    select o.parent_office_id into v_parent
      from public.offices o
     where o.id = v_cur;
    exit when v_parent is null;

    if exists (
      select 1 from public.office_members om
       where om.office_id = v_parent
         and om.lawyer_id = v_uid
         and om.role in ('dono', 'gestor')
    ) then
      return true;
    end if;

    v_cur := v_parent;
  end loop;

  return false;
end;
$$;

-- Lista IDs acessíveis (membro + descendentes se dono/gestor da raiz)
create or replace function public.accessible_office_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with meus as (
    select om.office_id, om.role
      from public.office_members om
     where om.lawyer_id = auth.uid()
  ),
  raizes as (
    select office_id from meus where role in ('dono', 'gestor')
  ),
  descendentes as (
    select o.id
      from public.offices o
     where o.parent_office_id in (select office_id from raizes)
        or o.parent_office_id in (
             select c.id from public.offices c
              where c.parent_office_id in (select office_id from raizes)
           )
  )
  select office_id from meus
  union
  select id from descendentes;
$$;

-- É dono/gestor de uma matriz (parent_office_id is null)?
create or replace function public.is_matriz_dono(p_office_id uuid default null)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.offices o
      join public.office_members om on om.office_id = o.id
     where om.lawyer_id = auth.uid()
       and om.role in ('dono', 'gestor')
       and o.parent_office_id is null
       and (p_office_id is null or o.id = p_office_id)
  );
$$;

-- Overloads TEXT: chat_escritorio.office_id legado pode ser text
create or replace function public.can_access_office(p_office_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when p_office_id is null or btrim(p_office_id) = '' then false
    when p_office_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.can_access_office(p_office_id::uuid)
    else false
  end;
$$;

create or replace function public.is_office_dono(p_office_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when p_office_id is null or btrim(p_office_id) = '' then false
    when p_office_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.is_office_dono(p_office_id::uuid)
    else false
  end;
$$;

create or replace function public.is_office_member(p_office_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when p_office_id is null or btrim(p_office_id) = '' then false
    when p_office_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.is_office_member(p_office_id::uuid)
    else false
  end;
$$;

revoke all on function public.can_access_office(uuid) from public, anon;
revoke all on function public.can_access_office(text) from public, anon;
revoke all on function public.accessible_office_ids() from public, anon;
revoke all on function public.is_matriz_dono(uuid) from public, anon;
revoke all on function public.is_office_dono(uuid) from public, anon;
revoke all on function public.is_office_dono(text) from public, anon;
revoke all on function public.is_office_member(uuid) from public, anon;
revoke all on function public.is_office_member(text) from public, anon;

grant execute on function public.can_access_office(uuid) to authenticated;
grant execute on function public.can_access_office(text) to authenticated;
grant execute on function public.accessible_office_ids() to authenticated;
grant execute on function public.is_matriz_dono(uuid) to authenticated;
grant execute on function public.is_office_dono(uuid) to authenticated;
grant execute on function public.is_office_dono(text) to authenticated;
grant execute on function public.is_office_member(uuid) to authenticated;
grant execute on function public.is_office_member(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) RLS: offices / office_members usam can_access_office
-- ---------------------------------------------------------------------------
drop policy if exists offices_select on public.offices;
create policy offices_select on public.offices
  for select to authenticated
  using (public.can_access_office(id));

drop policy if exists offices_insert on public.offices;
create policy offices_insert on public.offices
  for insert to authenticated
  with check (
    owner_id = auth.uid()
    and (
      parent_office_id is null
      or public.is_office_dono(parent_office_id)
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
          public.is_office_dono(id)
          or (parent_office_id is not null and public.is_matriz_dono(parent_office_id))
          or public.user_has_office_permission('edit_office', id)
        )
        with check (
          public.is_office_dono(id)
          or (parent_office_id is not null and public.is_matriz_dono(parent_office_id))
          or public.user_has_office_permission('edit_office', id)
        )
    $p$;
  else
    execute $p$
      create policy offices_update on public.offices
        for update to authenticated
        using (
          public.is_office_dono(id)
          or (parent_office_id is not null and public.is_matriz_dono(parent_office_id))
        )
        with check (
          public.is_office_dono(id)
          or (parent_office_id is not null and public.is_matriz_dono(parent_office_id))
        )
    $p$;
  end if;
end $$;

-- office_members: ver membros dos escritórios acessíveis
drop policy if exists office_members_select on public.office_members;
create policy office_members_select on public.office_members
  for select to authenticated
  using (public.can_access_office(office_id));

drop policy if exists office_members_insert on public.office_members;
create policy office_members_insert on public.office_members
  for insert to authenticated
  with check (
    lawyer_id = auth.uid()
    or public.is_office_dono(office_id)
    or public.is_matriz_dono(
         (select parent_office_id from public.offices o where o.id = office_id)
       )
  );

drop policy if exists office_members_update on public.office_members;
create policy office_members_update on public.office_members
  for update to authenticated
  using (
    public.is_office_dono(office_id)
    or public.is_matriz_dono(
         (select parent_office_id from public.offices o where o.id = office_id)
       )
  )
  with check (
    public.is_office_dono(office_id)
    or public.is_matriz_dono(
         (select parent_office_id from public.offices o where o.id = office_id)
       )
  );

drop policy if exists office_members_delete on public.office_members;
create policy office_members_delete on public.office_members
  for delete to authenticated
  using (
    lawyer_id = auth.uid()
    or public.is_office_dono(office_id)
    or public.is_matriz_dono(
         (select parent_office_id from public.offices o where o.id = office_id)
       )
  );

-- office_roles: acesso hierárquico
do $$
begin
  if to_regclass('public.office_roles') is null then
    return;
  end if;
  execute 'drop policy if exists office_roles_select on public.office_roles';
  execute $p$
    create policy office_roles_select on public.office_roles
      for select to authenticated
      using (public.can_access_office(office_id))
  $p$;
end $$;

-- ---------------------------------------------------------------------------
-- 7) RLS nas tabelas de dados: membro do office (via can_access_office)
--    Policies PERMISSIVAS adicionais (OR com as existentes).
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['clients', 'documents', 'prazos', 'processos', 'ia_conversations', 'contract_fees', 'tasks'] loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;
    if not exists (
      select 1 from information_schema.columns
       where table_schema = 'public' and table_name = t and column_name = 'office_id'
    ) then
      continue;
    end if;

    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists %I on public.%I', t || '_office_select', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (office_id is not null and public.can_access_office(office_id))',
      t || '_office_select', t
    );

    execute format('drop policy if exists %I on public.%I', t || '_office_insert', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (office_id is null or public.can_access_office(office_id))',
      t || '_office_insert', t
    );

    execute format('drop policy if exists %I on public.%I', t || '_office_update', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (office_id is not null and public.can_access_office(office_id)) with check (office_id is null or public.can_access_office(office_id))',
      t || '_office_update', t
    );

    execute format('drop policy if exists %I on public.%I', t || '_office_delete', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (office_id is not null and public.can_access_office(office_id))',
      t || '_office_delete', t
    );
  end loop;
end $$;

-- Chat: usa can_access_office (aceita uuid ou text via overload)
do $$
begin
  if to_regclass('public.chat_escritorio') is null then
    return;
  end if;

  alter table public.chat_escritorio enable row level security;

  drop policy if exists "chat_escritorio_select" on public.chat_escritorio;
  drop policy if exists chat_escritorio_select on public.chat_escritorio;
  create policy chat_escritorio_select on public.chat_escritorio
    for select to authenticated
    using (public.can_access_office(office_id::text));

  drop policy if exists "chat_escritorio_insert" on public.chat_escritorio;
  drop policy if exists chat_escritorio_insert on public.chat_escritorio;
  create policy chat_escritorio_insert on public.chat_escritorio
    for insert to authenticated
    with check (
      lawyer_id = auth.uid()
      and public.can_access_office(office_id::text)
    );

  drop policy if exists "chat_escritorio_delete" on public.chat_escritorio;
  drop policy if exists chat_escritorio_delete on public.chat_escritorio;
  create policy chat_escritorio_delete on public.chat_escritorio
    for delete to authenticated
    using (
      lawyer_id = auth.uid()
      or public.is_office_dono(office_id::text)
    );
end $$;

-- ---------------------------------------------------------------------------
-- 8) accept_office_invite: permite multi-membership (não apaga outros)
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
  v_role_nome text;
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

  if v_role_id is not null then
    select lower(nome) into v_role_nome from public.office_roles where id = v_role_id;
    if v_role_nome like '%ceo%' or v_role_nome like '%dono%' then
      v_role := 'dono';
    elsif v_role_nome like '%gestor%' then
      v_role := 'gestor';
    else
      v_role := 'advogado';
    end if;
  end if;

  -- Multi-escritório: NÃO remove outras memberships
  insert into public.office_members (office_id, lawyer_id, role, role_id)
  values (v_invite.office_id, v_uid, v_role, v_role_id)
  on conflict (office_id, lawyer_id) do update
    set role = excluded.role,
        role_id = excluded.role_id;

  update public.lawyers
     set office_id = v_invite.office_id,
         office_role = case when v_role in ('dono', 'gestor') then 'owner' else 'member' end
   where id = v_uid;

  update public.office_invites
     set used = true,
         status = 'aceito',
         accepted_at = now(),
         accepted_by = v_uid
   where id = v_invite.id;

  return jsonb_build_object(
    'ok', true,
    'office_id', v_invite.office_id,
    'role', v_role
  );
end;
$$;

revoke all on function public.accept_office_invite(text) from public, anon;
grant execute on function public.accept_office_invite(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 9) Seed de cargos ao criar sub-escritório (se ensure_office_default_roles existir)
-- ---------------------------------------------------------------------------
-- (chamado pelo app após insert; aqui só garantimos grants)

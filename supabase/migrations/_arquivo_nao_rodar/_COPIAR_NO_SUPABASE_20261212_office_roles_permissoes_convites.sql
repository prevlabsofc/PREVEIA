-- Cargos, permissões, team_name e convites aprimorados.
-- Idempotente: IF NOT EXISTS / DROP POLICY IF EXISTS / CREATE OR REPLACE.

-- ---------------------------------------------------------------------------
-- 1) offices.team_name
-- ---------------------------------------------------------------------------
alter table public.offices
  add column if not exists team_name text;

-- ---------------------------------------------------------------------------
-- 2) office_roles
-- ---------------------------------------------------------------------------
create table if not exists public.office_roles (
  id uuid primary key default gen_random_uuid(),
  office_id uuid not null references public.offices(id) on delete cascade,
  nome text not null,
  cor text not null default '#D4AF37',
  nivel int not null default 50,
  permissoes jsonb not null default '{}'::jsonb,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  constraint office_roles_nome_not_blank check (length(trim(nome)) > 0)
);

create unique index if not exists office_roles_office_system_nome_uidx
  on public.office_roles (office_id, lower(nome));

create index if not exists office_roles_office_id_idx
  on public.office_roles (office_id);

-- ---------------------------------------------------------------------------
-- 3) office_members.role_id
-- ---------------------------------------------------------------------------
alter table public.office_members
  add column if not exists role_id uuid references public.office_roles(id) on delete set null;

alter table public.office_members
  add column if not exists display_name text;

create index if not exists office_members_role_id_idx
  on public.office_members (role_id);

-- ---------------------------------------------------------------------------
-- 4) office_invites (cria se não existir + colunas novas)
-- ---------------------------------------------------------------------------
create table if not exists public.office_invites (
  id uuid primary key default gen_random_uuid(),
  office_id uuid not null references public.offices(id) on delete cascade,
  code text not null,
  created_by uuid references public.lawyers(id) on delete set null,
  used boolean not null default false,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists office_invites_code_uidx
  on public.office_invites (code);

alter table public.office_invites
  add column if not exists email text;

alter table public.office_invites
  add column if not exists role_id uuid references public.office_roles(id) on delete set null;

alter table public.office_invites
  add column if not exists expires_at timestamptz;

alter table public.office_invites
  add column if not exists status text;

alter table public.office_invites
  add column if not exists invite_type text;

alter table public.office_invites
  add column if not exists revoked_at timestamptz;

alter table public.office_invites
  add column if not exists accepted_at timestamptz;

alter table public.office_invites
  add column if not exists accepted_by uuid references public.lawyers(id) on delete set null;

-- Defaults / backfill de status
update public.office_invites
   set status = case
     when revoked_at is not null then 'revogado'
     when used = true then 'aceito'
     when expires_at is not null and expires_at < now() then 'expirado'
     else 'pendente'
   end
 where status is null;

update public.office_invites
   set invite_type = coalesce(invite_type, case when email is not null then 'email' else 'link' end)
 where invite_type is null;

alter table public.office_invites
  alter column status set default 'pendente';

alter table public.office_invites
  alter column invite_type set default 'link';

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'office_invites_status_check'
       and conrelid = 'public.office_invites'::regclass
  ) then
    alter table public.office_invites
      add constraint office_invites_status_check
      check (status in ('pendente', 'aceito', 'expirado', 'revogado'));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'office_invites_invite_type_check'
       and conrelid = 'public.office_invites'::regclass
  ) then
    alter table public.office_invites
      add constraint office_invites_invite_type_check
      check (invite_type in ('link', 'email'));
  end if;
end $$;

create index if not exists office_invites_office_id_idx
  on public.office_invites (office_id);

create index if not exists office_invites_status_idx
  on public.office_invites (office_id, status);

-- ---------------------------------------------------------------------------
-- 5) Permissões padrão (JSON) + seed de cargos por escritório
-- ---------------------------------------------------------------------------
create or replace function public.default_role_permissions(p_slug text)
returns jsonb
language sql
immutable
as $$
  select case p_slug
    when 'ceo' then jsonb_build_object(
      'edit_office', true,
      'invite_members', true,
      'create_assign_tasks', true,
      'view_all_tasks', true,
      'generate_petitions', true,
      'generate_contracts', true,
      'view_all_clients', true,
      'access_controladoria', true,
      'access_financeiro', true
    )
    when 'gestor' then jsonb_build_object(
      'edit_office', false,
      'invite_members', true,
      'create_assign_tasks', true,
      'view_all_tasks', true,
      'generate_petitions', true,
      'generate_contracts', true,
      'view_all_clients', true,
      'access_controladoria', true,
      'access_financeiro', false
    )
    when 'advogado' then jsonb_build_object(
      'edit_office', false,
      'invite_members', false,
      'create_assign_tasks', false,
      'view_all_tasks', false,
      'generate_petitions', true,
      'generate_contracts', true,
      'view_all_clients', false,
      'access_controladoria', false,
      'access_financeiro', false
    )
    when 'estagiario' then jsonb_build_object(
      'edit_office', false,
      'invite_members', false,
      'create_assign_tasks', false,
      'view_all_tasks', false,
      'generate_petitions', true,
      'generate_contracts', false,
      'view_all_clients', false,
      'access_controladoria', false,
      'access_financeiro', false
    )
    when 'assistente' then jsonb_build_object(
      'edit_office', false,
      'invite_members', false,
      'create_assign_tasks', false,
      'view_all_tasks', true,
      'generate_petitions', false,
      'generate_contracts', false,
      'view_all_clients', true,
      'access_controladoria', false,
      'access_financeiro', false
    )
    else '{}'::jsonb
  end;
$$;

create or replace function public.ensure_office_default_roles(p_office_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ceo_id uuid;
  v_adv_id uuid;
begin
  if p_office_id is null then
    return;
  end if;

  insert into public.office_roles (office_id, nome, cor, nivel, permissoes, is_system)
  select p_office_id, v.nome, v.cor, v.nivel, v.permissoes, v.is_system
    from (
      values
        ('CEO / Dono'::text, '#D4AF37'::text, 100, public.default_role_permissions('ceo'), true),
        ('Gestor', '#3B82F6', 80, public.default_role_permissions('gestor'), false),
        ('Advogado', '#10B981', 50, public.default_role_permissions('advogado'), false),
        ('Estagiário', '#8B5CF6', 20, public.default_role_permissions('estagiario'), false),
        ('Assistente', '#F59E0B', 30, public.default_role_permissions('assistente'), false)
    ) as v(nome, cor, nivel, permissoes, is_system)
   where not exists (
     select 1 from public.office_roles r
      where r.office_id = p_office_id
        and lower(r.nome) = lower(v.nome)
   );

  -- Garante CEO mesmo se o unique por nome falhar por variação de casing
  if not exists (
    select 1 from public.office_roles
     where office_id = p_office_id and is_system = true
  ) then
    insert into public.office_roles (office_id, nome, cor, nivel, permissoes, is_system)
    values (p_office_id, 'CEO / Dono', '#D4AF37', 100, public.default_role_permissions('ceo'), true);
  end if;

  select id into v_ceo_id
    from public.office_roles
   where office_id = p_office_id and is_system = true
   order by nivel desc
   limit 1;

  select id into v_adv_id
    from public.office_roles
   where office_id = p_office_id and lower(nome) = 'advogado'
   limit 1;

  if v_adv_id is null then
    select id into v_adv_id
      from public.office_roles
     where office_id = p_office_id and is_system = false
     order by nivel desc
     limit 1;
  end if;

  -- Dono → CEO
  update public.office_members om
     set role_id = v_ceo_id
   where om.office_id = p_office_id
     and om.role = 'dono'
     and (om.role_id is null or om.role_id <> v_ceo_id);

  -- Demais membros sem cargo → Advogado
  if v_adv_id is not null then
    update public.office_members om
       set role_id = v_adv_id
     where om.office_id = p_office_id
       and om.role <> 'dono'
       and om.role_id is null;
  end if;
end;
$$;

revoke all on function public.ensure_office_default_roles(uuid) from public, anon;
grant execute on function public.ensure_office_default_roles(uuid) to authenticated;

-- Trigger: ao criar escritório, seed de cargos
create or replace function public.trg_offices_seed_roles()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.ensure_office_default_roles(new.id);
  return new;
end;
$$;

drop trigger if exists offices_seed_roles on public.offices;
create trigger offices_seed_roles
  after insert on public.offices
  for each row
  execute function public.trg_offices_seed_roles();

-- Backfill para escritórios existentes
do $$
declare
  r record;
begin
  for r in select id from public.offices loop
    perform public.ensure_office_default_roles(r.id);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 6) Helpers de permissão (SECURITY DEFINER, sem recursão RLS)
-- ---------------------------------------------------------------------------
create or replace function public.user_office_permissions(p_office_id uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(r.permissoes, '{}'::jsonb)
    from public.office_members om
    left join public.office_roles r on r.id = om.role_id
   where om.lawyer_id = auth.uid()
     and om.office_id = coalesce(p_office_id, (
       select l.office_id from public.lawyers l where l.id = auth.uid()
     ))
   limit 1;
$$;

create or replace function public.user_has_office_permission(
  p_permission text,
  p_office_id uuid default null
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_office uuid;
  v_override boolean;
  v_role_perm boolean;
begin
  v_office := coalesce(
    p_office_id,
    (select l.office_id from public.lawyers l where l.id = auth.uid())
  );
  if v_office is null then
    return false;
  end if;

  if public.is_office_dono(v_office) then
    return true;
  end if;

  -- Override individual > permissão do cargo
  select mpo.valor into v_override
    from public.member_permission_overrides mpo
   where mpo.office_id = v_office
     and mpo.user_id = auth.uid()
     and mpo.permissao = p_permission
   limit 1;

  if found then
    return coalesce(v_override, false);
  end if;

  v_role_perm := coalesce(
    (public.user_office_permissions(v_office) ->> p_permission)::boolean,
    false
  );
  return v_role_perm;
end;
$$;

revoke all on function public.user_office_permissions(uuid) from public, anon;
revoke all on function public.user_has_office_permission(text, uuid) from public, anon;
grant execute on function public.user_office_permissions(uuid) to authenticated;
grant execute on function public.user_has_office_permission(text, uuid) to authenticated;

-- Protege cargo de sistema: não apagar / não zerar permissões do CEO
create or replace function public.trg_office_roles_protect_system()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    if old.is_system then
      raise exception 'Cargo de sistema (CEO / Dono) não pode ser removido';
    end if;
    return old;
  end if;

  if old.is_system then
    new.is_system := true;
    new.nivel := greatest(coalesce(new.nivel, 100), 100);
    -- Mantém todas as permissões do CEO como true
    new.permissoes := public.default_role_permissions('ceo');
  end if;
  return new;
end;
$$;

drop trigger if exists office_roles_protect_system on public.office_roles;
create trigger office_roles_protect_system
  before update or delete on public.office_roles
  for each row
  execute function public.trg_office_roles_protect_system();

-- ---------------------------------------------------------------------------
-- 7) RLS
-- ---------------------------------------------------------------------------
alter table public.office_roles enable row level security;
alter table public.office_invites enable row level security;

-- office_roles
drop policy if exists office_roles_select on public.office_roles;
create policy office_roles_select on public.office_roles
  for select to authenticated
  using (public.is_office_member(office_id));

drop policy if exists office_roles_insert on public.office_roles;
create policy office_roles_insert on public.office_roles
  for insert to authenticated
  with check (public.is_office_dono(office_id));

drop policy if exists office_roles_update on public.office_roles;
create policy office_roles_update on public.office_roles
  for update to authenticated
  using (public.is_office_dono(office_id))
  with check (public.is_office_dono(office_id));

drop policy if exists office_roles_delete on public.office_roles;
create policy office_roles_delete on public.office_roles
  for delete to authenticated
  using (public.is_office_dono(office_id) and is_system = false);

-- offices update: dono OU quem tem edit_office
drop policy if exists offices_update on public.offices;
create policy offices_update on public.offices
  for update to authenticated
  using (
    public.is_office_dono(id)
    or public.user_has_office_permission('edit_office', id)
  )
  with check (
    public.is_office_dono(id)
    or public.user_has_office_permission('edit_office', id)
  );

-- office_invites
drop policy if exists office_invites_select on public.office_invites;
create policy office_invites_select on public.office_invites
  for select to authenticated
  using (
    public.is_office_dono(office_id)
    or public.user_has_office_permission('invite_members', office_id)
  );

drop policy if exists office_invites_insert on public.office_invites;
create policy office_invites_insert on public.office_invites
  for insert to authenticated
  with check (
    public.is_office_dono(office_id)
    or public.user_has_office_permission('invite_members', office_id)
  );

drop policy if exists office_invites_update on public.office_invites;
create policy office_invites_update on public.office_invites
  for update to authenticated
  using (
    public.is_office_dono(office_id)
    or public.user_has_office_permission('invite_members', office_id)
  )
  with check (
    public.is_office_dono(office_id)
    or public.user_has_office_permission('invite_members', office_id)
  );

drop policy if exists office_invites_delete on public.office_invites;
create policy office_invites_delete on public.office_invites
  for delete to authenticated
  using (
    public.is_office_dono(office_id)
    or public.user_has_office_permission('invite_members', office_id)
  );

-- Grants Data API
grant select, insert, update, delete on public.office_roles to authenticated;
grant select, insert, update, delete on public.office_invites to authenticated;

-- ---------------------------------------------------------------------------
-- 8) Aceitar convite (marca status + atribui role_id)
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

  -- Remove memberships anteriores
  delete from public.office_members where lawyer_id = v_uid;

  insert into public.office_members (office_id, lawyer_id, role, role_id)
  values (v_invite.office_id, v_uid, v_role, v_role_id)
  on conflict (office_id, lawyer_id) do update
    set role = excluded.role,
        role_id = excluded.role_id;

  update public.lawyers
     set office_id = v_invite.office_id,
         office_role = 'member'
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
    'role_id', v_role_id
  );
end;
$$;

revoke all on function public.accept_office_invite(text) from public, anon;
grant execute on function public.accept_office_invite(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 9) member_permission_overrides (override individual > cargo)
-- ---------------------------------------------------------------------------
create table if not exists public.member_permission_overrides (
  office_id uuid not null references public.offices(id) on delete cascade,
  user_id uuid not null references public.lawyers(id) on delete cascade,
  permissao text not null,
  valor boolean not null,
  created_at timestamptz not null default now(),
  primary key (office_id, user_id, permissao),
  constraint member_permission_overrides_permissao_check check (
    permissao in (
      'edit_office',
      'invite_members',
      'create_assign_tasks',
      'view_all_tasks',
      'generate_petitions',
      'generate_contracts',
      'view_all_clients',
      'access_controladoria',
      'access_financeiro'
    )
  )
);

create index if not exists member_permission_overrides_user_idx
  on public.member_permission_overrides (user_id, office_id);

alter table public.member_permission_overrides enable row level security;

drop policy if exists mpo_select on public.member_permission_overrides;
create policy mpo_select on public.member_permission_overrides
  for select to authenticated
  using (
    public.is_office_member(office_id)
    and (
      user_id = auth.uid()
      or public.is_office_dono(office_id)
    )
  );

drop policy if exists mpo_insert on public.member_permission_overrides;
create policy mpo_insert on public.member_permission_overrides
  for insert to authenticated
  with check (public.is_office_dono(office_id));

drop policy if exists mpo_update on public.member_permission_overrides;
create policy mpo_update on public.member_permission_overrides
  for update to authenticated
  using (public.is_office_dono(office_id))
  with check (public.is_office_dono(office_id));

drop policy if exists mpo_delete on public.member_permission_overrides;
create policy mpo_delete on public.member_permission_overrides
  for delete to authenticated
  using (public.is_office_dono(office_id));

grant select, insert, update, delete on public.member_permission_overrides to authenticated;

-- Backfill display_name: quando lawyers.name == nome do escritório, limpa
-- (a UI cai no e-mail / nome pessoal). Caso contrário, copia o nome pessoal.
-- Nota: não usar LEFT JOIN ... ON om.x no FROM do UPDATE (Postgres 42P01).
update public.office_members om
   set display_name = nullif(trim(l.name), '')
  from public.lawyers l
 where om.lawyer_id = l.id
   and om.display_name is null
   and nullif(trim(l.name), '') is not null
   and lower(trim(l.name)) is distinct from lower(trim(coalesce(
         (select o.nome from public.offices o where o.id = om.office_id),
         ''
       )))
   and lower(trim(l.name)) is distinct from lower(trim(coalesce(l.office_name, '')));

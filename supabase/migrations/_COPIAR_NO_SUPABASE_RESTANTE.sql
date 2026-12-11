-- Pacote completo CORRIGIDO (idempotente). Rode INTEIRO de uma vez.


-- ##### 20261210_subsecoes_judiciarias_trf1.sql #####

-- Subseções judiciárias (JEF) — catálogo para auto-preenchimento e select.
-- Seed inicial: sedes do TRF1 + vínculos confirmados (ex.: Lago da Pedra/MA → Bacabal).
-- Municípios não mapeados: o formulário permite digitação manual sem travar a geração.

create table if not exists public.subsecoes_judiciarias (
  id bigserial primary key,
  uf char(2) not null,
  municipio_ibge text null,
  municipio text not null,
  subsecao text not null,
  trf text not null default 'TRF1',
  created_at timestamptz not null default now(),
  constraint subsecoes_judiciarias_uf_check check (char_length(trim(uf)) = 2),
  constraint subsecoes_judiciarias_municipio_uf_unique unique (uf, municipio)
);

comment on table public.subsecoes_judiciarias is
  'Mapeamento município → subseção judiciária (JEF). Fonte: TRF1 e revisões do produto.';

comment on column public.subsecoes_judiciarias.municipio_ibge is
  'Código IBGE do município (opcional).';

comment on column public.subsecoes_judiciarias.subsecao is
  'Cidade-sede da subseção (sem /UF).';

create index if not exists subsecoes_judiciarias_uf_idx
  on public.subsecoes_judiciarias (uf);

create index if not exists subsecoes_judiciarias_trf_idx
  on public.subsecoes_judiciarias (trf);

alter table public.subsecoes_judiciarias enable row level security;

drop policy if exists "subsecoes_judiciarias_select_authenticated"
  on public.subsecoes_judiciarias;
create policy "subsecoes_judiciarias_select_authenticated"
  on public.subsecoes_judiciarias
  for select
  to authenticated
  using (true);

insert into public.subsecoes_judiciarias (uf, municipio_ibge, municipio, subsecao, trf)
values
  ('AC', NULL, 'Rio Branco', 'Rio Branco', 'TRF1'),
  ('AC', NULL, 'Cruzeiro do Sul', 'Cruzeiro do Sul', 'TRF1'),
  ('AM', NULL, 'Manaus', 'Manaus', 'TRF1'),
  ('AM', NULL, 'Tabatinga', 'Tabatinga', 'TRF1'),
  ('AP', NULL, 'Macapá', 'Macapá', 'TRF1'),
  ('BA', NULL, 'Salvador', 'Salvador', 'TRF1'),
  ('BA', NULL, 'Feira de Santana', 'Feira de Santana', 'TRF1'),
  ('BA', NULL, 'Ilhéus', 'Ilhéus', 'TRF1'),
  ('BA', NULL, 'Vitória da Conquista', 'Vitória da Conquista', 'TRF1'),
  ('BA', NULL, 'Barreiras', 'Barreiras', 'TRF1'),
  ('BA', NULL, 'Juazeiro', 'Juazeiro', 'TRF1'),
  ('BA', NULL, 'Eunápolis', 'Eunápolis', 'TRF1'),
  ('BA', NULL, 'Guanambi', 'Guanambi', 'TRF1'),
  ('BA', NULL, 'Itabuna', 'Itabuna', 'TRF1'),
  ('BA', NULL, 'Jequié', 'Jequié', 'TRF1'),
  ('DF', NULL, 'Brasília', 'Brasília', 'TRF1'),
  ('GO', NULL, 'Goiânia', 'Goiânia', 'TRF1'),
  ('GO', NULL, 'Anápolis', 'Anápolis', 'TRF1'),
  ('GO', NULL, 'Rio Verde', 'Rio Verde', 'TRF1'),
  ('GO', NULL, 'Luziânia', 'Luziânia', 'TRF1'),
  ('GO', NULL, 'Itumbiara', 'Itumbiara', 'TRF1'),
  ('MA', NULL, 'São Luís', 'São Luís', 'TRF1'),
  ('MA', NULL, 'Imperatriz', 'Imperatriz', 'TRF1'),
  ('MA', NULL, 'Caxias', 'Caxias', 'TRF1'),
  ('MA', NULL, 'Bacabal', 'Bacabal', 'TRF1'),
  ('MA', NULL, 'Balsas', 'Balsas', 'TRF1'),
  ('MA', NULL, 'Pinheiro', 'Pinheiro', 'TRF1'),
  ('MA', NULL, 'Santa Inês', 'Santa Inês', 'TRF1'),
  ('MA', NULL, 'Chapadinha', 'Chapadinha', 'TRF1'),
  ('MA', NULL, 'Presidente Dutra', 'Presidente Dutra', 'TRF1'),
  ('MT', NULL, 'Cuiabá', 'Cuiabá', 'TRF1'),
  ('MT', NULL, 'Rondonópolis', 'Rondonópolis', 'TRF1'),
  ('MT', NULL, 'Sinop', 'Sinop', 'TRF1'),
  ('MT', NULL, 'Cáceres', 'Cáceres', 'TRF1'),
  ('MT', NULL, 'Barra do Garças', 'Barra do Garças', 'TRF1'),
  ('PA', NULL, 'Belém', 'Belém', 'TRF1'),
  ('PA', NULL, 'Santarém', 'Santarém', 'TRF1'),
  ('PA', NULL, 'Marabá', 'Marabá', 'TRF1'),
  ('PA', NULL, 'Castanhal', 'Castanhal', 'TRF1'),
  ('PA', NULL, 'Altamira', 'Altamira', 'TRF1'),
  ('PA', NULL, 'Redenção', 'Redenção', 'TRF1'),
  ('PA', NULL, 'Paragominas', 'Paragominas', 'TRF1'),
  ('PA', NULL, 'Itaituba', 'Itaituba', 'TRF1'),
  ('PI', NULL, 'Teresina', 'Teresina', 'TRF1'),
  ('PI', NULL, 'Parnaíba', 'Parnaíba', 'TRF1'),
  ('PI', NULL, 'Picos', 'Picos', 'TRF1'),
  ('PI', NULL, 'Floriano', 'Floriano', 'TRF1'),
  ('RO', NULL, 'Porto Velho', 'Porto Velho', 'TRF1'),
  ('RO', NULL, 'Ji-Paraná', 'Ji-Paraná', 'TRF1'),
  ('RO', NULL, 'Vilhena', 'Vilhena', 'TRF1'),
  ('RO', NULL, 'Cacoal', 'Cacoal', 'TRF1'),
  ('RR', NULL, 'Boa Vista', 'Boa Vista', 'TRF1'),
  ('TO', NULL, 'Palmas', 'Palmas', 'TRF1'),
  ('TO', NULL, 'Araguaína', 'Araguaína', 'TRF1'),
  ('TO', NULL, 'Gurupi', 'Gurupi', 'TRF1'),
  ('MA', NULL, 'Lago da Pedra', 'Bacabal', 'TRF1')
on conflict (uf, municipio) do update
set
  subsecao = excluded.subsecao,
  trf = excluded.trf,
  municipio_ibge = coalesce(excluded.municipio_ibge, public.subsecoes_judiciarias.municipio_ibge);



-- ##### 20261212_office_roles_permissoes_convites.sql #####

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



-- ##### 20261214_office_invite_link_ttl.sql #####

-- TTL de convites por LINK: 10 minutos.
-- Convites por EMAIL: sem expires_at (válidos até aceite ou revogação).

-- ---------------------------------------------------------------------------
-- 1) Trigger: ao inserir, aplica regra por invite_type
-- ---------------------------------------------------------------------------
create or replace function public.trg_office_invites_apply_ttl()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- Normaliza tipo a partir do e-mail quando omitido
  if new.invite_type is null or btrim(new.invite_type) = '' then
    new.invite_type := case when new.email is not null and btrim(new.email) <> '' then 'email' else 'link' end;
  end if;

  if new.invite_type = 'link' then
    -- Sempre 10 minutos a partir da criação (ou do momento do insert)
    new.expires_at := coalesce(new.created_at, now()) + interval '10 minutes';
  elsif new.invite_type = 'email' then
    -- E-mail: sem TTL de link; vale até aceito/revogado
    new.expires_at := null;
  end if;

  if new.status is null or btrim(new.status) = '' then
    new.status := 'pendente';
  end if;

  return new;
end;
$$;

drop trigger if exists office_invites_apply_ttl on public.office_invites;
create trigger office_invites_apply_ttl
  before insert on public.office_invites
  for each row
  execute function public.trg_office_invites_apply_ttl();

revoke all on function public.trg_office_invites_apply_ttl() from public, anon;

-- ---------------------------------------------------------------------------
-- 2) Backfill: links pendentes sem expires_at → created_at + 10 min
-- ---------------------------------------------------------------------------
update public.office_invites
   set expires_at = created_at + interval '10 minutes'
 where coalesce(invite_type, case when email is not null then 'email' else 'link' end) = 'link'
   and expires_at is null
   and coalesce(used, false) = false
   and coalesce(status, 'pendente') = 'pendente'
   and revoked_at is null;

update public.office_invites
   set status = 'expirado'
 where coalesce(invite_type, case when email is not null then 'email' else 'link' end) = 'link'
   and expires_at is not null
   and expires_at < now()
   and coalesce(used, false) = false
   and coalesce(status, 'pendente') = 'pendente'
   and revoked_at is null;

-- E-mails: remove TTL residual (passam a valer até aceite/revogação)
update public.office_invites
   set expires_at = null
 where coalesce(invite_type, case when email is not null then 'email' else 'link' end) = 'email'
   and expires_at is not null
   and coalesce(used, false) = false
   and coalesce(status, 'pendente') = 'pendente'
   and revoked_at is null;



-- ##### 20261214_sub_escritorios.sql #####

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



-- ##### 20261210_chat_v2.sql #####

-- ============================================================================
-- Marple — Chat Interno v2
-- Conversas privadas (1×1), grupos e canal Geral por escritório.
-- Inclui: leitura não lida (chat_reads), Realtime, RLS, triggers de notificação
-- e migração dos dados legados de chat_escritorio → canal Geral.
-- ============================================================================

-- ============================================================================
-- 1. TABELAS
-- ============================================================================

-- Conversas (private | group | general)
create table if not exists public.chat_conversations (
  id                   uuid primary key default gen_random_uuid(),
  office_id            uuid not null,
  type                 text not null check (type in ('private', 'group', 'general')),
  name                 text,          -- para group e general
  created_by           uuid references public.lawyers(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  last_message_content text,          -- desnormalizado para listagem rápida
  last_message_sender  text,
  last_message_at      timestamptz
);

-- Membros de cada conversa
create table if not exists public.chat_conversation_members (
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  user_id         uuid not null references public.lawyers(id) on delete cascade,
  joined_at       timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

-- Mensagens (substitui o papel de chat_escritorio para conversas tipadas)
create table if not exists public.chat_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  sender_id       uuid not null references public.lawyers(id) on delete cascade,
  sender_name     text,
  content         text not null,
  created_at      timestamptz not null default now()
);

-- Controle de leitura por usuário por conversa
create table if not exists public.chat_reads (
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  user_id         uuid not null references public.lawyers(id) on delete cascade,
  last_read_at    timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

-- ============================================================================
-- 2. ÍNDICES
-- ============================================================================

create index if not exists chat_conversations_office_updated_idx
  on public.chat_conversations (office_id, updated_at desc);

create index if not exists chat_members_user_idx
  on public.chat_conversation_members (user_id);

create index if not exists chat_messages_conv_created_idx
  on public.chat_messages (conversation_id, created_at);

create index if not exists chat_reads_user_idx
  on public.chat_reads (user_id);

-- ============================================================================
-- 3. FUNÇÕES AUXILIARES
-- ============================================================================

-- Verifica se o usuário autenticado é membro da conversa.
-- SECURITY DEFINER para ser usada em políticas RLS.
create or replace function public.sou_membro_conversa(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.chat_conversation_members
    where conversation_id = p_conversation_id
      and user_id = (select auth.uid())
  );
$$;

-- Verifica se o usuário pode criar grupos (cargo com acesso_total = true).
create or replace function public.pode_criar_grupo()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select c.acesso_total
       from public.lawyers l
       join public.cargos c on c.cargo = l.cargo
      where l.id = (select auth.uid())),
    -- fallback: owner sem cargo configurado também pode criar grupos
    (select (office_role = 'owner')
       from public.lawyers
      where id = (select auth.uid())),
    false
  );
$$;

-- Contagem total de mensagens não lidas para o usuário autenticado.
create or replace function public.chat_unread_total()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select count(msg.id)::integer
       from public.chat_messages msg
       join public.chat_conversation_members cm
         on cm.conversation_id = msg.conversation_id
        and cm.user_id = (select auth.uid())
       left join public.chat_reads cr
         on cr.conversation_id = msg.conversation_id
        and cr.user_id = (select auth.uid())
      where msg.sender_id <> (select auth.uid())
        and msg.created_at > coalesce(cr.last_read_at, '1970-01-01'::timestamptz)
    ),
    0
  );
$$;

-- Contagem de não lidas por conversa para o usuário autenticado.
create or replace function public.chat_unread_per_conv()
returns table (conversation_id uuid, unread_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select msg.conversation_id, count(msg.id) as unread_count
    from public.chat_messages msg
    join public.chat_conversation_members cm
      on cm.conversation_id = msg.conversation_id
     and cm.user_id = (select auth.uid())
    left join public.chat_reads cr
      on cr.conversation_id = msg.conversation_id
     and cr.user_id = (select auth.uid())
   where msg.sender_id <> (select auth.uid())
     and msg.created_at > coalesce(cr.last_read_at, '1970-01-01'::timestamptz)
   group by msg.conversation_id;
$$;

-- ============================================================================
-- 4. RLS
-- ============================================================================

alter table public.chat_conversations enable row level security;
alter table public.chat_conversation_members enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_reads enable row level security;

-- Grants básicos
grant select, insert on public.chat_conversations          to authenticated;
grant select, insert, delete on public.chat_conversation_members to authenticated;
grant select, insert on public.chat_messages               to authenticated;
grant select, insert, update on public.chat_reads          to authenticated;

-- ----- chat_conversations -----
drop policy if exists "chat_conv_select" on public.chat_conversations;
create policy "chat_conv_select" on public.chat_conversations
  for select to authenticated
  using (public.sou_membro_conversa(id));

drop policy if exists "chat_conv_insert" on public.chat_conversations;
create policy "chat_conv_insert" on public.chat_conversations
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (
      (type = 'private' and office_id = public.current_office_id())
      or (type = 'group'  and office_id = public.current_office_id() and public.pode_criar_grupo())
      -- type = 'general' só via seed/migration (security definer)
    )
  );

-- ----- chat_conversation_members -----
drop policy if exists "chat_members_select" on public.chat_conversation_members;
create policy "chat_members_select" on public.chat_conversation_members
  for select to authenticated
  using (public.sou_membro_conversa(conversation_id));

drop policy if exists "chat_members_insert" on public.chat_conversation_members;
create policy "chat_members_insert" on public.chat_conversation_members
  for insert to authenticated
  with check (
    -- criador da conversa pode adicionar membros (bootstrap)
    exists (
      select 1 from public.chat_conversations c
      where c.id = conversation_id
        and c.office_id = public.current_office_id()
        and (
          c.created_by = (select auth.uid())
          or public.sou_membro_conversa(conversation_id)
        )
    )
    -- o membro adicionado deve ser do mesmo escritório
    and exists (
      select 1 from public.lawyers l
      where l.id = user_id
        and l.office_id = public.current_office_id()
    )
  );

drop policy if exists "chat_members_delete" on public.chat_conversation_members;
create policy "chat_members_delete" on public.chat_conversation_members
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ----- chat_messages -----
drop policy if exists "chat_messages_select" on public.chat_messages;
create policy "chat_messages_select" on public.chat_messages
  for select to authenticated
  using (public.sou_membro_conversa(conversation_id));

drop policy if exists "chat_messages_insert" on public.chat_messages;
create policy "chat_messages_insert" on public.chat_messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.sou_membro_conversa(conversation_id)
  );

-- ----- chat_reads -----
drop policy if exists "chat_reads_select" on public.chat_reads;
create policy "chat_reads_select" on public.chat_reads
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "chat_reads_insert" on public.chat_reads;
create policy "chat_reads_insert" on public.chat_reads
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "chat_reads_update" on public.chat_reads;
create policy "chat_reads_update" on public.chat_reads
  for update to authenticated
  using  (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ============================================================================
-- 5. TRIGGER: atualizar conversa ao chegar nova mensagem (desnormalização)
-- ============================================================================

create or replace function public.chat_update_conversation_ts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.chat_conversations
     set updated_at           = now(),
         last_message_content = left(new.content, 100),
         last_message_sender  = new.sender_name,
         last_message_at      = new.created_at
   where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists chat_msg_update_ts on public.chat_messages;
create trigger chat_msg_update_ts
  after insert on public.chat_messages
  for each row execute function public.chat_update_conversation_ts();

-- ============================================================================
-- 6. TRIGGER: notificação no sininho para membros não-remetentes
-- ============================================================================

create or replace function public.chat_notify_members()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sender_name text;
  v_member_id   uuid;
begin
  if to_regclass('public.notifications') is null then
    return new;
  end if;

  v_sender_name := coalesce(new.sender_name, 'Membro da equipe');

  for v_member_id in
    select user_id
      from public.chat_conversation_members
     where conversation_id = new.conversation_id
       and user_id <> new.sender_id
  loop
    insert into public.notifications (lawyer_id, title, type, link)
    values (
      v_member_id,
      v_sender_name || ': ' || left(new.content, 60),
      'chat_message',
      '/chat'
    );
  end loop;

  return new;
end;
$$;

drop trigger if exists chat_msg_notify on public.chat_messages;
create trigger chat_msg_notify
  after insert on public.chat_messages
  for each row execute function public.chat_notify_members();

-- ============================================================================
-- 7. TRIGGER: adicionar novo membro ao canal GERAL ao entrar no escritório
-- ============================================================================

create or replace function public.chat_add_to_geral()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_geral_id uuid;
begin
  -- Só age quando office_id é preenchido (INSERT ou UPDATE com office_id)
  if new.office_id is null then
    return new;
  end if;

  -- Se foi UPDATE e office_id não mudou, não repete
  if tg_op = 'UPDATE' and old.office_id is not distinct from new.office_id then
    return new;
  end if;

  select id into v_geral_id
    from public.chat_conversations
   where office_id = new.office_id
     and type = 'general'
   limit 1;

  if v_geral_id is not null then
    insert into public.chat_conversation_members (conversation_id, user_id)
    values (v_geral_id, new.id)
    on conflict do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists chat_lawyer_join_geral on public.lawyers;
create trigger chat_lawyer_join_geral
  after insert or update of office_id on public.lawyers
  for each row execute function public.chat_add_to_geral();

-- ============================================================================
-- 8. REALTIME
-- ============================================================================

alter table public.chat_conversations          replica identity full;
alter table public.chat_conversation_members   replica identity full;
alter table public.chat_messages               replica identity full;
alter table public.chat_reads                  replica identity full;

do $$
begin
  if not exists (select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_conversations') then
    alter publication supabase_realtime add table public.chat_conversations;
  end if;
  if not exists (select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_conversation_members') then
    alter publication supabase_realtime add table public.chat_conversation_members;
  end if;
  if not exists (select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages') then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
  if not exists (select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_reads') then
    alter publication supabase_realtime add table public.chat_reads;
  end if;
end
$$;

-- ============================================================================
-- 9. SEED: canal GERAL para escritórios existentes + migração legado
-- ============================================================================

do $$
declare
  v_office_id  uuid;
  v_conv_id    uuid;
  v_owner_id   uuid;
begin
  for v_office_id in
    select distinct office_id from public.lawyers where office_id is not null
  loop
    -- Pula se já existe canal geral para este escritório
    if exists (
      select 1 from public.chat_conversations
       where office_id = v_office_id and type = 'general'
    ) then
      continue;
    end if;

    -- Dono do escritório como criador
    select id into v_owner_id
      from public.lawyers
     where office_id = v_office_id and office_role = 'owner'
     limit 1;

    -- Criar canal geral
    insert into public.chat_conversations (office_id, type, name, created_by)
    values (v_office_id, 'general', 'Geral', v_owner_id)
    returning id into v_conv_id;

    -- Adicionar todos os membros atuais do escritório
    insert into public.chat_conversation_members (conversation_id, user_id)
    select v_conv_id, l.id
      from public.lawyers l
     where l.office_id = v_office_id
    on conflict do nothing;
  end loop;
end $$;

-- Migrar mensagens legadas (chat_escritorio → canal Geral correspondente).
-- Desativa triggers durante o backfill para não criar notificações antigas.
do $$
begin
  if to_regclass('public.chat_escritorio') is null then
    return;
  end if;

  alter table public.chat_messages disable trigger chat_msg_notify;
  alter table public.chat_messages disable trigger chat_msg_update_ts;

  insert into public.chat_messages (conversation_id, sender_id, sender_name, content, created_at)
  select
    conv.id,
    ce.lawyer_id,
    ce.lawyer_name,
    ce.mensagem,
    ce.created_at
  from public.chat_escritorio ce
  join public.chat_conversations conv
    on conv.office_id = ce.office_id and conv.type = 'general'
  where ce.mensagem is not null
    -- evita duplicatas se a migration já foi rodada antes
    and not exists (
      select 1 from public.chat_messages m
       where m.conversation_id = conv.id
         and m.sender_id       = ce.lawyer_id
         and m.created_at      = ce.created_at
         and m.content         = ce.mensagem
    )
  on conflict do nothing;

  alter table public.chat_messages enable trigger chat_msg_notify;
  alter table public.chat_messages enable trigger chat_msg_update_ts;

  -- Atualizar metadados desnormalizados nas conversas gerais após backfill
  update public.chat_conversations c
     set updated_at           = coalesce(
                                  (select max(m.created_at) from public.chat_messages m where m.conversation_id = c.id),
                                  c.created_at),
         last_message_at      = (select max(m.created_at) from public.chat_messages m where m.conversation_id = c.id),
         last_message_content = (select left(m.content, 100) from public.chat_messages m where m.conversation_id = c.id order by m.created_at desc limit 1),
         last_message_sender  = (select m.sender_name from public.chat_messages m where m.conversation_id = c.id order by m.created_at desc limit 1)
   where c.type = 'general';
end $$;

-- ============================================================================
-- 10. PRIVILEGES
-- ============================================================================

revoke execute on function public.sou_membro_conversa(uuid) from public, anon;
revoke execute on function public.pode_criar_grupo()        from public, anon;
revoke execute on function public.chat_unread_total()       from public, anon;
revoke execute on function public.chat_unread_per_conv()    from public, anon;

grant execute on function public.sou_membro_conversa(uuid) to authenticated;
grant execute on function public.pode_criar_grupo()        to authenticated;
grant execute on function public.chat_unread_total()       to authenticated;
grant execute on function public.chat_unread_per_conv()    to authenticated;



-- ##### 20261213_tasks.sql #####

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



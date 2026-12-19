-- Marple — Escritório institucional (offices + office_members)
-- Migra o modelo legado (office_id = id do dono em lawyers) para tabela própria.

-- ---------------------------------------------------------------------------
-- 1) Tabelas
-- ---------------------------------------------------------------------------
create table if not exists public.offices (
  id uuid primary key default gen_random_uuid(),
  nome text not null default '',
  cnpj text,
  oab_sociedade text,
  logo_url text,
  cep text,
  logradouro text,
  numero text,
  complemento text,
  bairro text,
  cidade text,
  uf text,
  email_intimacao text,
  email_comercial text,
  telefone text,
  created_at timestamptz not null default now(),
  owner_id uuid not null references public.lawyers(id) on delete restrict
);

create index if not exists offices_owner_id_idx on public.offices (owner_id);
create index if not exists offices_cnpj_idx on public.offices (cnpj) where cnpj is not null;

create table if not exists public.office_members (
  office_id uuid not null references public.offices(id) on delete cascade,
  lawyer_id uuid not null references public.lawyers(id) on delete cascade,
  role text not null check (role = any (array['dono'::text, 'advogado'::text])),
  created_at timestamptz not null default now(),
  primary key (office_id, lawyer_id)
);

create index if not exists office_members_lawyer_id_idx on public.office_members (lawyer_id);
create unique index if not exists office_members_one_dono_per_office_idx
  on public.office_members (office_id)
  where role = 'dono';

-- Coluna office_id em lawyers (já existe na maioria das bases).
alter table public.lawyers
  add column if not exists office_id uuid;

-- ---------------------------------------------------------------------------
-- 2) Migração de dados
--    Legado: office_id apontava para o UUID do advogado dono.
--    Novo: office_id aponta para public.offices.id.
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
  v_new_office uuid;
  v_old_owner uuid;
  v_nome text;
begin
  -- Mapa temporário: office_id legado (id do dono) → novo offices.id
  create temporary table if not exists _office_map (
    old_owner_id uuid primary key,
    new_office_id uuid not null
  ) on commit drop;

  -- Cria um escritório para cada dono / solo (office_role = owner OU office_id = id OU sem office).
  for r in
    select l.*
      from public.lawyers l
     where coalesce(l.office_role, 'owner') = 'owner'
        or l.office_id is null
        or l.office_id = l.id
     order by l.created_at nulls last, l.id
  loop
    -- Evita duplicar se o "dono" já foi coberto como owner de um grupo
    -- cujo office_id legado é outro (membro promovido). Só cria se ainda
    -- não há mapeamento para o office_id legado deste registro.
    v_old_owner := coalesce(
      case when r.office_id is not null and r.office_id <> r.id then null else r.id end,
      r.id
    );

    -- Dono real do grupo legado: se office_id = próprio id (ou null), ele é o âncora.
    if r.office_id is not null and r.office_id <> r.id and coalesce(r.office_role, '') <> 'owner' then
      continue;
    end if;

    -- Se já existe office mapeado para este dono, pula.
    if exists (select 1 from _office_map m where m.old_owner_id = r.id) then
      continue;
    end if;

    -- Se já é membro de um office novo (reexecução), pula.
    if exists (select 1 from public.office_members om where om.lawyer_id = r.id) then
      continue;
    end if;

    v_nome := nullif(trim(coalesce(r.office_name, '')), '');
    if v_nome is null then
      v_nome := nullif(trim(coalesce(r.name, '')), '');
    end if;
    if v_nome is null then
      v_nome := 'Escritório';
    end if;

    insert into public.offices (
      nome, logo_url, cep, cidade, uf,
      email_intimacao, email_comercial, telefone,
      logradouro, owner_id
    ) values (
      v_nome,
      r.logo_url,
      r.cep,
      coalesce(r.cidade, r.city),
      coalesce(r.estado, r.oab_uf),
      r.email,
      r.email,
      coalesce(r.phone, r.whatsapp),
      r.endereco,
      r.id
    )
    returning id into v_new_office;

    insert into _office_map (old_owner_id, new_office_id)
    values (r.id, v_new_office)
    on conflict (old_owner_id) do nothing;

    insert into public.office_members (office_id, lawyer_id, role)
    values (v_new_office, r.id, 'dono')
    on conflict do nothing;

    update public.lawyers
       set office_id = v_new_office,
           office_role = 'owner'
     where id = r.id;
  end loop;

  -- Membros: remapeia office_id legado → novo e cria membership.
  for r in
    select l.*
      from public.lawyers l
     where coalesce(l.office_role, '') = 'member'
        or (
          l.office_id is not null
          and l.office_id <> l.id
          and not exists (select 1 from public.office_members om where om.lawyer_id = l.id)
        )
  loop
    select m.new_office_id into v_new_office
      from _office_map m
     where m.old_owner_id = r.office_id;

    -- Fallback: se o office_id legado já for um offices.id (reexecução parcial)
    if v_new_office is null then
      select o.id into v_new_office from public.offices o where o.id = r.office_id;
    end if;

    -- Fallback: escritório do dono referenciado
    if v_new_office is null then
      select om.office_id into v_new_office
        from public.office_members om
       where om.lawyer_id = r.office_id and om.role = 'dono'
       limit 1;
    end if;

    if v_new_office is null then
      -- Cria escritório órfão a partir do membro (não deveria acontecer)
      v_nome := nullif(trim(coalesce(r.office_name, r.name, '')), '');
      if v_nome is null then v_nome := 'Escritório'; end if;
      insert into public.offices (nome, logo_url, email_intimacao, email_comercial, telefone, owner_id)
      values (v_nome, r.logo_url, r.email, r.email, coalesce(r.phone, r.whatsapp), r.id)
      returning id into v_new_office;
      insert into public.office_members (office_id, lawyer_id, role)
      values (v_new_office, r.id, 'dono')
      on conflict do nothing;
      update public.lawyers set office_id = v_new_office, office_role = 'owner' where id = r.id;
      continue;
    end if;

    insert into public.office_members (office_id, lawyer_id, role)
    values (v_new_office, r.id, 'advogado')
    on conflict do nothing;

    update public.lawyers
       set office_id = v_new_office,
           office_role = 'member'
     where id = r.id;
  end loop;

  -- Advogados sem office_id após o loop (edge): cria escritório solo.
  for r in
    select l.* from public.lawyers l
     where l.office_id is null
        or not exists (select 1 from public.offices o where o.id = l.office_id)
  loop
    if exists (select 1 from public.office_members om where om.lawyer_id = r.id) then
      select om.office_id into v_new_office
        from public.office_members om where om.lawyer_id = r.id limit 1;
      update public.lawyers set office_id = v_new_office where id = r.id;
      continue;
    end if;

    v_nome := nullif(trim(coalesce(r.office_name, r.name, '')), '');
    if v_nome is null then v_nome := 'Escritório'; end if;

    insert into public.offices (nome, logo_url, cep, cidade, uf, email_intimacao, email_comercial, telefone, logradouro, owner_id)
    values (
      v_nome, r.logo_url, r.cep, coalesce(r.cidade, r.city), coalesce(r.estado, r.oab_uf),
      r.email, r.email, coalesce(r.phone, r.whatsapp), r.endereco, r.id
    )
    returning id into v_new_office;

    insert into public.office_members (office_id, lawyer_id, role)
    values (v_new_office, r.id, 'dono')
    on conflict do nothing;

    update public.lawyers
       set office_id = v_new_office, office_role = 'owner'
     where id = r.id;
  end loop;

  -- Remapeia convites: office_id legado (dono) → novo office.
  update public.office_invites oi
     set office_id = m.new_office_id
    from _office_map m
   where oi.office_id = m.old_owner_id;

  -- Chat interno (office_id era texto com UUID do dono).
  if to_regclass('public.chat_escritorio') is not null then
    begin
      update public.chat_escritorio c
         set office_id = m.new_office_id::text
        from _office_map m
       where c.office_id = m.old_owner_id::text;
    exception when others then
      raise notice 'chat_escritorio remap: %', SQLERRM;
    end;
  end if;
end $$;

-- FK lawyers.office_id → offices (após dados consistentes)
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'lawyers_office_id_fkey'
       and conrelid = 'public.lawyers'::regclass
  ) then
    alter table public.lawyers
      add constraint lawyers_office_id_fkey
      foreign key (office_id) references public.offices(id) on delete set null;
  end if;
end $$;

-- FK office_invites → offices (se ainda não houver)
do $$
begin
  if to_regclass('public.office_invites') is not null
     and not exists (
       select 1 from pg_constraint
        where conname = 'office_invites_office_id_fkey'
          and conrelid = 'public.office_invites'::regclass
     ) then
    -- Remove convites órfãos que não apontam para offices válidos
    delete from public.office_invites oi
     where not exists (select 1 from public.offices o where o.id = oi.office_id);

    alter table public.office_invites
      add constraint office_invites_office_id_fkey
      foreign key (office_id) references public.offices(id) on delete cascade;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3) Funções SECURITY DEFINER (evitam recursão RLS em office_members)
-- ---------------------------------------------------------------------------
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
       and om.role = 'dono'
  );
$$;

create or replace function public.meu_office_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select om.role
    from public.office_members om
    join public.lawyers l on l.id = auth.uid() and l.office_id = om.office_id
   where om.lawyer_id = auth.uid()
   limit 1;
$$;

-- current_office_id continua lendo lawyers.office_id (agora UUID de offices)
create or replace function public.current_office_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select office_id from public.lawyers where id = auth.uid()
$$;

revoke all on function public.is_office_member(uuid) from public, anon;
revoke all on function public.is_office_dono(uuid) from public, anon;
revoke all on function public.meu_office_role() from public, anon;
revoke all on function public.current_office_id() from public, anon;

grant execute on function public.is_office_member(uuid) to authenticated;
grant execute on function public.is_office_dono(uuid) to authenticated;
grant execute on function public.meu_office_role() to authenticated;
grant execute on function public.current_office_id() to authenticated;

-- ---------------------------------------------------------------------------
-- 4) RLS
-- ---------------------------------------------------------------------------
alter table public.offices enable row level security;
alter table public.office_members enable row level security;

drop policy if exists offices_select on public.offices;
create policy offices_select on public.offices
  for select to authenticated
  using (public.is_office_member(id));

drop policy if exists offices_insert on public.offices;
create policy offices_insert on public.offices
  for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists offices_update on public.offices;
create policy offices_update on public.offices
  for update to authenticated
  using (public.is_office_dono(id))
  with check (public.is_office_dono(id));

drop policy if exists offices_delete on public.offices;
create policy offices_delete on public.offices
  for delete to authenticated
  using (public.is_office_dono(id));

-- office_members: NÃO consultar office_members diretamente na policy
-- (usar só as funções SECURITY DEFINER acima).
drop policy if exists office_members_select on public.office_members;
create policy office_members_select on public.office_members
  for select to authenticated
  using (public.is_office_member(office_id));

drop policy if exists office_members_insert on public.office_members;
create policy office_members_insert on public.office_members
  for insert to authenticated
  with check (
    lawyer_id = auth.uid()
    or public.is_office_dono(office_id)
  );

drop policy if exists office_members_update on public.office_members;
create policy office_members_update on public.office_members
  for update to authenticated
  using (public.is_office_dono(office_id))
  with check (public.is_office_dono(office_id));

drop policy if exists office_members_delete on public.office_members;
create policy office_members_delete on public.office_members
  for delete to authenticated
  using (
    public.is_office_dono(office_id)
    or lawyer_id = auth.uid()
  );

grant select, insert, update, delete on public.offices to authenticated;
grant select, insert, update, delete on public.office_members to authenticated;

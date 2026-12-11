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



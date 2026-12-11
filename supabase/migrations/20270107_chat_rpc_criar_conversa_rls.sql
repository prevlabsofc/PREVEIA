-- ============================================================================
-- Marple — Chat: RPCs SECURITY DEFINER para criar conversa pessoal/grupo
-- Corrige 42501 (insert ... returning exige SELECT de participante antes dos membros).
-- Também: is_membro_conversa, policies, remapeamento CEO/Dono = offices.owner_id.
-- Idempotente. NÃO aplicar via CLI neste fluxo — copiar no SQL Editor.
-- Colar no SQL Editor: _COPIAR_NO_SUPABASE_CHAT_RPC_CRIAR_CONVERSA.sql
-- ============================================================================

-- ============================================================================
-- 1) is_membro_conversa — SECURITY DEFINER (evita recursão nas policies)
-- ============================================================================

create or replace function public.is_membro_conversa(
  p_conversa_id uuid,
  p_user_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_conversa_id is null or p_user_id is null then
    return false;
  end if;

  -- Preferência: função já existente (Geral + membros explícitos)
  if to_regprocedure('public.is_participante(uuid, uuid)') is not null then
    return public.is_participante(p_conversa_id, p_user_id);
  end if;

  return exists (
    select 1
      from public.chat_conversation_members m
     where m.conversation_id = p_conversa_id
       and m.user_id = p_user_id
  );
end;
$$;

revoke execute on function public.is_membro_conversa(uuid, uuid) from public, anon;
grant execute on function public.is_membro_conversa(uuid, uuid) to authenticated;

-- Compat: sou_membro_conversa → is_membro_conversa
create or replace function public.sou_membro_conversa(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_membro_conversa(p_conversation_id, (select auth.uid()));
$$;

revoke execute on function public.sou_membro_conversa(uuid) from public, anon;
grant execute on function public.sou_membro_conversa(uuid) to authenticated;

-- ============================================================================
-- 2) Helpers: membership ativa (convite / lawyers / sub-escritórios)
-- ============================================================================

create or replace function public.chat_usuario_membro_office(
  p_user_id uuid,
  p_office_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_user_id is null or p_office_id is null then
    return false;
  end if;

  -- Membro direto (inclui quem entrou por convite)
  if exists (
    select 1 from public.office_members om
     where om.lawyer_id = p_user_id
       and om.office_id = p_office_id
  ) then
    return true;
  end if;

  -- Legado: lawyers.office_id
  if exists (
    select 1 from public.lawyers l
     where l.id = p_user_id
       and l.office_id = p_office_id
  ) then
    return true;
  end if;

  -- Membro de filial sob a matriz p_office_id
  if exists (
    select 1
      from public.office_members om
      join public.offices o on o.id = om.office_id
     where om.lawyer_id = p_user_id
       and o.parent_office_id = p_office_id
       and coalesce(o.is_active, true)
  ) then
    return true;
  end if;

  if exists (
    select 1
      from public.lawyers l
      join public.offices o on o.id = l.office_id
     where l.id = p_user_id
       and o.parent_office_id = p_office_id
       and coalesce(o.is_active, true)
  ) then
    return true;
  end if;

  -- Membro da matriz quando p_office_id é filial
  if exists (
    select 1
      from public.offices filho
      join public.office_members om on om.office_id = filho.parent_office_id
     where filho.id = p_office_id
       and filho.parent_office_id is not null
       and coalesce(filho.is_active, true)
       and om.lawyer_id = p_user_id
  ) then
    return true;
  end if;

  if exists (
    select 1
      from public.offices filho
      join public.lawyers l on l.office_id = filho.parent_office_id
     where filho.id = p_office_id
       and filho.parent_office_id is not null
       and coalesce(filho.is_active, true)
       and l.id = p_user_id
  ) then
    return true;
  end if;

  return false;
end;
$$;

revoke execute on function public.chat_usuario_membro_office(uuid, uuid) from public, anon;
grant execute on function public.chat_usuario_membro_office(uuid, uuid) to authenticated;

-- Escritórios “raiz” onde o usuário é membro (para achar office_id comum)
create or replace function public.chat_office_ids_do_usuario(p_user_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select distinct x.office_id
    from (
      select om.office_id
        from public.office_members om
       where om.lawyer_id = p_user_id
      union
      select l.office_id
        from public.lawyers l
       where l.id = p_user_id
         and l.office_id is not null
    ) x
    join public.offices o on o.id = x.office_id
   where coalesce(o.is_active, true);
$$;

revoke execute on function public.chat_office_ids_do_usuario(uuid) from public, anon;
grant execute on function public.chat_office_ids_do_usuario(uuid) to authenticated;

-- Escolhe office_id compartilhado (preferindo current_office_id)
create or replace function public.chat_office_compartilhado(
  p_user_a uuid,
  p_user_b uuid
)
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_current uuid;
  v_office uuid;
begin
  if p_user_a is null or p_user_b is null then
    return null;
  end if;

  begin
    v_current := public.current_office_id();
  exception when others then
    v_current := null;
  end;

  if v_current is not null
     and public.chat_usuario_membro_office(p_user_a, v_current)
     and public.chat_usuario_membro_office(p_user_b, v_current)
  then
    return v_current;
  end if;

  -- Interseção direta de memberships
  select a.office_id into v_office
    from public.chat_office_ids_do_usuario(p_user_a) a
    join public.chat_office_ids_do_usuario(p_user_b) b on b.office_id = a.office_id
   limit 1;

  if v_office is not null then
    return v_office;
  end if;

  -- A em matriz, B em filial (ou vice-versa): usa a matriz
  select coalesce(o.parent_office_id, o.id) into v_office
    from public.chat_office_ids_do_usuario(p_user_a) a
    join public.offices o on o.id = a.office_id
   where public.chat_usuario_membro_office(p_user_b, coalesce(o.parent_office_id, o.id))
      or public.chat_usuario_membro_office(p_user_b, o.id)
   limit 1;

  if v_office is not null then
    return v_office;
  end if;

  select coalesce(o.parent_office_id, o.id) into v_office
    from public.chat_office_ids_do_usuario(p_user_b) b
    join public.offices o on o.id = b.office_id
   where public.chat_usuario_membro_office(p_user_a, coalesce(o.parent_office_id, o.id))
      or public.chat_usuario_membro_office(p_user_a, o.id)
   limit 1;

  return v_office;
end;
$$;

revoke execute on function public.chat_office_compartilhado(uuid, uuid) from public, anon;
grant execute on function public.chat_office_compartilhado(uuid, uuid) to authenticated;

-- ============================================================================
-- 3) abrir_conversa_pessoal(p_outro_user) → uuid
-- ============================================================================

create or replace function public.abrir_conversa_pessoal(p_outro_user uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_office uuid;
  v_conv_id uuid;
begin
  if v_me is null then
    raise exception 'Não autenticado';
  end if;
  if p_outro_user is null or p_outro_user = v_me then
    raise exception 'Participante inválido';
  end if;

  v_office := public.chat_office_compartilhado(v_me, p_outro_user);
  if v_office is null then
    raise exception 'Vocês não pertencem ao mesmo escritório';
  end if;

  -- Já existe conversa pessoal entre os dois?
  select c.id into v_conv_id
    from public.chat_conversations c
    join public.chat_conversation_members m1
      on m1.conversation_id = c.id and m1.user_id = v_me
    join public.chat_conversation_members m2
      on m2.conversation_id = c.id and m2.user_id = p_outro_user
   where c.type = 'private'
   order by c.created_at asc nulls last
   limit 1;

  if v_conv_id is not null then
    return v_conv_id;
  end if;

  insert into public.chat_conversations (office_id, type, name, created_by)
  values (v_office, 'private', null, v_me)
  returning id into v_conv_id;

  insert into public.chat_conversation_members (conversation_id, user_id, role)
  values
    (v_conv_id, v_me, 'member'),
    (v_conv_id, p_outro_user, 'member')
  on conflict do nothing;

  return v_conv_id;
end;
$$;

revoke execute on function public.abrir_conversa_pessoal(uuid) from public, anon;
grant execute on function public.abrir_conversa_pessoal(uuid) to authenticated;

-- ============================================================================
-- 4) criar_grupo(p_nome, p_descricao, p_membros) → uuid
-- ============================================================================

create or replace function public.criar_grupo(
  p_nome text,
  p_descricao text,
  p_membros uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_office uuid;
  v_conv_id uuid;
  v_nome text := nullif(trim(coalesce(p_nome, '')), '');
  v_ids uuid[];
  v_id uuid;
begin
  if v_me is null then
    raise exception 'Não autenticado';
  end if;
  if v_nome is null then
    raise exception 'Nome do grupo é obrigatório';
  end if;

  begin
    v_office := public.current_office_id();
  exception when others then
    v_office := null;
  end;

  if v_office is null then
    select office_id into v_office
      from public.chat_office_ids_do_usuario(v_me)
     limit 1;
  end if;

  if v_office is null or not public.chat_usuario_membro_office(v_me, v_office) then
    raise exception 'Escritório inválido';
  end if;

  if to_regprocedure('public.pode_criar_grupo()') is not null then
    if not public.pode_criar_grupo() then
      raise exception 'Sem permissão para criar grupo';
    end if;
  end if;

  v_ids := array(
    select distinct x
      from unnest(coalesce(p_membros, '{}'::uuid[])) as x
     where x is not null and x <> v_me
  );

  if coalesce(array_length(v_ids, 1), 0) < 1 then
    raise exception 'Selecione ao menos um participante';
  end if;

  foreach v_id in array v_ids loop
    if not public.chat_usuario_membro_office(v_id, v_office) then
      raise exception 'Participante fora do escritório';
    end if;
  end loop;

  insert into public.chat_conversations (
    office_id, type, name, description, created_by
  ) values (
    v_office,
    'group',
    v_nome,
    nullif(trim(coalesce(p_descricao, '')), ''),
    v_me
  )
  returning id into v_conv_id;

  -- Criador = admin
  insert into public.chat_conversation_members (conversation_id, user_id, role)
  values (v_conv_id, v_me, 'admin');

  insert into public.chat_conversation_members (conversation_id, user_id, role)
  select v_conv_id, x, 'member'
    from unnest(v_ids) as x
  on conflict do nothing;

  if to_regprocedure('public.chat_insert_system_message(uuid, text, uuid)') is not null then
    begin
      perform public.chat_insert_system_message(
        v_conv_id,
        coalesce(public.chat_nome_membro(v_me), 'Alguém') || ' criou o grupo',
        v_me
      );
    exception when others then
      null;
    end;
  end if;

  return v_conv_id;
end;
$$;

revoke execute on function public.criar_grupo(text, text, uuid[]) from public, anon;
grant execute on function public.criar_grupo(text, text, uuid[]) to authenticated;

-- Mantém chat_create_group como ponte (assinatura antiga) → criar_grupo
create or replace function public.chat_create_group(
  p_office_id uuid,
  p_name text,
  p_member_ids uuid[],
  p_photo_url text default null,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  -- Valida office pedido vs current quando possível
  if p_office_id is not null
     and to_regprocedure('public.current_office_id()') is not null
  then
    begin
      if p_office_id is distinct from public.current_office_id()
         and not public.chat_usuario_membro_office(auth.uid(), p_office_id)
      then
        raise exception 'Escritório inválido';
      end if;
    exception when others then
      null;
    end;
  end if;

  v_id := public.criar_grupo(p_name, p_description, p_member_ids);

  if p_photo_url is not null and nullif(trim(p_photo_url), '') is not null then
    update public.chat_conversations
       set photo_url = nullif(trim(p_photo_url), '')
     where id = v_id;
  end if;

  return v_id;
end;
$$;

revoke execute on function public.chat_create_group(uuid, text, uuid[], text, text) from public, anon;
grant execute on function public.chat_create_group(uuid, text, uuid[], text, text) to authenticated;

-- ============================================================================
-- 5) Policies chat_conversations
-- ============================================================================

alter table public.chat_conversations enable row level security;

drop policy if exists "chat_conv_select" on public.chat_conversations;
drop policy if exists chat_conv_select on public.chat_conversations;
create policy "chat_conv_select" on public.chat_conversations
  for select to authenticated
  using (public.is_membro_conversa(id, (select auth.uid())));

-- Criação só via RPC SECURITY DEFINER (sem insert pelo navegador)
drop policy if exists "chat_conv_insert" on public.chat_conversations;
drop policy if exists chat_conv_insert on public.chat_conversations;

-- UPDATE: nome, descrição, foto, fundo, fechado — só admin do grupo
drop policy if exists "chat_conv_update" on public.chat_conversations;
drop policy if exists chat_conv_update on public.chat_conversations;
create policy "chat_conv_update" on public.chat_conversations
  for update to authenticated
  using (
    type = 'group'
    and public.is_admin_grupo(id, (select auth.uid()))
  )
  with check (
    type = 'group'
    and public.is_admin_grupo(id, (select auth.uid()))
  );

drop policy if exists "chat_conv_delete" on public.chat_conversations;
drop policy if exists chat_conv_delete on public.chat_conversations;
create policy "chat_conv_delete" on public.chat_conversations
  for delete to authenticated
  using (
    type = 'group'
    and public.is_admin_grupo(id, (select auth.uid()))
  );

-- Grants de tabela (RPC definer bypassa RLS; SELECT/UPDATE ainda usados pelo client)
grant select, update, delete on public.chat_conversations to authenticated;
-- insert direto pelo role authenticated não precisa; revoke se existir
revoke insert on public.chat_conversations from authenticated;
-- service/postgres mantêm acesso; authenticated cria só via RPC

-- Membros: insert pelo browser só admin (criação inicial via RPC)
drop policy if exists "chat_members_insert" on public.chat_conversation_members;
drop policy if exists chat_members_insert on public.chat_conversation_members;
create policy "chat_members_insert" on public.chat_conversation_members
  for insert to authenticated
  with check (
    public.is_admin_grupo(conversation_id, (select auth.uid()))
    and exists (
      select 1 from public.chat_conversations c
       where c.id = conversation_id
         and c.type = 'group'
         and public.chat_office_acessivel(c.office_id)
    )
  );

-- ============================================================================
-- 6) Cargo CEO / Dono: só offices.owner_id
-- ============================================================================

insert into public.office_roles (office_id, nome, cor, nivel, permissoes, is_system)
select distinct
  om.office_id,
  'Advogado',
  '#94A3B8',
  50,
  '{}'::jsonb,
  false
from public.office_members om
join public.offices o on o.id = om.office_id
left join public.office_roles r on r.id = om.role_id
where om.lawyer_id is distinct from o.owner_id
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

do $$
begin
  if to_regprocedure('public.default_role_permissions(text)') is not null then
    update public.office_roles
       set permissoes = public.default_role_permissions('advogado')
     where lower(trim(nome)) = 'advogado'
       and (permissoes is null or permissoes = '{}'::jsonb);
  end if;
end $$;

update public.office_members om
   set role_id = adv.id,
       role = case when om.role = 'dono' then 'advogado' else om.role end
  from public.offices o
  join public.office_roles ceo
    on ceo.office_id = o.id
  join public.office_roles adv
    on adv.office_id = o.id
   and lower(trim(adv.nome)) = 'advogado'
 where om.office_id = o.id
   and om.lawyer_id is distinct from o.owner_id
   and om.role_id = ceo.id
   and (
     ceo.is_system is true
     or lower(trim(ceo.nome)) in ('ceo / dono', 'dono', 'ceo', 'owner')
   );

update public.office_members om
   set role = 'advogado'
  from public.offices o
 where om.office_id = o.id
   and om.lawyer_id is distinct from o.owner_id
   and om.role = 'dono';

update public.lawyers l
   set office_role = 'member'
 where lower(trim(coalesce(l.office_role, ''))) in ('owner', 'dono')
   and not exists (
     select 1 from public.offices o
      where o.owner_id = l.id
   );

do $$
declare
  v_ceo_id uuid;
  r record;
begin
  for r in
    select o.id as office_id, o.owner_id
      from public.offices o
     where o.owner_id is not null
  loop
    select id into v_ceo_id
      from public.office_roles
     where office_id = r.office_id
       and (
         is_system is true
         or lower(trim(nome)) in ('ceo / dono', 'dono', 'ceo', 'owner')
       )
     order by case when lower(trim(nome)) = 'ceo / dono' then 0 else 1 end
     limit 1;

    if v_ceo_id is null then
      insert into public.office_roles (office_id, nome, cor, nivel, permissoes, is_system)
      values (
        r.office_id,
        'CEO / Dono',
        '#D4AF37',
        100,
        '{}'::jsonb,
        true
      )
      returning id into v_ceo_id;

      if to_regprocedure('public.default_role_permissions(text)') is not null then
        update public.office_roles
           set permissoes = public.default_role_permissions('ceo')
         where id = v_ceo_id;
      end if;
    end if;

    update public.office_members
       set role = 'dono',
           role_id = coalesce(v_ceo_id, role_id)
     where office_id = r.office_id
       and lawyer_id = r.owner_id;
  end loop;
end $$;

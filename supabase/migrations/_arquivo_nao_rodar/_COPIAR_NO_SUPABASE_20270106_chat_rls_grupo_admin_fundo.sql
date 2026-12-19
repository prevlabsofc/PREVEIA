-- ============================================================================
-- Marple — Chat: RLS mensagens (edit/soft-delete), is_admin_grupo,
-- fechar grupo, fundo (wallpaper), limpeza chat_escritorio, grants.
-- Idempotente. NÃO aplicar via CLI neste fluxo — copiar no SQL Editor.
-- Fonte: _COPIAR_NO_SUPABASE_CHAT_RLS_GRUPO.sql
-- ============================================================================

-- ============================================================================
-- 1) Colunas novas
-- ============================================================================

alter table public.chat_conversations
  add column if not exists fechado boolean not null default false,
  add column if not exists fundo_url text;

comment on column public.chat_conversations.fechado is
  'Se true, só admins enviam mensagens; demais só leem.';
comment on column public.chat_conversations.fundo_url is
  'Path no bucket chat-fundos (ou URL) do papel de parede do grupo.';

alter table public.chat_messages
  add column if not exists editado_em timestamptz,
  add column if not exists apagada_em timestamptz;

comment on column public.chat_messages.editado_em is
  'Quando o autor editou o texto.';
comment on column public.chat_messages.apagada_em is
  'Soft-delete (apagar para todos).';

create index if not exists chat_messages_conv_apagada_idx
  on public.chat_messages (conversation_id)
  where apagada_em is null;

-- ============================================================================
-- 2) is_admin_grupo(conversa_id, user_id) — SECURITY DEFINER
-- ============================================================================

create or replace function public.is_admin_grupo(
  p_conversa_id uuid,
  p_user_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_type text;
  v_office uuid;
begin
  if p_conversa_id is null or p_user_id is null then
    return false;
  end if;

  select c.type, c.office_id
    into v_type, v_office
    from public.chat_conversations c
   where c.id = p_conversa_id;

  if not found then
    return false;
  end if;

  -- Admin explícito na conversa (role = 'admin' — coluna papel do membro)
  if exists (
    select 1
      from public.chat_conversation_members m
     where m.conversation_id = p_conversa_id
       and m.user_id = p_user_id
       and m.role = 'admin'
  ) then
    return true;
  end if;

  -- Canal Geral: dono do escritório sempre é admin
  if v_type = 'general' and v_office is not null then
    if exists (
      select 1 from public.offices o
       where o.id = v_office
         and o.owner_id = p_user_id
    ) then
      return true;
    end if;
  end if;

  return false;
end;
$$;

-- Compat: políticas/RPCs existentes
create or replace function public.sou_admin_conversa(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_admin_grupo(p_conversation_id, (select auth.uid()));
$$;

revoke execute on function public.is_admin_grupo(uuid, uuid) from public, anon;
grant execute on function public.is_admin_grupo(uuid, uuid) to authenticated;
revoke execute on function public.sou_admin_conversa(uuid) from public, anon;
grant execute on function public.sou_admin_conversa(uuid) to authenticated;

-- Backfill: dono do escritório como admin do Geral
insert into public.chat_conversation_members (conversation_id, user_id, role)
select c.id, o.owner_id, 'admin'
  from public.chat_conversations c
  join public.offices o on o.id = c.office_id
 where c.type = 'general'
   and o.owner_id is not null
on conflict (conversation_id, user_id) do update
  set role = 'admin';

-- ============================================================================
-- 3) Guard de UPDATE em chat_messages (só texto/editado_em/apagada_em)
-- ============================================================================

create or replace function public.chat_messages_update_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
  v_admin boolean;
begin
  if v_me is null then
    raise exception 'Não autenticado';
  end if;

  -- Campos imutáveis
  if new.id is distinct from old.id
     or new.conversation_id is distinct from old.conversation_id
     or new.sender_id is distinct from old.sender_id
     or new.created_at is distinct from old.created_at
     or coalesce(new.message_type, 'user') is distinct from coalesce(old.message_type, 'user')
  then
    raise exception 'Sem permissão para alterar metadados da mensagem';
  end if;

  v_admin := public.is_admin_grupo(old.conversation_id, v_me);

  if old.sender_id = v_me then
    -- Autor: pode editar texto / marcar editado_em / soft-delete
    return new;
  end if;

  if v_admin then
    -- Admin do grupo: só soft-delete (apagada_em + content placeholder)
    if new.content is distinct from old.content
       and coalesce(new.apagada_em, old.apagada_em) is null
    then
      raise exception 'Admin só pode apagar mensagens, não editar texto';
    end if;
    if new.editado_em is distinct from old.editado_em
       and new.apagada_em is not distinct from old.apagada_em
    then
      raise exception 'Admin não edita mensagens de outros';
    end if;
    return new;
  end if;

  raise exception 'Sem permissão';
end;
$$;

drop trigger if exists chat_messages_update_guard on public.chat_messages;
create trigger chat_messages_update_guard
  before update on public.chat_messages
  for each row execute function public.chat_messages_update_guard();

-- ============================================================================
-- 4) RPCs: fechar grupo + update com fundo + textos de sistema
-- ============================================================================

create or replace function public.chat_set_grupo_fechado(
  p_conversation_id uuid,
  p_fechado boolean
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
  v_conv public.chat_conversations%rowtype;
begin
  if v_me is null then raise exception 'Não autenticado'; end if;

  select * into v_conv from public.chat_conversations where id = p_conversation_id;
  if not found then raise exception 'Conversa não encontrada'; end if;
  if v_conv.type is distinct from 'group' then
    raise exception 'Só grupos podem ser fechados';
  end if;
  if not public.is_admin_grupo(p_conversation_id, v_me) then
    raise exception 'Apenas administradores podem fechar o grupo';
  end if;

  update public.chat_conversations
     set fechado = coalesce(p_fechado, false),
         updated_at = now()
   where id = p_conversation_id;

  perform public.chat_insert_system_message(
    p_conversation_id,
    case
      when coalesce(p_fechado, false) then
        public.chat_nome_membro(v_me) || ' fechou o grupo'
      else
        public.chat_nome_membro(v_me) || ' reabriu o grupo'
    end,
    v_me
  );
end;
$$;

revoke execute on function public.chat_set_grupo_fechado(uuid, boolean) from public, anon;
grant execute on function public.chat_set_grupo_fechado(uuid, boolean) to authenticated;

-- Remove overload antigo (5 args) antes de criar a assinatura com fundo
drop function if exists public.chat_update_group(uuid, text, text, text, boolean);
drop function if exists public.chat_update_group(uuid, text, text, text, boolean, text, boolean);

create or replace function public.chat_update_group(
  p_conversation_id uuid,
  p_name text default null,
  p_photo_url text default null,
  p_description text default null,
  p_clear_photo boolean default false,
  p_fundo_url text default null,
  p_clear_fundo boolean default false
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
  v_conv public.chat_conversations%rowtype;
  v_nome text;
  v_old_photo text;
  v_old_fundo text;
begin
  if v_me is null then raise exception 'Não autenticado'; end if;

  select * into v_conv from public.chat_conversations where id = p_conversation_id;
  if not found then raise exception 'Conversa não encontrada'; end if;
  if v_conv.type is distinct from 'group' then
    raise exception 'Só grupos podem ser editados assim';
  end if;
  if not public.is_admin_grupo(p_conversation_id, v_me) then
    raise exception 'Apenas administradores podem editar o grupo';
  end if;

  v_nome := case
    when p_name is null then v_conv.name
    else nullif(trim(p_name), '')
  end;
  if v_nome is null then
    raise exception 'Nome do grupo é obrigatório';
  end if;

  v_old_photo := v_conv.photo_url;
  v_old_fundo := v_conv.fundo_url;

  update public.chat_conversations
     set name = v_nome,
         description = case
           when p_description is null then description
           else nullif(trim(p_description), '')
         end,
         photo_url = case
           when p_clear_photo then null
           when p_photo_url is null then photo_url
           else nullif(trim(p_photo_url), '')
         end,
         fundo_url = case
           when p_clear_fundo then null
           when p_fundo_url is null then fundo_url
           else nullif(trim(p_fundo_url), '')
         end,
         updated_at = now()
   where id = p_conversation_id;

  if p_name is not null and v_nome is distinct from v_conv.name then
    perform public.chat_insert_system_message(
      p_conversation_id,
      public.chat_nome_membro(v_me) || ' mudou o nome para "' || v_nome || '"',
      v_me
    );
  end if;

  if p_clear_photo or (p_photo_url is not null and nullif(trim(p_photo_url), '') is distinct from v_old_photo) then
    perform public.chat_insert_system_message(
      p_conversation_id,
      public.chat_nome_membro(v_me) || ' mudou a foto',
      v_me
    );
  end if;

  if p_clear_fundo or (p_fundo_url is not null and nullif(trim(p_fundo_url), '') is distinct from v_old_fundo) then
    perform public.chat_insert_system_message(
      p_conversation_id,
      public.chat_nome_membro(v_me) || ' mudou o fundo',
      v_me
    );
  end if;
end;
$$;

revoke execute on function public.chat_update_group(uuid, text, text, text, boolean, text, boolean) from public, anon;
grant execute on function public.chat_update_group(uuid, text, text, text, boolean, text, boolean) to authenticated;

create or replace function public.chat_set_group_admin(
  p_conversation_id uuid,
  p_user_id uuid,
  p_is_admin boolean
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
  v_conv public.chat_conversations%rowtype;
  v_admins int;
begin
  if v_me is null then raise exception 'Não autenticado'; end if;

  select * into v_conv from public.chat_conversations where id = p_conversation_id;
  if not found then raise exception 'Conversa não encontrada'; end if;
  if v_conv.type not in ('group', 'general') then
    raise exception 'Operação válida apenas em grupos';
  end if;
  if not public.is_admin_grupo(p_conversation_id, v_me) then
    raise exception 'Apenas administradores podem alterar papéis';
  end if;

  if not exists (
    select 1 from public.chat_conversation_members
     where conversation_id = p_conversation_id and user_id = p_user_id
  ) then
    -- No Geral, garante linha do membro antes de promover
    if v_conv.type = 'general' and public.is_participante(p_conversation_id, p_user_id) then
      insert into public.chat_conversation_members (conversation_id, user_id, role)
      values (p_conversation_id, p_user_id, 'member')
      on conflict do nothing;
    else
      raise exception 'Participante não está no grupo';
    end if;
  end if;

  if not p_is_admin then
    select count(*) into v_admins
      from public.chat_conversation_members
     where conversation_id = p_conversation_id and role = 'admin';
    -- Dono do escritório no Geral não perde admin implícito; ainda assim não zera a lista
    if v_admins <= 1 then
      if exists (
        select 1 from public.chat_conversation_members
         where conversation_id = p_conversation_id
           and user_id = p_user_id
           and role = 'admin'
      ) then
        raise exception 'O grupo precisa de ao menos um administrador';
      end if;
    end if;
    -- Não remover admin do dono no Geral
    if v_conv.type = 'general' then
      if exists (
        select 1 from public.offices o
         where o.id = v_conv.office_id and o.owner_id = p_user_id
      ) then
        raise exception 'O dono do escritório permanece admin do Geral';
      end if;
    end if;
  end if;

  update public.chat_conversation_members
     set role = case when p_is_admin then 'admin' else 'member' end
   where conversation_id = p_conversation_id
     and user_id = p_user_id;

  perform public.chat_insert_system_message(
    p_conversation_id,
    case
      when p_is_admin then
        public.chat_nome_membro(v_me) || ' tornou ' || public.chat_nome_membro(p_user_id) || ' admin'
      else
        public.chat_nome_membro(v_me) || ' removeu ' || public.chat_nome_membro(p_user_id) || ' de admin'
    end,
    v_me
  );
end;
$$;

-- ============================================================================
-- 5) Grants
-- ============================================================================

grant select, insert, update, delete on public.chat_conversations to authenticated;
grant select, insert, update, delete on public.chat_conversation_members to authenticated;
grant select, insert, update, delete on public.chat_messages to authenticated;
grant select, insert, update on public.chat_reads to authenticated;

do $$
begin
  if to_regclass('public.chat_user_prefs') is not null then
    execute 'grant select, insert, update, delete on public.chat_user_prefs to authenticated';
  end if;
  if to_regclass('public.chat_active_views') is not null then
    execute 'grant select, insert, update, delete on public.chat_active_views to authenticated';
  end if;
end $$;

-- ============================================================================
-- 6) Políticas RLS
-- ============================================================================

alter table public.chat_conversations enable row level security;
alter table public.chat_conversation_members enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_reads enable row level security;

-- ----- chat_messages: SELECT / INSERT (grupo fechado) / UPDATE / DELETE -----
drop policy if exists "chat_messages_select" on public.chat_messages;
drop policy if exists chat_messages_select on public.chat_messages;
create policy "chat_messages_select" on public.chat_messages
  for select to authenticated
  using (public.is_participante(conversation_id, (select auth.uid())));

drop policy if exists "chat_messages_insert" on public.chat_messages;
drop policy if exists chat_messages_insert on public.chat_messages;
create policy "chat_messages_insert" on public.chat_messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.is_participante(conversation_id, (select auth.uid()))
    and coalesce(message_type, 'user') in ('user', 'system')
    and (
      coalesce(message_type, 'user') = 'system'
      or public.is_admin_grupo(conversation_id, (select auth.uid()))
      or not exists (
        select 1 from public.chat_conversations c
         where c.id = conversation_id
           and coalesce(c.fechado, false) = true
      )
    )
  );

drop policy if exists "chat_messages_update" on public.chat_messages;
drop policy if exists chat_messages_update on public.chat_messages;
create policy "chat_messages_update" on public.chat_messages
  for update to authenticated
  using (
    sender_id = (select auth.uid())
    or public.is_admin_grupo(conversation_id, (select auth.uid()))
  )
  with check (
    sender_id = (select auth.uid())
    or public.is_admin_grupo(conversation_id, (select auth.uid()))
  );

drop policy if exists "chat_messages_delete" on public.chat_messages;
drop policy if exists chat_messages_delete on public.chat_messages;
create policy "chat_messages_delete" on public.chat_messages
  for delete to authenticated
  using (
    sender_id = (select auth.uid())
    or (
      public.is_admin_grupo(conversation_id, (select auth.uid()))
      and exists (
        select 1 from public.chat_conversations c
         where c.id = conversation_id and c.type in ('group', 'general')
      )
    )
  );

-- ----- chat_reads: próprio usuário -----
drop policy if exists "chat_reads_select" on public.chat_reads;
drop policy if exists chat_reads_select on public.chat_reads;
create policy "chat_reads_select" on public.chat_reads
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_participante(conversation_id, (select auth.uid()))
  );

drop policy if exists "chat_reads_insert" on public.chat_reads;
drop policy if exists chat_reads_insert on public.chat_reads;
create policy "chat_reads_insert" on public.chat_reads
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_participante(conversation_id, (select auth.uid()))
  );

drop policy if exists "chat_reads_update" on public.chat_reads;
drop policy if exists chat_reads_update on public.chat_reads;
create policy "chat_reads_update" on public.chat_reads
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ----- chat_user_prefs: só o dono da preferência (silenciar/apagar lista) -----
do $$
begin
  if to_regclass('public.chat_user_prefs') is null then
    return;
  end if;

  execute 'alter table public.chat_user_prefs enable row level security';

  execute 'drop policy if exists chat_user_prefs_select on public.chat_user_prefs';
  execute $p$
    create policy chat_user_prefs_select on public.chat_user_prefs
      for select to authenticated
      using (user_id = (select auth.uid()))
  $p$;

  execute 'drop policy if exists chat_user_prefs_insert on public.chat_user_prefs';
  execute $p$
    create policy chat_user_prefs_insert on public.chat_user_prefs
      for insert to authenticated
      with check (user_id = (select auth.uid()))
  $p$;

  execute 'drop policy if exists chat_user_prefs_update on public.chat_user_prefs';
  execute $p$
    create policy chat_user_prefs_update on public.chat_user_prefs
      for update to authenticated
      using (user_id = (select auth.uid()))
      with check (user_id = (select auth.uid()))
  $p$;

  execute 'drop policy if exists chat_user_prefs_delete on public.chat_user_prefs';
  execute $p$
    create policy chat_user_prefs_delete on public.chat_user_prefs
      for delete to authenticated
      using (user_id = (select auth.uid()))
  $p$;
end $$;

-- ----- conversas: update/delete via is_admin_grupo -----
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

drop policy if exists "chat_conv_insert" on public.chat_conversations;
drop policy if exists chat_conv_insert on public.chat_conversations;
create policy "chat_conv_insert" on public.chat_conversations
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.chat_office_acessivel(office_id)
    and type in ('private', 'group')
    and (
      type = 'private'
      or (type = 'group' and public.pode_criar_grupo())
    )
  );

-- Membros: insert para criador / admin
drop policy if exists "chat_members_insert" on public.chat_conversation_members;
drop policy if exists chat_members_insert on public.chat_conversation_members;
create policy "chat_members_insert" on public.chat_conversation_members
  for insert to authenticated
  with check (
    exists (
      select 1 from public.chat_conversations c
       where c.id = conversation_id
         and c.type is distinct from 'general'
         and public.chat_office_acessivel(c.office_id)
         and (
           c.created_by = (select auth.uid())
           or public.is_admin_grupo(conversation_id, (select auth.uid()))
         )
    )
    and (
      exists (
        select 1 from public.office_members om
         where om.lawyer_id = user_id
           and exists (
             select 1 from public.chat_conversations c2
              where c2.id = conversation_id
                and (
                  om.office_id = c2.office_id
                  or exists (
                    select 1 from public.offices o
                     where o.id = om.office_id
                       and o.parent_office_id = c2.office_id
                  )
                )
           )
      )
      or exists (
        select 1 from public.lawyers l
         where l.id = user_id
           and exists (
             select 1 from public.chat_conversations c2
              where c2.id = conversation_id
                and l.office_id = c2.office_id
           )
      )
      or user_id = (select auth.uid())
    )
  );

drop policy if exists "chat_members_update" on public.chat_conversation_members;
drop policy if exists chat_members_update on public.chat_conversation_members;
create policy "chat_members_update" on public.chat_conversation_members
  for update to authenticated
  using (
    exists (
      select 1 from public.chat_conversations c
       where c.id = conversation_id
         and c.type in ('group', 'general')
         and public.is_admin_grupo(conversation_id, (select auth.uid()))
    )
  )
  with check (
    exists (
      select 1 from public.chat_conversations c
       where c.id = conversation_id
         and c.type in ('group', 'general')
         and public.is_admin_grupo(conversation_id, (select auth.uid()))
    )
  );

drop policy if exists "chat_members_delete" on public.chat_conversation_members;
drop policy if exists chat_members_delete on public.chat_conversation_members;
create policy "chat_members_delete" on public.chat_conversation_members
  for delete to authenticated
  using (
    (
      user_id = (select auth.uid())
      and exists (
        select 1 from public.chat_conversations c
         where c.id = conversation_id
           and c.type is distinct from 'general'
      )
    )
    or
    (
      exists (
        select 1 from public.chat_conversations c
         where c.id = conversation_id
           and c.type = 'group'
           and public.is_admin_grupo(conversation_id, (select auth.uid()))
      )
    )
  );

-- ============================================================================
-- 7) Storage: bucket chat-fundos (só participantes)
-- Path: <conversation_id>/<arquivo>
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-fundos',
  'chat-fundos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists chat_fundos_select on storage.objects;
create policy chat_fundos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chat-fundos'
    and public.is_participante((split_part(name, '/', 1))::uuid, (select auth.uid()))
  );

drop policy if exists chat_fundos_insert on storage.objects;
create policy chat_fundos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'chat-fundos'
    and public.is_admin_grupo((split_part(name, '/', 1))::uuid, (select auth.uid()))
  );

drop policy if exists chat_fundos_update on storage.objects;
create policy chat_fundos_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'chat-fundos'
    and public.is_admin_grupo((split_part(name, '/', 1))::uuid, (select auth.uid()))
  )
  with check (
    bucket_id = 'chat-fundos'
    and public.is_admin_grupo((split_part(name, '/', 1))::uuid, (select auth.uid()))
  );

drop policy if exists chat_fundos_delete on storage.objects;
create policy chat_fundos_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'chat-fundos'
    and public.is_admin_grupo((split_part(name, '/', 1))::uuid, (select auth.uid()))
  );

-- ============================================================================
-- 8) chat_escritorio legado: remove policy ALL duplicada; mantém específicas
-- (tabela permanece; app não usa mais)
-- ============================================================================

do $$
declare
  r record;
begin
  if to_regclass('public.chat_escritorio') is null then
    return;
  end if;

  alter table public.chat_escritorio enable row level security;

  -- Remove políticas genéricas / ALL
  for r in
    select policyname
      from pg_policies
     where schemaname = 'public'
       and tablename = 'chat_escritorio'
       and (
         cmd = 'ALL'
         or policyname ilike '%all%'
         or policyname not in (
           'chat_escritorio_select',
           'chat_escritorio_insert',
           'chat_escritorio_delete'
         )
       )
  loop
    execute format('drop policy if exists %I on public.chat_escritorio', r.policyname);
  end loop;

  drop policy if exists "chat_escritorio_select" on public.chat_escritorio;
  drop policy if exists chat_escritorio_select on public.chat_escritorio;
  create policy chat_escritorio_select on public.chat_escritorio
    for select to authenticated
    using (office_id::text = public.current_office_id()::text);

  drop policy if exists "chat_escritorio_insert" on public.chat_escritorio;
  drop policy if exists chat_escritorio_insert on public.chat_escritorio;
  create policy chat_escritorio_insert on public.chat_escritorio
    for insert to authenticated
    with check (
      lawyer_id = (select auth.uid())
      and office_id::text = public.current_office_id()::text
    );

  drop policy if exists "chat_escritorio_delete" on public.chat_escritorio;
  drop policy if exists chat_escritorio_delete on public.chat_escritorio;
  create policy chat_escritorio_delete on public.chat_escritorio
    for delete to authenticated
    using (lawyer_id = (select auth.uid()));

  grant select, insert, delete on public.chat_escritorio to authenticated;
exception when others then
  raise notice 'chat_escritorio policies: %', SQLERRM;
end $$;

-- Cole este arquivo INTEIRO no SQL Editor do Supabase e execute.
-- Equivalente a: supabase/migrations/20270103_chat_rls_participante.sql
-- Nao rode supabase db push / migration up neste fluxo.
-- ============================================================================
-- Marple — Chat RLS: is_participante + backfill Geral + políticas seguras
-- Corrige 42501 no envio de mensagens (participante ausente / políticas rígidas).
-- Idempotente. NÃO aplicar via CLI neste fluxo — copiar no SQL Editor.
-- ============================================================================

-- ============================================================================
-- 1) is_participante(conversa, user) — SECURITY DEFINER (sem recursão RLS)
-- ============================================================================

create or replace function public.is_participante(
  p_conversation_id uuid,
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
  if p_conversation_id is null or p_user_id is null then
    return false;
  end if;

  -- Participação explícita
  if exists (
    select 1
      from public.chat_conversation_members m
     where m.conversation_id = p_conversation_id
       and m.user_id = p_user_id
  ) then
    return true;
  end if;

  select c.type, c.office_id
    into v_type, v_office
    from public.chat_conversations c
   where c.id = p_conversation_id;

  if not found then
    return false;
  end if;

  -- Canal Geral: qualquer membro ativo do escritório (e hierarquia) participa
  if v_type = 'general' and v_office is not null then
    if exists (
      select 1 from public.office_members om
       where om.lawyer_id = p_user_id
         and om.office_id = v_office
    ) then
      return true;
    end if;

    if exists (
      select 1 from public.lawyers l
       where l.id = p_user_id
         and l.office_id = v_office
    ) then
      return true;
    end if;

    -- Membro de filial sob a matriz do Geral
    if exists (
      select 1
        from public.office_members om
        join public.offices o on o.id = om.office_id
       where om.lawyer_id = p_user_id
         and o.parent_office_id = v_office
         and coalesce(o.is_active, true)
    ) then
      return true;
    end if;

    if exists (
      select 1
        from public.lawyers l
        join public.offices o on o.id = l.office_id
       where l.id = p_user_id
         and o.parent_office_id = v_office
         and coalesce(o.is_active, true)
    ) then
      return true;
    end if;

    -- can_access_office (só faz sentido para o usuário autenticado)
    if p_user_id = (select auth.uid())
       and to_regprocedure('public.can_access_office(uuid)') is not null
    then
      begin
        if public.can_access_office(v_office) then
          return true;
        end if;
      exception when others then
        null;
      end;
    end if;
  end if;

  return false;
end;
$$;

-- Compat: políticas antigas usam sou_membro_conversa()
create or replace function public.sou_membro_conversa(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_participante(p_conversation_id, (select auth.uid()));
$$;

create or replace function public.sou_admin_conversa(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.chat_conversation_members m
     where m.conversation_id = p_conversation_id
       and m.user_id = (select auth.uid())
       and m.role = 'admin'
  );
$$;

-- Garante linha de participante (útil no Geral antes do backfill)
create or replace function public.chat_ensure_participante(p_conversation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
  v_type text;
  v_office uuid;
begin
  if v_me is null or p_conversation_id is null then
    return false;
  end if;

  if not public.is_participante(p_conversation_id, v_me) then
    return false;
  end if;

  select type, office_id into v_type, v_office
    from public.chat_conversations
   where id = p_conversation_id;

  begin
    insert into public.chat_conversation_members (conversation_id, user_id, role)
    values (p_conversation_id, v_me, 'member')
    on conflict do nothing;
  exception when undefined_column then
    insert into public.chat_conversation_members (conversation_id, user_id)
    values (p_conversation_id, v_me)
    on conflict do nothing;
  end;

  return true;
end;
$$;

-- Escritório da conversa acessível ao usuário (não só lawyers.office_id)
create or replace function public.chat_office_acessivel(p_office_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if p_office_id is null or auth.uid() is null then
    return false;
  end if;
  if to_regprocedure('public.can_access_office(uuid)') is not null then
    begin
      return public.can_access_office(p_office_id);
    exception when others then
      null;
    end;
  end if;
  return exists (
    select 1 from public.office_members om
     where om.lawyer_id = auth.uid() and om.office_id = p_office_id
  ) or exists (
    select 1 from public.lawyers l
     where l.id = auth.uid() and l.office_id = p_office_id
  );
end;
$$;

-- ============================================================================
-- 2) Trigger: atualizar conversa (SECURITY DEFINER — não depende de RLS de update)
-- ============================================================================

create or replace function public.chat_update_conversation_ts()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.chat_conversations
     set updated_at           = now(),
         last_message_content = left(new.content, 100),
         last_message_sender  = new.sender_name,
         last_message_at      = new.created_at
   where id = new.conversation_id;
  return new;
exception when others then
  raise warning 'chat_update_conversation_ts falhou (mensagem preservada): %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists chat_msg_update_ts on public.chat_messages;
create trigger chat_msg_update_ts
  after insert on public.chat_messages
  for each row execute function public.chat_update_conversation_ts();

-- ============================================================================
-- 3) Trigger: notificação NÃO pode bloquear o envio
-- ============================================================================

create or replace function public.chat_notify_members()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_sender_name text;
  v_member_id uuid;
  v_preview text;
  v_titulo text;
  v_corpo text;
  v_link text;
  v_existing_id uuid;
  v_count int;
  v_office_id uuid;
begin
  begin
    if to_regclass('public.notifications') is null then
      return new;
    end if;

    if coalesce(new.message_type, 'user') = 'system' then
      return new;
    end if;

    v_sender_name := coalesce(nullif(trim(new.sender_name), ''), 'Membro da equipe');
    v_preview := left(coalesce(new.content, ''), 120);
    v_link := '/chat?conversa=' || new.conversation_id::text;

    select office_id into v_office_id
      from public.chat_conversations
     where id = new.conversation_id;

    for v_member_id in
      select m.user_id
        from public.chat_conversation_members m
        left join public.chat_user_prefs p
          on p.conversation_id = m.conversation_id
         and p.user_id = m.user_id
       where m.conversation_id = new.conversation_id
         and m.user_id is distinct from new.sender_id
         and coalesce(p.muted, false) = false
    loop
      begin
        if to_regclass('public.chat_active_views') is not null then
          if exists (
            select 1 from public.chat_active_views
             where user_id = v_member_id
               and conversation_id = new.conversation_id
               and updated_at > now() - interval '45 seconds'
          ) then
            continue;
          end if;
        end if;

        if to_regprocedure('public.notif_pref_enabled(uuid, text)') is not null then
          begin
            if not public.notif_pref_enabled(v_member_id, 'mensagens') then
              continue;
            end if;
          exception when others then
            null;
          end;
        end if;

        select id, unread_count into v_existing_id, v_count
          from public.notifications
         where coalesce(user_id, lawyer_id) = v_member_id
           and type = 'chat_message'
           and ref_id = new.conversation_id::text
           and read = false
           and ocultada_em is null
         order by created_at desc
         limit 1;

        if v_existing_id is not null then
          v_count := coalesce(v_count, 1) + 1;
          if v_count = 1 then
            v_titulo := v_sender_name || ': ' || v_preview;
            v_corpo := v_preview;
          else
            v_titulo := v_count::text || ' novas mensagens de ' || v_sender_name;
            v_corpo := v_preview;
          end if;

          update public.notifications
             set title = v_titulo,
                 corpo = v_corpo,
                 ator_id = new.sender_id,
                 unread_count = v_count,
                 created_at = now(),
                 link = v_link,
                 office_id = coalesce(office_id, v_office_id),
                 categoria = 'mensagens',
                 user_id = v_member_id,
                 lawyer_id = v_member_id,
                 meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object(
                   'conversation_id', new.conversation_id,
                   'last_message_id', new.id,
                   'sender_name', v_sender_name
                 )
           where id = v_existing_id;
        else
          v_titulo := v_sender_name || ': ' || v_preview;
          insert into public.notifications (
            lawyer_id, user_id, title, type, corpo, link, office_id,
            ator_id, ref_id, categoria, status, progress, read, unread_count, meta
          ) values (
            v_member_id, v_member_id, v_titulo, 'chat_message', v_preview, v_link, v_office_id,
            new.sender_id, new.conversation_id::text, 'mensagens', 'done', 100, false, 1,
            jsonb_build_object(
              'conversation_id', new.conversation_id,
              'last_message_id', new.id,
              'sender_name', v_sender_name
            )
          );
        end if;
      exception when others then
        raise warning 'chat_notify_members membro %: %', v_member_id, sqlerrm;
      end;
    end loop;
  exception when others then
    raise warning 'chat_notify_members falhou (mensagem preservada): %', sqlerrm;
  end;

  return new;
end;
$$;

drop trigger if exists chat_msg_notify on public.chat_messages;
create trigger chat_msg_notify
  after insert on public.chat_messages
  for each row execute function public.chat_notify_members();

-- ============================================================================
-- 4) Trigger: novo office_member → entra no Geral
-- ============================================================================

create or replace function public.chat_add_office_member_to_geral()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_geral_id uuid;
begin
  if new.office_id is null or new.lawyer_id is null then
    return new;
  end if;

  select id into v_geral_id
    from public.chat_conversations
   where office_id = new.office_id
     and type = 'general'
   limit 1;

  if v_geral_id is null then
    insert into public.chat_conversations (office_id, type, name, created_by)
    values (new.office_id, 'general', 'Geral', new.lawyer_id)
    returning id into v_geral_id;
  end if;

  insert into public.chat_conversation_members (conversation_id, user_id, role)
  values (v_geral_id, new.lawyer_id, 'member')
  on conflict do nothing;

  return new;
exception when others then
  raise warning 'chat_add_office_member_to_geral: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists chat_office_member_join_geral on public.office_members;
create trigger chat_office_member_join_geral
  after insert on public.office_members
  for each row execute function public.chat_add_office_member_to_geral();

-- Mantém trigger em lawyers.office_id
create or replace function public.chat_add_to_geral()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_geral_id uuid;
begin
  if new.office_id is null then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.office_id is not distinct from new.office_id then
    return new;
  end if;

  select id into v_geral_id
    from public.chat_conversations
   where office_id = new.office_id
     and type = 'general'
   limit 1;

  if v_geral_id is null then
    insert into public.chat_conversations (office_id, type, name, created_by)
    values (new.office_id, 'general', 'Geral', new.id)
    returning id into v_geral_id;
  end if;

  if v_geral_id is not null then
    insert into public.chat_conversation_members (conversation_id, user_id, role)
    values (v_geral_id, new.id, 'member')
    on conflict do nothing;
  end if;

  return new;
exception when others then
  raise warning 'chat_add_to_geral: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists chat_lawyer_join_geral on public.lawyers;
create trigger chat_lawyer_join_geral
  after insert or update of office_id on public.lawyers
  for each row execute function public.chat_add_to_geral();

-- ============================================================================
-- 5) Backfill: participantes do Geral (escritório + filiais + lawyers)
-- ============================================================================

do $$
declare
  r record;
  v_geral uuid;
  v_office uuid;
begin
  for r in
    select id, office_id
      from public.chat_conversations
     where type = 'general'
       and office_id is not null
  loop
    v_geral := r.id;
    v_office := r.office_id;

    -- Membros diretos do office
    insert into public.chat_conversation_members (conversation_id, user_id, role)
    select v_geral, om.lawyer_id, 'member'
      from public.office_members om
     where om.office_id = v_office
    on conflict do nothing;

    insert into public.chat_conversation_members (conversation_id, user_id, role)
    select v_geral, l.id, 'member'
      from public.lawyers l
     where l.office_id = v_office
    on conflict do nothing;

    -- Filiais sob esta matriz
    insert into public.chat_conversation_members (conversation_id, user_id, role)
    select v_geral, om.lawyer_id, 'member'
      from public.office_members om
      join public.offices o on o.id = om.office_id
     where o.parent_office_id = v_office
       and coalesce(o.is_active, true)
    on conflict do nothing;

    insert into public.chat_conversation_members (conversation_id, user_id, role)
    select v_geral, l.id, 'member'
      from public.lawyers l
      join public.offices o on o.id = l.office_id
     where o.parent_office_id = v_office
       and coalesce(o.is_active, true)
    on conflict do nothing;
  end loop;

  -- Cria Geral faltante para offices com membros
  for v_office in
    select distinct office_id from public.office_members where office_id is not null
    union
    select distinct office_id from public.lawyers where office_id is not null
  loop
    if not exists (
      select 1 from public.chat_conversations
       where office_id = v_office and type = 'general'
    ) then
      insert into public.chat_conversations (office_id, type, name, created_by)
      values (
        v_office,
        'general',
        'Geral',
        (select lawyer_id from public.office_members where office_id = v_office and role = 'dono' limit 1)
      )
      returning id into v_geral;

      insert into public.chat_conversation_members (conversation_id, user_id, role)
      select v_geral, om.lawyer_id, 'member'
        from public.office_members om
       where om.office_id = v_office
      on conflict do nothing;

      insert into public.chat_conversation_members (conversation_id, user_id, role)
      select v_geral, l.id, 'member'
        from public.lawyers l
       where l.office_id = v_office
      on conflict do nothing;
    end if;
  end loop;
end $$;

-- ============================================================================
-- 6) Grants
-- ============================================================================

grant select, insert, update, delete on public.chat_conversations to authenticated;
grant select, insert, update, delete on public.chat_conversation_members to authenticated;
grant select, insert on public.chat_messages to authenticated;
grant select, insert, update on public.chat_reads to authenticated;

do $$
begin
  if to_regclass('public.chat_user_prefs') is not null then
    execute 'grant select, insert, update, delete on public.chat_user_prefs to authenticated';
  end if;
end $$;

revoke execute on function public.is_participante(uuid, uuid) from public, anon;
revoke execute on function public.sou_membro_conversa(uuid) from public, anon;
revoke execute on function public.sou_admin_conversa(uuid) from public, anon;
revoke execute on function public.chat_ensure_participante(uuid) from public, anon;
revoke execute on function public.chat_office_acessivel(uuid) from public, anon;

grant execute on function public.is_participante(uuid, uuid) to authenticated;
grant execute on function public.sou_membro_conversa(uuid) to authenticated;
grant execute on function public.sou_admin_conversa(uuid) to authenticated;
grant execute on function public.chat_ensure_participante(uuid) to authenticated;
grant execute on function public.chat_office_acessivel(uuid) to authenticated;

-- ============================================================================
-- 7) Políticas RLS (drop + create)
-- ============================================================================

alter table public.chat_conversations enable row level security;
alter table public.chat_conversation_members enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_reads enable row level security;

-- ----- chat_conversations -----
drop policy if exists "chat_conv_select" on public.chat_conversations;
drop policy if exists chat_conv_select on public.chat_conversations;
create policy "chat_conv_select" on public.chat_conversations
  for select to authenticated
  using (public.is_participante(id, (select auth.uid())));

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

drop policy if exists "chat_conv_update" on public.chat_conversations;
drop policy if exists chat_conv_update on public.chat_conversations;
create policy "chat_conv_update" on public.chat_conversations
  for update to authenticated
  using (
    type = 'group'
    and public.sou_admin_conversa(id)
  )
  with check (
    type = 'group'
    and public.sou_admin_conversa(id)
  );

drop policy if exists "chat_conv_delete" on public.chat_conversations;
drop policy if exists chat_conv_delete on public.chat_conversations;
create policy "chat_conv_delete" on public.chat_conversations
  for delete to authenticated
  using (
    type = 'group'
    and public.sou_admin_conversa(id)
  );

-- ----- chat_conversation_members -----
drop policy if exists "chat_members_select" on public.chat_conversation_members;
drop policy if exists chat_members_select on public.chat_conversation_members;
create policy "chat_members_select" on public.chat_conversation_members
  for select to authenticated
  using (public.is_participante(conversation_id, (select auth.uid())));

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
           -- bootstrap: criador adiciona os 2 da privada / membros do grupo
           c.created_by = (select auth.uid())
           or public.sou_admin_conversa(conversation_id)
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
         and c.type = 'group'
         and public.sou_admin_conversa(conversation_id)
    )
  )
  with check (
    exists (
      select 1 from public.chat_conversations c
       where c.id = conversation_id
         and c.type = 'group'
         and public.sou_admin_conversa(conversation_id)
    )
  );

drop policy if exists "chat_members_delete" on public.chat_conversation_members;
drop policy if exists chat_members_delete on public.chat_conversation_members;
create policy "chat_members_delete" on public.chat_conversation_members
  for delete to authenticated
  using (
    -- sair (próprio usuário), nunca do Geral
    (
      user_id = (select auth.uid())
      and exists (
        select 1 from public.chat_conversations c
         where c.id = conversation_id
           and c.type is distinct from 'general'
      )
    )
    or
    -- admin remove outro em grupo
    (
      exists (
        select 1 from public.chat_conversations c
         where c.id = conversation_id
           and c.type = 'group'
           and public.sou_admin_conversa(conversation_id)
      )
    )
  );

-- ----- chat_messages -----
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
  );

-- ----- chat_reads -----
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

-- ----- chat_user_prefs (ocultar / silenciar) -----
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
      with check (
        user_id = (select auth.uid())
        and public.is_participante(conversation_id, (select auth.uid()))
      )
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


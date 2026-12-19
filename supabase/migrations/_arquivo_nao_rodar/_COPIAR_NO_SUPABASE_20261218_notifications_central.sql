-- Marple — Central de Notificações unificada (sininho)
-- Evolui a tabela `notifications` existente (lawyer_id/title/type/read)
-- com colunas canônicas + preferências + presença de chat + triggers.
-- Rodar no SQL Editor do Supabase (ou via CLI) antes de depender dos novos campos.

-- ============================================================================
-- 1) Garantir tabela base (ambientes novos)
-- ============================================================================

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  lawyer_id uuid not null references public.lawyers(id) on delete cascade,
  title text not null,
  type text,
  created_at timestamptz not null default now()
);

-- Colunas legadas que o app já espera
alter table public.notifications add column if not exists link text;
alter table public.notifications add column if not exists document_id uuid;
alter table public.notifications add column if not exists status text;
alter table public.notifications add column if not exists progress int;
alter table public.notifications add column if not exists read boolean not null default false;
alter table public.notifications add column if not exists office_id uuid;

-- Colunas canônicas da central
alter table public.notifications add column if not exists user_id uuid;
alter table public.notifications add column if not exists corpo text;
alter table public.notifications add column if not exists ator_id uuid;
alter table public.notifications add column if not exists ref_id text;
alter table public.notifications add column if not exists lida_em timestamptz;
alter table public.notifications add column if not exists categoria text;
alter table public.notifications add column if not exists unread_count int not null default 1;
alter table public.notifications add column if not exists meta jsonb not null default '{}'::jsonb;
alter table public.notifications add column if not exists ocultada_em timestamptz;

-- Backfill user_id a partir de lawyer_id
update public.notifications
   set user_id = lawyer_id
 where user_id is null
   and lawyer_id is not null;

-- Backfill categoria a partir de type
update public.notifications
   set categoria = case
     when type in ('chat_message', 'chat') then 'mensagens'
     when type in ('info', 'prazo_tarefa', 'task', 'task_assigned', 'task_done', 'task_due', 'task_overdue') then 'tarefas'
     else 'sistema'
   end
 where categoria is null;

-- Sync lida_em <-> read
update public.notifications
   set lida_em = coalesce(lida_em, created_at)
 where read = true and lida_em is null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'notifications_categoria_check'
  ) then
    alter table public.notifications
      add constraint notifications_categoria_check
      check (categoria is null or categoria in ('mensagens', 'tarefas', 'sistema'));
  end if;
end $$;

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc)
  where ocultada_em is null;

create index if not exists notifications_lawyer_created_idx
  on public.notifications (lawyer_id, created_at desc);

create index if not exists notifications_user_unread_idx
  on public.notifications (user_id, created_at desc)
  where read = false and ocultada_em is null;

create index if not exists notifications_chat_group_idx
  on public.notifications (user_id, type, ref_id)
  where type = 'chat_message' and read = false and ocultada_em is null;

create index if not exists notifications_ref_idx
  on public.notifications (ref_id)
  where ref_id is not null;

-- ============================================================================
-- 2) Preferências por usuário
-- ============================================================================

create table if not exists public.notification_preferences (
  user_id uuid primary key references public.lawyers(id) on delete cascade,
  mensagens boolean not null default true,
  tarefas boolean not null default true,
  sistema boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;

drop policy if exists notif_prefs_select on public.notification_preferences;
create policy notif_prefs_select on public.notification_preferences
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists notif_prefs_upsert on public.notification_preferences;
create policy notif_prefs_upsert on public.notification_preferences
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists notif_prefs_update on public.notification_preferences;
create policy notif_prefs_update on public.notification_preferences
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update on public.notification_preferences to authenticated;

-- ============================================================================
-- 3) Presença: conversa aberta na tela (skip notificação de chat)
-- ============================================================================

create table if not exists public.chat_active_views (
  user_id uuid not null references public.lawyers(id) on delete cascade,
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  updated_at timestamptz not null default now(),
  primary key (user_id, conversation_id)
);

create index if not exists chat_active_views_fresh_idx
  on public.chat_active_views (conversation_id, updated_at desc);

alter table public.chat_active_views enable row level security;

drop policy if exists chat_active_select on public.chat_active_views;
create policy chat_active_select on public.chat_active_views
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists chat_active_insert on public.chat_active_views;
create policy chat_active_insert on public.chat_active_views
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists chat_active_update on public.chat_active_views;
create policy chat_active_update on public.chat_active_views
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists chat_active_delete on public.chat_active_views;
create policy chat_active_delete on public.chat_active_views
  for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.chat_active_views to authenticated;

-- ============================================================================
-- 4) RLS em notifications
-- ============================================================================

alter table public.notifications enable row level security;

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications
  for select to authenticated
  using (coalesce(user_id, lawyer_id) = auth.uid());

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (coalesce(user_id, lawyer_id) = auth.uid())
  with check (coalesce(user_id, lawyer_id) = auth.uid());

drop policy if exists notifications_delete_own on public.notifications;
create policy notifications_delete_own on public.notifications
  for delete to authenticated
  using (coalesce(user_id, lawyer_id) = auth.uid());

-- Insert próprio (ex.: cliente cadastrado) + fan-out via security definer
drop policy if exists notifications_insert_own on public.notifications;
create policy notifications_insert_own on public.notifications
  for insert to authenticated
  with check (coalesce(user_id, lawyer_id) = auth.uid());

grant select, insert, update, delete on public.notifications to authenticated;

-- ============================================================================
-- 5) Helper: preferência ligada?
-- ============================================================================

create or replace function public.notif_pref_enabled(p_user_id uuid, p_categoria text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.notification_preferences%rowtype;
begin
  select * into v_row from public.notification_preferences where user_id = p_user_id;
  if not found then
    return true;
  end if;
  if p_categoria = 'mensagens' then return v_row.mensagens; end if;
  if p_categoria = 'tarefas' then return v_row.tarefas; end if;
  if p_categoria = 'sistema' then return v_row.sistema; end if;
  return true;
end;
$$;

-- ============================================================================
-- 6) Helper: criar notificação (fan-out seguro)
-- ============================================================================

create or replace function public.criar_notificacao(
  p_user_id uuid,
  p_titulo text,
  p_tipo text default 'info',
  p_corpo text default null,
  p_link text default null,
  p_office_id uuid default null,
  p_ator_id uuid default null,
  p_ref_id text default null,
  p_categoria text default null,
  p_document_id uuid default null,
  p_status text default 'done',
  p_progress int default 100,
  p_meta jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cat text;
  v_id uuid;
begin
  if p_user_id is null or nullif(trim(p_titulo), '') is null then
    return null;
  end if;

  v_cat := coalesce(
    nullif(p_categoria, ''),
    case
      when p_tipo in ('chat_message', 'chat') then 'mensagens'
      when p_tipo in ('info', 'prazo_tarefa', 'task', 'task_assigned', 'task_done', 'task_due', 'task_overdue') then 'tarefas'
      else 'sistema'
    end
  );

  if not public.notif_pref_enabled(p_user_id, v_cat) then
    return null;
  end if;

  insert into public.notifications (
    lawyer_id, user_id, title, type, corpo, link, office_id,
    ator_id, ref_id, categoria, document_id, status, progress,
    read, unread_count, meta, created_at
  ) values (
    p_user_id, p_user_id, p_titulo, p_tipo, p_corpo, p_link, p_office_id,
    p_ator_id, p_ref_id, v_cat, p_document_id, p_status, p_progress,
    false, 1, coalesce(p_meta, '{}'::jsonb), now()
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.criar_notificacao(
  uuid, text, text, text, text, uuid, uuid, text, text, uuid, text, int, jsonb
) from public, anon;
grant execute on function public.criar_notificacao(
  uuid, text, text, text, text, uuid, uuid, text, text, uuid, text, int, jsonb
) to authenticated, service_role;

-- ============================================================================
-- 7) Trigger chat: agrupar por conversa + skip se aberta
-- ============================================================================

create or replace function public.chat_notify_members()
returns trigger
language plpgsql
security definer
set search_path = public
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
  if to_regclass('public.notifications') is null then
    return new;
  end if;

  v_sender_name := coalesce(nullif(trim(new.sender_name), ''), 'Membro da equipe');
  v_preview := left(coalesce(new.content, ''), 120);
  v_link := '/chat?conversa=' || new.conversation_id::text;

  select office_id into v_office_id
    from public.chat_conversations
   where id = new.conversation_id;

  for v_member_id in
    select user_id
      from public.chat_conversation_members
     where conversation_id = new.conversation_id
       and user_id <> new.sender_id
  loop
    -- Skip se a conversa está aberta (heartbeat < 45s)
    if exists (
      select 1 from public.chat_active_views
       where user_id = v_member_id
         and conversation_id = new.conversation_id
         and updated_at > now() - interval '45 seconds'
    ) then
      continue;
    end if;

    if not public.notif_pref_enabled(v_member_id, 'mensagens') then
      continue;
    end if;

    -- Agrupa: uma notificação não lida por conversa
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
  end loop;

  return new;
end;
$$;

drop trigger if exists chat_msg_notify on public.chat_messages;
create trigger chat_msg_notify
  after insert on public.chat_messages
  for each row execute function public.chat_notify_members();

-- ============================================================================
-- 8) Sync leitura: chat_reads → notifications
-- ============================================================================

create or replace function public.chat_reads_mark_notifications()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.notifications
     set read = true,
         lida_em = coalesce(lida_em, now()),
         unread_count = 0
   where coalesce(user_id, lawyer_id) = new.user_id
     and type = 'chat_message'
     and ref_id = new.conversation_id::text
     and read = false
     and ocultada_em is null;
  return new;
end;
$$;

drop trigger if exists chat_reads_mark_notifs on public.chat_reads;
create trigger chat_reads_mark_notifs
  after insert or update on public.chat_reads
  for each row execute function public.chat_reads_mark_notifications();

-- ============================================================================
-- 9) Sync leitura: notifications chat → chat_reads
-- ============================================================================

create or replace function public.notifications_sync_chat_read()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conv uuid;
  v_uid uuid;
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;

  if new.type is distinct from 'chat_message' then
    return new;
  end if;

  -- Marcou como lida
  if (old.read is distinct from true) and (new.read = true) then
    v_uid := coalesce(new.user_id, new.lawyer_id);
    begin
      v_conv := nullif(new.ref_id, '')::uuid;
    exception when others then
      v_conv := null;
    end;
    if v_uid is not null and v_conv is not null then
      insert into public.chat_reads (conversation_id, user_id, last_read_at)
      values (v_conv, v_uid, now())
      on conflict (conversation_id, user_id) do update
        set last_read_at = greatest(public.chat_reads.last_read_at, excluded.last_read_at);
    end if;
  end if;

  -- Manter lida_em alinhado
  if new.read = true and new.lida_em is null then
    new.lida_em := now();
  end if;
  if new.read = false then
    new.lida_em := null;
  end if;

  return new;
end;
$$;

drop trigger if exists notifications_sync_chat_read on public.notifications;
create trigger notifications_sync_chat_read
  before update on public.notifications
  for each row execute function public.notifications_sync_chat_read();

-- ============================================================================
-- 10) Convite aceito → notificar dono + notificar quem entrou
-- ============================================================================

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

  select coalesce(nullif(trim(name), ''), email, 'Novo membro') into v_nome
    from public.lawyers where id = v_uid;

  select coalesce(nullif(trim(nome), ''), 'escritório') into v_office_nome
    from public.offices where id = v_invite.office_id;

  select owner_id into v_owner_id from public.offices where id = v_invite.office_id;
  if v_owner_id is null then
    select lawyer_id into v_owner_id
      from public.office_members
     where office_id = v_invite.office_id and role in ('dono', 'owner')
     limit 1;
  end if;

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

  perform public.criar_notificacao(
    v_uid,
    'Você entrou no ' || v_office_nome,
    'office_joined',
    'Bem-vindo(a) à equipe',
    '/equipe',
    v_invite.office_id,
    v_owner_id,
    v_invite.office_id::text,
    'sistema',
    null, 'done', 100,
    jsonb_build_object('event', 'office_joined')
  );

  return jsonb_build_object(
    'ok', true,
    'office_id', v_invite.office_id,
    'role_id', v_role_id
  );
end;
$$;

revoke all on function public.accept_office_invite(text) from public, anon;
grant execute on function public.accept_office_invite(text) to authenticated;

-- ============================================================================
-- 11) Mudança de cargo → notificar o membro
-- ============================================================================

create or replace function public.office_members_notify_role_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nome_cargo text;
  v_actor uuid := auth.uid();
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;
  if old.role_id is not distinct from new.role_id then
    return new;
  end if;

  select nome into v_nome_cargo
    from public.office_roles
   where id = new.role_id;

  perform public.criar_notificacao(
    new.lawyer_id,
    'Seu cargo foi atualizado',
    'role_changed',
    coalesce('Novo cargo: ' || v_nome_cargo, 'Seu papel no escritório mudou'),
    '/equipe',
    new.office_id,
    v_actor,
    new.role_id::text,
    'sistema',
    null, 'done', 100,
    jsonb_build_object('event', 'role_changed', 'role_id', new.role_id)
  );

  return new;
end;
$$;

drop trigger if exists office_members_role_notify on public.office_members;
create trigger office_members_role_notify
  after update of role_id on public.office_members
  for each row execute function public.office_members_notify_role_change();

-- ============================================================================
-- 12) Realtime
-- ============================================================================

alter table public.notifications replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- ============================================================================
-- 13) RPC: marcar todas como lidas / limpar (ocultar) / marcar chat por conversa
-- ============================================================================

create or replace function public.notifications_mark_all_read(p_categoria text default null)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n int;
begin
  update public.notifications
     set read = true,
         lida_em = coalesce(lida_em, now()),
         unread_count = 0
   where coalesce(user_id, lawyer_id) = auth.uid()
     and read = false
     and ocultada_em is null
     and (p_categoria is null or categoria = p_categoria);
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

create or replace function public.notifications_clear_all()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n int;
begin
  update public.notifications
     set ocultada_em = now(),
         read = true,
         lida_em = coalesce(lida_em, now())
   where coalesce(user_id, lawyer_id) = auth.uid()
     and ocultada_em is null;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

create or replace function public.notifications_mark_chat_read(p_conversation_id uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n int;
begin
  update public.notifications
     set read = true,
         lida_em = coalesce(lida_em, now()),
         unread_count = 0
   where coalesce(user_id, lawyer_id) = auth.uid()
     and type = 'chat_message'
     and ref_id = p_conversation_id::text
     and read = false
     and ocultada_em is null;
  get diagnostics v_n = row_count;

  insert into public.chat_reads (conversation_id, user_id, last_read_at)
  values (p_conversation_id, auth.uid(), now())
  on conflict (conversation_id, user_id) do update
    set last_read_at = greatest(public.chat_reads.last_read_at, excluded.last_read_at);

  return v_n;
end;
$$;

revoke all on function public.notifications_mark_all_read(text) from public, anon;
revoke all on function public.notifications_clear_all() from public, anon;
revoke all on function public.notifications_mark_chat_read(uuid) from public, anon;
grant execute on function public.notifications_mark_all_read(text) to authenticated;
grant execute on function public.notifications_clear_all() to authenticated;
grant execute on function public.notifications_mark_chat_read(uuid) to authenticated;

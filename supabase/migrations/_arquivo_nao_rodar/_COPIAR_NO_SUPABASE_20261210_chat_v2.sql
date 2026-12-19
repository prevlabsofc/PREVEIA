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

-- Verifica se o usuário pode criar grupos.
-- Não depende de public.cargos (pode não existir): usa office_members / owner.
create or replace function public.pode_criar_grupo()
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_ok boolean;
begin
  -- Legado: tabela cargos, se existir
  if to_regclass('public.cargos') is not null then
    select c.acesso_total into v_ok
      from public.lawyers l
      join public.cargos c on c.cargo = l.cargo
     where l.id = auth.uid();
    if v_ok is not null then
      return v_ok;
    end if;
  end if;

  -- Novo modelo: dono/gestor do escritório
  if exists (
    select 1
      from public.office_members om
     where om.lawyer_id = auth.uid()
       and om.role in ('dono', 'gestor')
  ) then
    return true;
  end if;

  -- Fallback: office_role = owner
  select (office_role = 'owner') into v_ok
    from public.lawyers
   where id = auth.uid();

  return coalesce(v_ok, false);
end;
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

  -- ce.office_id pode ser text (legado); conv.office_id é uuid → compara via ::text
  insert into public.chat_messages (conversation_id, sender_id, sender_name, content, created_at)
  select
    conv.id,
    ce.lawyer_id,
    ce.lawyer_name,
    ce.mensagem,
    ce.created_at
  from public.chat_escritorio ce
  join public.chat_conversations conv
    on conv.type = 'general'
   and conv.office_id::text = ce.office_id::text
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

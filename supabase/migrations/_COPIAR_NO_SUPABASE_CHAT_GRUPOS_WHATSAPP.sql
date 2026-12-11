-- Cole este arquivo INTEIRO no SQL Editor do Supabase e execute.
-- Equivalente a: supabase/migrations/20270102_chat_grupos_whatsapp.sql
-- Nao rode supabase db push / migration up neste fluxo.
-- ============================================================================
-- Marple — Chat Grupos (estilo WhatsApp)
-- Admins, foto/descrição, mensagens de sistema, hide/mute local,
-- proteções do canal Geral e RLS reforçado.
-- Idempotente. NÃO aplicar via CLI neste fluxo — copiar no SQL Editor.
-- ============================================================================

-- ============================================================================
-- 1. COLUNAS / TABELAS
-- ============================================================================

alter table public.chat_conversations
  add column if not exists description text,
  add column if not exists photo_url text;

comment on column public.chat_conversations.description is
  'Descrição opcional do grupo.';
comment on column public.chat_conversations.photo_url is
  'URL pública da foto do grupo (opcional).';

alter table public.chat_conversation_members
  add column if not exists role text not null default 'member';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chat_conversation_members_role_check'
      and conrelid = 'public.chat_conversation_members'::regclass
  ) then
    alter table public.chat_conversation_members
      add constraint chat_conversation_members_role_check
      check (role in ('admin', 'member'));
  end if;
end $$;

comment on column public.chat_conversation_members.role is
  'Papel no grupo: admin | member. No canal general não se aplica remoção.';

alter table public.chat_messages
  add column if not exists message_type text not null default 'user';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chat_messages_message_type_check'
      and conrelid = 'public.chat_messages'::regclass
  ) then
    alter table public.chat_messages
      add constraint chat_messages_message_type_check
      check (message_type in ('user', 'system'));
  end if;
end $$;

comment on column public.chat_messages.message_type is
  'user = bolha normal; system = evento do grupo (criou, adicionou, saiu...).';

-- Preferências por usuário (ocultar da lista / silenciar)
create table if not exists public.chat_user_prefs (
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  user_id         uuid not null references public.lawyers(id) on delete cascade,
  hidden_at       timestamptz,
  muted           boolean not null default false,
  updated_at      timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index if not exists chat_user_prefs_user_idx
  on public.chat_user_prefs (user_id);

comment on table public.chat_user_prefs is
  'Preferências locais: apagar conversa da minha lista (hidden_at) e silenciar.';

-- Backfill: criador de grupos existentes vira admin
update public.chat_conversation_members m
   set role = 'admin'
  from public.chat_conversations c
 where m.conversation_id = c.id
   and c.type = 'group'
   and c.created_by is not null
   and m.user_id = c.created_by
   and m.role is distinct from 'admin';

-- Grupos sem nenhum admin: promove o membro mais antigo
with sem_admin as (
  select c.id as conversation_id
    from public.chat_conversations c
   where c.type = 'group'
     and not exists (
       select 1 from public.chat_conversation_members m
        where m.conversation_id = c.id and m.role = 'admin'
     )
),
primeiro as (
  select distinct on (m.conversation_id)
         m.conversation_id, m.user_id
    from public.chat_conversation_members m
    join sem_admin s on s.conversation_id = m.conversation_id
   order by m.conversation_id, m.joined_at asc
)
update public.chat_conversation_members m
   set role = 'admin'
  from primeiro p
 where m.conversation_id = p.conversation_id
   and m.user_id = p.user_id;

-- ============================================================================
-- 2. FUNÇÕES AUXILIARES
-- ============================================================================

create or replace function public.sou_admin_conversa(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.chat_conversation_members
     where conversation_id = p_conversation_id
       and user_id = (select auth.uid())
       and role = 'admin'
  );
$$;

-- Qualquer membro do escritório pode criar grupo (estilo WhatsApp).
create or replace function public.pode_criar_grupo()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_office_id() is not null
     and (
       exists (
         select 1 from public.office_members om
          where om.lawyer_id = (select auth.uid())
            and om.office_id = public.current_office_id()
       )
       or exists (
         select 1 from public.lawyers l
          where l.id = (select auth.uid())
            and l.office_id = public.current_office_id()
       )
     );
$$;

create or replace function public.chat_nome_membro(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    nullif(trim(om.display_name), ''),
    nullif(trim(l.name), ''),
    nullif(trim(l.email), ''),
    'Alguém'
  )
  from public.lawyers l
  left join public.office_members om
    on om.lawyer_id = l.id
   and om.office_id = l.office_id
 where l.id = p_user_id
 limit 1;
$$;

create or replace function public.chat_insert_system_message(
  p_conversation_id uuid,
  p_content text,
  p_actor_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_actor uuid := coalesce(p_actor_id, auth.uid());
  v_name text;
begin
  if p_content is null or length(trim(p_content)) = 0 then
    return null;
  end if;
  v_name := public.chat_nome_membro(v_actor);
  insert into public.chat_messages (
    conversation_id, sender_id, sender_name, content, message_type
  ) values (
    p_conversation_id, v_actor, v_name, trim(p_content), 'system'
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- Contagens de não lidas: ignora mensagens de sistema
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
       left join public.chat_user_prefs pref
         on pref.conversation_id = msg.conversation_id
        and pref.user_id = (select auth.uid())
      where msg.sender_id <> (select auth.uid())
        and coalesce(msg.message_type, 'user') = 'user'
        and msg.created_at > coalesce(cr.last_read_at, '1970-01-01'::timestamptz)
        and (
          pref.hidden_at is null
          or msg.created_at > pref.hidden_at
        )
    ),
    0
  );
$$;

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
     and coalesce(msg.message_type, 'user') = 'user'
     and msg.created_at > coalesce(cr.last_read_at, '1970-01-01'::timestamptz)
   group by msg.conversation_id;
$$;

-- Notificações: pula sistema e conversas silenciadas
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

  if coalesce(new.message_type, 'user') = 'system' then
    return new;
  end if;

  begin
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
         and m.user_id <> new.sender_id
         and coalesce(p.muted, false) = false
    loop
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

      if to_regclass('public.notif_pref_enabled') is not null then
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

-- Sucessão automática: se o último admin sai, o mais antigo restante vira admin
create or replace function public.chat_after_member_leave()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type text;
  v_admins int;
  v_next uuid;
begin
  select type into v_type
    from public.chat_conversations
   where id = old.conversation_id;

  if v_type is distinct from 'group' then
    return old;
  end if;

  if old.role is distinct from 'admin' then
    return old;
  end if;

  select count(*) into v_admins
    from public.chat_conversation_members
   where conversation_id = old.conversation_id
     and role = 'admin';

  if v_admins > 0 then
    return old;
  end if;

  select user_id into v_next
    from public.chat_conversation_members
   where conversation_id = old.conversation_id
   order by joined_at asc
   limit 1;

  if v_next is not null then
    update public.chat_conversation_members
       set role = 'admin'
     where conversation_id = old.conversation_id
       and user_id = v_next;
  end if;

  return old;
end;
$$;

drop trigger if exists chat_member_leave_admin on public.chat_conversation_members;
create trigger chat_member_leave_admin
  after delete on public.chat_conversation_members
  for each row execute function public.chat_after_member_leave();

-- ============================================================================
-- 3. RPCs DE GRUPO
-- ============================================================================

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
  v_me uuid := auth.uid();
  v_conv_id uuid;
  v_nome text := nullif(trim(p_name), '');
  v_id uuid;
  v_ids uuid[];
begin
  if v_me is null then
    raise exception 'Não autenticado';
  end if;
  if v_nome is null then
    raise exception 'Nome do grupo é obrigatório';
  end if;
  if p_office_id is null or p_office_id is distinct from public.current_office_id() then
    raise exception 'Escritório inválido';
  end if;
  if not public.pode_criar_grupo() then
    raise exception 'Sem permissão para criar grupo';
  end if;

  v_ids := array(
    select distinct x
      from unnest(coalesce(p_member_ids, '{}'::uuid[])) as x
     where x is not null and x <> v_me
  );

  if coalesce(array_length(v_ids, 1), 0) < 1 then
    raise exception 'Selecione ao menos um participante';
  end if;

  -- Todos devem ser do escritório
  if exists (
    select 1 from unnest(v_ids) as x
    where not exists (
      select 1 from public.lawyers l
       where l.id = x and l.office_id = p_office_id
    )
    and not exists (
      select 1 from public.office_members om
       where om.lawyer_id = x and om.office_id = p_office_id
    )
  ) then
    raise exception 'Participante fora do escritório';
  end if;

  insert into public.chat_conversations (
    office_id, type, name, description, photo_url, created_by
  ) values (
    p_office_id, 'group', v_nome, nullif(trim(coalesce(p_description, '')), ''),
    nullif(trim(coalesce(p_photo_url, '')), ''), v_me
  )
  returning id into v_conv_id;

  insert into public.chat_conversation_members (conversation_id, user_id, role)
  values (v_conv_id, v_me, 'admin');

  insert into public.chat_conversation_members (conversation_id, user_id, role)
  select v_conv_id, x, 'member'
    from unnest(v_ids) as x
  on conflict do nothing;

  perform public.chat_insert_system_message(
    v_conv_id,
    public.chat_nome_membro(v_me) || ' criou o grupo',
    v_me
  );

  return v_conv_id;
end;
$$;

create or replace function public.chat_add_group_members(
  p_conversation_id uuid,
  p_member_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_conv public.chat_conversations%rowtype;
  v_id uuid;
  v_names text[] := '{}';
  v_nome text;
begin
  if v_me is null then raise exception 'Não autenticado'; end if;

  select * into v_conv from public.chat_conversations where id = p_conversation_id;
  if not found then raise exception 'Conversa não encontrada'; end if;
  if v_conv.type is distinct from 'group' then
    raise exception 'Só é possível adicionar em grupos';
  end if;
  if not public.sou_admin_conversa(p_conversation_id) then
    raise exception 'Apenas administradores podem adicionar participantes';
  end if;

  for v_id in
    select distinct x from unnest(coalesce(p_member_ids, '{}'::uuid[])) as x
     where x is not null
       and x <> v_me
       and (
         exists (select 1 from public.lawyers l where l.id = x and l.office_id = v_conv.office_id)
         or exists (select 1 from public.office_members om where om.lawyer_id = x and om.office_id = v_conv.office_id)
       )
       and not exists (
         select 1 from public.chat_conversation_members m
          where m.conversation_id = p_conversation_id and m.user_id = x
       )
  loop
    insert into public.chat_conversation_members (conversation_id, user_id, role)
    values (p_conversation_id, v_id, 'member')
    on conflict do nothing;
    v_nome := public.chat_nome_membro(v_id);
    v_names := array_append(v_names, v_nome);
  end loop;

  if coalesce(array_length(v_names, 1), 0) > 0 then
    perform public.chat_insert_system_message(
      p_conversation_id,
      public.chat_nome_membro(v_me) || ' adicionou ' || array_to_string(v_names, ', '),
      v_me
    );
  end if;
end;
$$;

create or replace function public.chat_remove_group_member(
  p_conversation_id uuid,
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_conv public.chat_conversations%rowtype;
  v_target_name text;
  v_me_name text;
  v_leaving boolean;
begin
  if v_me is null then raise exception 'Não autenticado'; end if;
  if p_user_id is null then raise exception 'Participante inválido'; end if;

  select * into v_conv from public.chat_conversations where id = p_conversation_id;
  if not found then raise exception 'Conversa não encontrada'; end if;

  if v_conv.type = 'general' then
    raise exception 'Não é possível remover participantes do Geral';
  end if;
  if v_conv.type is distinct from 'group' then
    raise exception 'Operação válida apenas em grupos';
  end if;

  if not exists (
    select 1 from public.chat_conversation_members
     where conversation_id = p_conversation_id and user_id = p_user_id
  ) then
    raise exception 'Participante não está no grupo';
  end if;

  v_leaving := (p_user_id = v_me);

  if not v_leaving and not public.sou_admin_conversa(p_conversation_id) then
    raise exception 'Apenas administradores podem remover participantes';
  end if;

  if not v_leaving and not public.sou_membro_conversa(p_conversation_id) then
    raise exception 'Sem permissão';
  end if;

  v_target_name := public.chat_nome_membro(p_user_id);
  v_me_name := public.chat_nome_membro(v_me);

  -- Mensagem de sistema ANTES de remover (ainda é membro / admin)
  if v_leaving then
    perform public.chat_insert_system_message(
      p_conversation_id,
      v_me_name || ' saiu',
      v_me
    );
  else
    perform public.chat_insert_system_message(
      p_conversation_id,
      v_me_name || ' removeu ' || v_target_name,
      v_me
    );
  end if;

  delete from public.chat_conversation_members
   where conversation_id = p_conversation_id
     and user_id = p_user_id;
end;
$$;

create or replace function public.chat_set_group_admin(
  p_conversation_id uuid,
  p_user_id uuid,
  p_is_admin boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_conv public.chat_conversations%rowtype;
  v_admins int;
begin
  if v_me is null then raise exception 'Não autenticado'; end if;

  select * into v_conv from public.chat_conversations where id = p_conversation_id;
  if not found then raise exception 'Conversa não encontrada'; end if;
  if v_conv.type is distinct from 'group' then
    raise exception 'Operação válida apenas em grupos';
  end if;
  if not public.sou_admin_conversa(p_conversation_id) then
    raise exception 'Apenas administradores podem alterar papéis';
  end if;

  if not exists (
    select 1 from public.chat_conversation_members
     where conversation_id = p_conversation_id and user_id = p_user_id
  ) then
    raise exception 'Participante não está no grupo';
  end if;

  if not p_is_admin then
    select count(*) into v_admins
      from public.chat_conversation_members
     where conversation_id = p_conversation_id and role = 'admin';
    if v_admins <= 1 then
      -- Impede ficar sem admin; se for o único, falha
      if exists (
        select 1 from public.chat_conversation_members
         where conversation_id = p_conversation_id
           and user_id = p_user_id
           and role = 'admin'
      ) then
        raise exception 'O grupo precisa de ao menos um administrador';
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
        public.chat_nome_membro(v_me) || ' promoveu ' || public.chat_nome_membro(p_user_id) || ' a admin'
      else
        public.chat_nome_membro(v_me) || ' removeu ' || public.chat_nome_membro(p_user_id) || ' de admin'
    end,
    v_me
  );
end;
$$;

create or replace function public.chat_update_group(
  p_conversation_id uuid,
  p_name text default null,
  p_photo_url text default null,
  p_description text default null,
  p_clear_photo boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_conv public.chat_conversations%rowtype;
  v_nome text;
begin
  if v_me is null then raise exception 'Não autenticado'; end if;

  select * into v_conv from public.chat_conversations where id = p_conversation_id;
  if not found then raise exception 'Conversa não encontrada'; end if;
  if v_conv.type is distinct from 'group' then
    raise exception 'Só grupos podem ser editados assim';
  end if;
  if not public.sou_admin_conversa(p_conversation_id) then
    raise exception 'Apenas administradores podem editar o grupo';
  end if;

  v_nome := case
    when p_name is null then v_conv.name
    else nullif(trim(p_name), '')
  end;
  if v_nome is null then
    raise exception 'Nome do grupo é obrigatório';
  end if;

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
         updated_at = now()
   where id = p_conversation_id;

  if p_name is not null and v_nome is distinct from v_conv.name then
    perform public.chat_insert_system_message(
      p_conversation_id,
      public.chat_nome_membro(v_me) || ' alterou o nome do grupo para "' || v_nome || '"',
      v_me
    );
  end if;
end;
$$;

create or replace function public.chat_delete_group(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_conv public.chat_conversations%rowtype;
begin
  if v_me is null then raise exception 'Não autenticado'; end if;

  select * into v_conv from public.chat_conversations where id = p_conversation_id;
  if not found then raise exception 'Conversa não encontrada'; end if;
  if v_conv.type = 'general' then
    raise exception 'O canal Geral não pode ser excluído';
  end if;
  if v_conv.type is distinct from 'group' then
    raise exception 'Só grupos podem ser excluídos';
  end if;
  if not public.sou_admin_conversa(p_conversation_id) then
    raise exception 'Apenas administradores podem excluir o grupo';
  end if;

  delete from public.chat_conversations where id = p_conversation_id;
end;
$$;

create or replace function public.chat_hide_conversation(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'Não autenticado'; end if;
  if not public.sou_membro_conversa(p_conversation_id)
     and not exists (
       select 1 from public.chat_conversations c
        where c.id = p_conversation_id and c.type = 'general'
          and c.office_id = public.current_office_id()
     )
  then
    raise exception 'Sem permissão';
  end if;

  insert into public.chat_user_prefs (conversation_id, user_id, hidden_at, updated_at)
  values (p_conversation_id, v_me, now(), now())
  on conflict (conversation_id, user_id) do update
    set hidden_at = now(),
        updated_at = now();
end;
$$;

create or replace function public.chat_set_muted(
  p_conversation_id uuid,
  p_muted boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'Não autenticado'; end if;
  if not public.sou_membro_conversa(p_conversation_id)
     and not exists (
       select 1 from public.chat_conversations c
        where c.id = p_conversation_id and c.type = 'general'
          and c.office_id = public.current_office_id()
     )
  then
    raise exception 'Sem permissão';
  end if;

  insert into public.chat_user_prefs (conversation_id, user_id, muted, updated_at)
  values (p_conversation_id, v_me, coalesce(p_muted, false), now())
  on conflict (conversation_id, user_id) do update
    set muted = coalesce(p_muted, false),
        updated_at = now();
end;
$$;

-- ============================================================================
-- 4. RLS
-- ============================================================================

alter table public.chat_user_prefs enable row level security;

grant select, insert, update, delete on public.chat_user_prefs to authenticated;
grant update, delete on public.chat_conversations to authenticated;
grant update on public.chat_conversation_members to authenticated;

drop policy if exists chat_user_prefs_select on public.chat_user_prefs;
create policy chat_user_prefs_select on public.chat_user_prefs
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists chat_user_prefs_insert on public.chat_user_prefs;
create policy chat_user_prefs_insert on public.chat_user_prefs
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists chat_user_prefs_update on public.chat_user_prefs;
create policy chat_user_prefs_update on public.chat_user_prefs
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists chat_user_prefs_delete on public.chat_user_prefs;
create policy chat_user_prefs_delete on public.chat_user_prefs
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Conversas: update só admin de grupo (nome/foto/desc)
drop policy if exists "chat_conv_update" on public.chat_conversations;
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

-- Delete grupo: só admin; general nunca
drop policy if exists "chat_conv_delete" on public.chat_conversations;
create policy "chat_conv_delete" on public.chat_conversations
  for delete to authenticated
  using (
    type = 'group'
    and public.sou_admin_conversa(id)
  );

-- Insert conversa: qualquer membro do office pode criar private/group
drop policy if exists "chat_conv_insert" on public.chat_conversations;
create policy "chat_conv_insert" on public.chat_conversations
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and office_id = public.current_office_id()
    and (
      type = 'private'
      or (type = 'group' and public.pode_criar_grupo())
    )
  );

-- Membros: select permanece; insert/update/delete reforçados
drop policy if exists "chat_members_insert" on public.chat_conversation_members;
create policy "chat_members_insert" on public.chat_conversation_members
  for insert to authenticated
  with check (
    exists (
      select 1 from public.chat_conversations c
       where c.id = conversation_id
         and c.office_id = public.current_office_id()
         and c.type is distinct from 'general'
         and (
           c.created_by = (select auth.uid())
           or public.sou_admin_conversa(conversation_id)
         )
    )
    and (
      exists (
        select 1 from public.lawyers l
         where l.id = user_id and l.office_id = public.current_office_id()
      )
      or exists (
        select 1 from public.office_members om
         where om.lawyer_id = user_id and om.office_id = public.current_office_id()
      )
    )
  );

drop policy if exists "chat_members_update" on public.chat_conversation_members;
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
create policy "chat_members_delete" on public.chat_conversation_members
  for delete to authenticated
  using (
    -- sair do grupo (próprio usuário), nunca do Geral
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

-- Mensagens: participantes leem/enviam; sistema também via sender = auth.uid()
drop policy if exists "chat_messages_insert" on public.chat_messages;
create policy "chat_messages_insert" on public.chat_messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.sou_membro_conversa(conversation_id)
    and coalesce(message_type, 'user') in ('user', 'system')
  );

-- ============================================================================
-- 5. REALTIME prefs
-- ============================================================================

alter table public.chat_user_prefs replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'chat_user_prefs'
  ) then
    alter publication supabase_realtime add table public.chat_user_prefs;
  end if;
end $$;

-- ============================================================================
-- 6. PRIVILEGES
-- ============================================================================

revoke execute on function public.sou_admin_conversa(uuid) from public, anon;
revoke execute on function public.chat_nome_membro(uuid) from public, anon;
revoke execute on function public.chat_insert_system_message(uuid, text, uuid) from public, anon;
revoke execute on function public.chat_create_group(uuid, text, uuid[], text, text) from public, anon;
revoke execute on function public.chat_add_group_members(uuid, uuid[]) from public, anon;
revoke execute on function public.chat_remove_group_member(uuid, uuid) from public, anon;
revoke execute on function public.chat_set_group_admin(uuid, uuid, boolean) from public, anon;
revoke execute on function public.chat_update_group(uuid, text, text, text, boolean) from public, anon;
revoke execute on function public.chat_delete_group(uuid) from public, anon;
revoke execute on function public.chat_hide_conversation(uuid) from public, anon;
revoke execute on function public.chat_set_muted(uuid, boolean) from public, anon;

grant execute on function public.sou_admin_conversa(uuid) to authenticated;
grant execute on function public.pode_criar_grupo() to authenticated;
grant execute on function public.chat_create_group(uuid, text, uuid[], text, text) to authenticated;
grant execute on function public.chat_add_group_members(uuid, uuid[]) to authenticated;
grant execute on function public.chat_remove_group_member(uuid, uuid) to authenticated;
grant execute on function public.chat_set_group_admin(uuid, uuid, boolean) to authenticated;
grant execute on function public.chat_update_group(uuid, text, text, text, boolean) to authenticated;
grant execute on function public.chat_delete_group(uuid) to authenticated;
grant execute on function public.chat_hide_conversation(uuid) to authenticated;
grant execute on function public.chat_set_muted(uuid, boolean) to authenticated;
grant execute on function public.chat_unread_total() to authenticated;
grant execute on function public.chat_unread_per_conv() to authenticated;


-- Marple — amplia notifications_type_check com todos os tipos usados pelo app.
-- Também torna o trigger de chat resiliente: falha na notificação NÃO reverte a mensagem.

-- ============================================================================
-- 1) Constraint de type
-- ============================================================================

alter table public.notifications drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check
  check (
    type is null
    or type in (
      'chat_message',
      'chat',
      'task_assigned',
      'task_done',
      'task_due',
      'task_overdue',
      'task',
      'prazo_tarefa',
      'invite_accepted',
      'office_joined',
      'office_invite',
      'role_changed',
      'petition_generated',
      'client_created',
      'lembrete_contato',
      'success',
      'warning',
      'info',
      'error',
      'cota',
      'aprovacao_cliente'
    )
  );

comment on constraint notifications_type_check on public.notifications is
  'Tipos canônicos de notificação (lib/notifications.ts → NOTIFICATION_TYPES).';

-- ============================================================================
-- 2) Trigger chat: soft-fail em notificação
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

  begin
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
    -- Notificação não pode impedir o envio da mensagem de chat
    raise warning 'chat_notify_members falhou (mensagem preservada): %', sqlerrm;
  end;

  return new;
end;
$$;

drop trigger if exists chat_msg_notify on public.chat_messages;
create trigger chat_msg_notify
  after insert on public.chat_messages
  for each row execute function public.chat_notify_members();

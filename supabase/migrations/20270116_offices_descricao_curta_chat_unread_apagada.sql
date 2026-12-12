-- Descrição curta do escritório (resumo na sidebar) + não lidas ignoram mensagens apagadas.

-- ---------------------------------------------------------------------------
-- 1) offices.descricao_curta
-- ---------------------------------------------------------------------------
alter table public.offices
  add column if not exists descricao_curta text;

comment on column public.offices.descricao_curta is
  'Frase/resumo opcional (até ~60 chars) exibida no topo da sidebar; se preenchida, substitui a linha automática.';

-- ---------------------------------------------------------------------------
-- 2) chat_unread_*: ignora mensagens com apagada_em
-- ---------------------------------------------------------------------------
create or replace function public.chat_unread_total()
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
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
        and msg.apagada_em is null
        and msg.created_at > coalesce(cr.last_read_at, '1970-01-01'::timestamptz)
        and (
          coalesce(pref.oculta_em, pref.hidden_at) is null
          or msg.created_at > coalesce(pref.oculta_em, pref.hidden_at)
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
set search_path = public, pg_temp
as $$
  select msg.conversation_id, count(msg.id) as unread_count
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
     and msg.apagada_em is null
     and msg.created_at > coalesce(cr.last_read_at, '1970-01-01'::timestamptz)
     and (
       coalesce(pref.oculta_em, pref.hidden_at) is null
       or msg.created_at > coalesce(pref.oculta_em, pref.hidden_at)
     )
   group by msg.conversation_id;
$$;

grant execute on function public.chat_unread_total() to authenticated;
grant execute on function public.chat_unread_per_conv() to authenticated;

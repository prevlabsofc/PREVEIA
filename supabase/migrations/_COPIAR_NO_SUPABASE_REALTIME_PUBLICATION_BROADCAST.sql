-- Cole no Supabase Dashboard → SQL Editor (não usar db push neste fluxo).
-- Reduz WAL do Realtime: remove tabelas de chat/equipe da publicação; mantém notifications.
--
-- Inventário após executar:
--   select schemaname, tablename from pg_publication_tables where pubname = 'supabase_realtime' order by tablename;

do $$
declare
  t text;
  tables_to_drop text[] := array[
    'chat_messages',
    'chat_reads',
    'chat_conversations',
    'chat_conversation_members',
    'office_members',
    'chat_user_prefs',
    'chat_escritorio'
  ];
begin
  foreach t in array tables_to_drop
  loop
    if exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = t
    ) then
      execute format('alter publication supabase_realtime drop table public.%I', t);
    end if;
  end loop;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
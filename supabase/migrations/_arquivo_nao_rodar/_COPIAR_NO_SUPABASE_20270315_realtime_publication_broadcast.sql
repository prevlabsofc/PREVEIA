-- Reduz leitura de WAL do Realtime: chat/equipe migrados para Broadcast + Presence no app.
-- Mantém postgres_changes SOMENTE em notifications (sininho).
--
-- Inventário (rodar no SQL Editor após aplicar):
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
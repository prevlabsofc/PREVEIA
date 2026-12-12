-- F0-04 — Publicação Realtime enxuta (reduz leituras de WAL).
--
-- Contexto: o app migrou chat para Broadcast + Presence (sem postgres_changes).
-- Inventário no código (única tabela ainda em postgres_changes):
--   • public.notifications — NotificationBell, filtro lawyer_id=eq.{userId}
--
-- Removidas da publicação (não há mais .on('postgres_changes') no app):
--   chat_messages, chat_reads, chat_conversations, chat_conversation_members,
--   office_members, chat_user_prefs, chat_escritorio
--
-- Ficam em supabase_realtime:
--   • notifications — sininho / toasts (1 canal por usuário, com filtro)
--
-- Conferir após colar no SQL Editor:
--   select schemaname, tablename
--   from pg_publication_tables
--   where pubname = 'supabase_realtime'
--   order by tablename;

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

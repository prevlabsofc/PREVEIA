-- Índice parcial para chat_unread_per_conv / contagem de não lidas
-- (conversation_id, created_at WHERE apagada_em IS NULL). Idempotente.
-- Copiar e executar no SQL Editor do Supabase.

create index if not exists chat_messages_unread_alive_idx
  on public.chat_messages (conversation_id, created_at)
  where apagada_em is null;

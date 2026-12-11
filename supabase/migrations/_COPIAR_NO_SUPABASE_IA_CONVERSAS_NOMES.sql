-- Copiar e colar no SQL Editor do Supabase (IA Geral — nomes das conversas).
-- Idempotente.

alter table public.ia_conversations
  add column if not exists title_locked boolean not null default false;

alter table public.ia_conversations
  add column if not exists pinned boolean not null default false;

alter table public.ia_conversations
  add column if not exists pinned_at timestamptz;

alter table public.ia_conversations
  add column if not exists conversation_type text;

alter table public.ia_conversations
  add column if not exists document_generated boolean not null default false;

create index if not exists ia_conversations_lawyer_pinned_updated_idx
  on public.ia_conversations (lawyer_id, pinned desc, pinned_at desc nulls last, updated_at desc);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'ia_conversations_conversation_type_chk'
  ) then
    alter table public.ia_conversations
      add constraint ia_conversations_conversation_type_chk
      check (
        conversation_type is null
        or conversation_type in ('peticao', 'busca', 'duvida')
      );
  end if;
end $$;

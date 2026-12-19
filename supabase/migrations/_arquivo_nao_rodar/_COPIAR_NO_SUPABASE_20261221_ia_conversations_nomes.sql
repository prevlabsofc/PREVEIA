-- Marple / PrevEIA — IA Geral: nomes de conversas (título, pin, tipo, selo Gerada)
-- Rodar no SQL Editor do Supabase se a migration automática não for aplicada.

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

comment on column public.ia_conversations.title_locked is
  'Quando true, o título foi renomeado pelo usuário e não deve ser sobrescrito automaticamente.';
comment on column public.ia_conversations.conversation_type is
  'peticao | busca | duvida — usado para ícone e geração de título.';
comment on column public.ia_conversations.document_generated is
  'True quando uma petição/documento foi gerado nesta conversa (selo Gerada).';

-- Índice para listagem: fixadas no topo, depois mais recentes.
create index if not exists ia_conversations_lawyer_pinned_updated_idx
  on public.ia_conversations (lawyer_id, pinned desc, pinned_at desc nulls last, updated_at desc);

-- Valores inválidos de tipo → null (defensivo).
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

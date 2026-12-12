-- =====================================================================
-- COPIAR E COLAR NO SUPABASE SQL EDITOR
-- Espelho de: 20261216_F_documento_versoes.sql
-- NÃO rode via CLI neste fluxo — cole manualmente no Dashboard.
-- =====================================================================
-- ============================================================================
-- Marple — Versões de documento (F1-08 / Prompt F — editor tipo Word)
-- Histórico de conteúdo (manual ou via chat IA) ligado a public.documents.
-- Idempotente. NÃO aplica sozinho: use _COPIAR_NO_SUPABASE_20261216_F_documento_versoes.sql
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Tabela de versões
-- ---------------------------------------------------------------------------

create table if not exists public.documento_versoes (
  id            uuid primary key default gen_random_uuid(),
  document_id   uuid not null references public.documents(id) on delete cascade,
  lawyer_id     uuid not null references public.lawyers(id) on delete cascade,
  office_id     uuid references public.offices(id) on delete set null,
  -- HTML do editor (TipTap). Edição manual NÃO consome cota de mensagens.
  conteudo      text not null default '',
  -- Origem da versão: edição à mão ou pedido via chat do editor
  origem        text not null default 'manual'
                check (origem in ('manual', 'chat')),
  -- Rótulo opcional (ex.: "Antes do chat", "Restaurado")
  rotulo        text,
  created_at    timestamptz not null default now()
);

create index if not exists documento_versoes_doc_idx
  on public.documento_versoes (document_id, created_at desc);

create index if not exists documento_versoes_lawyer_idx
  on public.documento_versoes (lawyer_id, created_at desc);

create index if not exists documento_versoes_office_idx
  on public.documento_versoes (office_id, created_at desc)
  where office_id is not null;

comment on table public.documento_versoes is
  'Snapshots do documento no editor Word-like. origem=manual (sem cota) | chat (1 mensagem via cota quando integrado).';

comment on column public.documento_versoes.conteudo is
  'HTML tipado do TipTap. Round-trip DOCX via mammoth/docx perde formatações avançadas do Word.';

comment on column public.documento_versoes.origem is
  'manual = edição à mão (não consome cota); chat = alteração pedida no chat do editor (contará 1 mensagem).';

-- ---------------------------------------------------------------------------
-- 2) RLS
-- ---------------------------------------------------------------------------

alter table public.documento_versoes enable row level security;

grant select, insert, update, delete on public.documento_versoes to authenticated;

drop policy if exists documento_versoes_select on public.documento_versoes;
create policy documento_versoes_select on public.documento_versoes
  for select to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
  );

drop policy if exists documento_versoes_insert on public.documento_versoes;
create policy documento_versoes_insert on public.documento_versoes
  for insert to authenticated
  with check (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  );

drop policy if exists documento_versoes_update on public.documento_versoes;
create policy documento_versoes_update on public.documento_versoes
  for update to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  )
  with check (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  );

drop policy if exists documento_versoes_delete on public.documento_versoes;
create policy documento_versoes_delete on public.documento_versoes
  for delete to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  );

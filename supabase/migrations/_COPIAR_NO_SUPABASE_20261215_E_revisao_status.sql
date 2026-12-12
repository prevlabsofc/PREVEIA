-- =====================================================================
-- COPIAR E COLAR NO SUPABASE SQL EDITOR
-- Espelho de: 20261215_E_revisao_status.sql
-- NÃO rode via CLI neste fluxo — cole manualmente no Dashboard.
-- =====================================================================
-- ============================================================================
-- Marple — F1-09 / F1-10: status de revisão do documento (PROMPT E)
-- Estados: pendente | em_revisao | revisado | erro
-- Fase 1: ao gerar (status = generated), marca revisado (revisão IA entra na Fase 3).
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

alter table public.documents
  add column if not exists revisao_status text;

-- Default para linhas novas (após backfill)
do $$
begin
  alter table public.documents
    alter column revisao_status set default 'pendente';
exception
  when others then null;
end $$;

-- CHECK (idempotente: drop + add)
alter table public.documents
  drop constraint if exists documents_revisao_status_check;

alter table public.documents
  add constraint documents_revisao_status_check
  check (
    revisao_status is null
    or revisao_status in ('pendente', 'em_revisao', 'revisado', 'erro')
  );

comment on column public.documents.revisao_status is
  'Revisão pós-geração: pendente | em_revisao | revisado | erro. Download só com revisado.';

-- Documentos já gerados / existentes liberados para download
update public.documents
set revisao_status = 'revisado'
where revisao_status is null
  and lower(coalesce(status, '')) in ('generated', 'extracted', 'uploaded', 'pronta', 'pronto');

update public.documents
set revisao_status = 'pendente'
where revisao_status is null;

-- ---------------------------------------------------------------------------
-- Ponte Fase 1 → Fase 3: ao persistir geração, libera download (revisado).
-- Fase 3 trocará este fluxo por em_revisao → revisão IA → revisado|erro.
-- ---------------------------------------------------------------------------

create or replace function public.trg_documents_revisao_apos_geracao()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if new.status is not null
     and lower(new.status) = 'generated'
     and coalesce(new.revisao_status, 'pendente') in ('pendente', 'em_revisao')
  then
    -- Fase 1: sem revisão IA ainda — libera. Fase 3: setar em_revisao aqui.
    new.revisao_status := 'revisado';
  end if;

  if new.revisao_status is null then
    new.revisao_status := 'pendente';
  end if;

  return new;
end;
$$;

drop trigger if exists documents_revisao_apos_geracao on public.documents;
create trigger documents_revisao_apos_geracao
  before insert or update of status, revisao_status
  on public.documents
  for each row
  execute function public.trg_documents_revisao_apos_geracao();

create index if not exists documents_revisao_status_idx
  on public.documents (revisao_status)
  where revisao_status is not null;


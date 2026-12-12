-- ============================================================================
-- Marple — FASE 3 · PROMPT M: revisão pós-geração (em_revisao → revisado|erro)
-- Substitui o atalho da Fase 1 que liberava download imediatamente.
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

alter table public.documents
  add column if not exists revisao_pontos jsonb;

comment on column public.documents.revisao_pontos is
  'Pontos de atenção da revisão IA (Prompt M): [{gravidade,trecho,problema,sugestao,fonte}].';

create or replace function public.trg_documents_revisao_apos_geracao()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if new.status is not null
     and lower(new.status) = 'generated'
     and coalesce(new.revisao_status, 'pendente') in ('pendente')
  then
    -- Fase 3: inicia revisão IA em segundo plano (código seta em_revisao e depois revisado|erro).
    new.revisao_status := 'em_revisao';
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

-- =====================================================================
-- COPIAR E COLAR NO SUPABASE SQL EDITOR
-- Espelho de: 20261219_L_peticao_modo.sql
-- NÃO rode via CLI neste fluxo — cole manualmente no Dashboard.
-- =====================================================================
-- ============================================================================
-- Marple — FASE 3 / PROMPT L: modo de geração de petição por escritório
-- peticao_modo: 'sonnet' (fluxo atual) | 'hibrido' (pipeline extrair→plano→redação)
-- Default 'sonnet' — não altera comportamento até ativação explícita.
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

alter table public.offices
  add column if not exists peticao_modo text;

alter table public.offices
  alter column peticao_modo set default 'sonnet';

update public.offices
set peticao_modo = 'sonnet'
where peticao_modo is null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'offices_peticao_modo_check'
  ) then
    alter table public.offices
      add constraint offices_peticao_modo_check
      check (peticao_modo in ('sonnet', 'hibrido'));
  end if;
end $$;

comment on column public.offices.peticao_modo is
  'Modo de geração de petição: sonnet (fluxo atual) | hibrido (pipeline Prompt L). Default sonnet.';

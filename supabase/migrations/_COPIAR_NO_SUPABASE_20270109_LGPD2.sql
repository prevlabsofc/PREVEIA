-- ============================================================================
-- Marple — LGPD-2: ação no log de acesso a documentos sensíveis
-- Idempotente. NÃO aplicar via CLI — use _COPIAR_NO_SUPABASE_20270109_LGPD2.sql
-- ============================================================================

alter table public.lgpd_acesso_documentos_log
  add column if not exists acao text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'lgpd_acesso_documentos_log_acao_check'
  ) then
    alter table public.lgpd_acesso_documentos_log
      add constraint lgpd_acesso_documentos_log_acao_check
      check (acao is null or acao in ('visualizacao', 'download'));
  end if;
end $$;

update public.lgpd_acesso_documentos_log
   set acao = 'visualizacao'
 where acao is null;

comment on column public.lgpd_acesso_documentos_log.acao is
  'visualizacao ou download de documento classificado como sensível (LGPD-2).';

comment on column public.lawyers.termos_versao is
  'Versão dos Termos, Política de Privacidade e DPA aceita (ex.: 2026-12-13).';

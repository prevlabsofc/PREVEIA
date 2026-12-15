-- ============================================================================
-- Amplia origem de documento_versoes: gerado | manual | chat | correcao_automatica | restaurado
-- Idempotente. NÃO aplica sozinho: use _COPIAR_NO_SUPABASE_20270353_documento_versoes_origem.sql
-- ============================================================================

do $$
begin
  if exists (
    select 1
    from information_schema.tables
    where table_schema = 'public'
      and table_name = 'documento_versoes'
  ) then
    alter table public.documento_versoes
      drop constraint if exists documento_versoes_origem_check;

    alter table public.documento_versoes
      add constraint documento_versoes_origem_check
      check (origem in (
        'gerado',
        'manual',
        'chat',
        'correcao_automatica',
        'restaurado'
      ));

    comment on column public.documento_versoes.origem is
      'gerado | manual (edição) | chat | correcao_automatica | restaurado';
  end if;
end $$;

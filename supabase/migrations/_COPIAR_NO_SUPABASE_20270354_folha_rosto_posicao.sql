-- Folha de rosto universal: posição capa|separada + persistência das partes.
-- Não rodar daqui — aplicar manualmente no Supabase (cópia _COPIAR_NO_SUPABASE_).

alter table public.documents
  add column if not exists folha_rosto_posicao text
    check (folha_rosto_posicao is null or folha_rosto_posicao in ('capa', 'separada'))
    default 'separada',
  add column if not exists folha_rosto_conteudo jsonb,
  add column if not exists folha_rosto_docx_path text,
  add column if not exists folha_rosto_atualizada_em timestamptz;

comment on column public.documents.folha_rosto_posicao is
  'Posição da folha: capa (1ª página do mesmo arquivo) ou separada (arquivo próprio). Padrão separada.';
comment on column public.documents.folha_rosto_conteudo is
  'Conteúdo estruturado/HTML da folha de rosto (JSON do editor).';
comment on column public.documents.folha_rosto_docx_path is
  'Caminho no Storage do .docx da folha (parte separada).';
comment on column public.documents.folha_rosto_atualizada_em is
  'Última atualização da folha de rosto.';

alter table public.lawyers
  add column if not exists folha_rosto_posicao text
    check (folha_rosto_posicao is null or folha_rosto_posicao in ('capa', 'separada'));

comment on column public.lawyers.folha_rosto_posicao is
  'Preferência do advogado: capa | separada. Null = herda do escritório ou padrão separada.';

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'offices'
  ) then
    alter table public.offices
      add column if not exists folha_rosto_posicao text
        check (folha_rosto_posicao is null or folha_rosto_posicao in ('capa', 'separada'))
        default 'separada';
    comment on column public.offices.folha_rosto_posicao is
      'Preferência padrão do escritório para folha de rosto (capa|separada).';
  end if;
end $$;

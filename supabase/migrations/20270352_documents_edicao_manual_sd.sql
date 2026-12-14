-- Edição manual Seguro-Defeso: versão original + flag.
-- App também persiste HTML em form_data (_sd_*) até esta migration ser aplicada
-- e o código passar a preferir as colunas.

alter table public.documents
  add column if not exists content_original text,
  add column if not exists content_html text,
  add column if not exists folha_html text,
  add column if not exists folha_html_original text,
  add column if not exists editado_manualmente boolean not null default false;

comment on column public.documents.content_original is
  'Conteúdo gerado original (petição) antes de edição manual Word.';
comment on column public.documents.content_html is
  'HTML editado da petição (TipTap).';
comment on column public.documents.folha_html is
  'HTML editado da folha de rosto (TipTap).';
comment on column public.documents.folha_html_original is
  'HTML original da folha gerada.';
comment on column public.documents.editado_manualmente is
  'True quando o advogado editou petição/folha no editor Word.';

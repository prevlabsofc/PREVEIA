-- Complemento: DOCX binário da folha + ajustes de linguagem no relatório.
-- A posição (capa|separada) já está em 20270354_folha_rosto_posicao.sql.

alter table public.documents
  add column if not exists folha_rosto_docx bytea,
  add column if not exists ajustes_linguagem_json jsonb;

comment on column public.documents.folha_rosto_docx is
  'DOCX da folha gerado na criação (não recalcular no download).';
comment on column public.documents.ajustes_linguagem_json is
  'Lista antes→depois da revisão ortográfica/formal (relatório de conferência).';

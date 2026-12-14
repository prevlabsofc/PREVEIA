-- documents.numero_processo — coluna usada na listagem de documentos e no
-- vínculo com processo (database.types: string | null).
-- Produção: GET documents retorna 400 "column documents.numero_processo does not exist".

alter table public.documents
  add column if not exists numero_processo text;

comment on column public.documents.numero_processo is
  'Número do processo (CNJ ou administrativo) associado ao documento, quando houver.';

-- documents.protocolo — coluna usada na listagem de documentos e no
-- agrupamento por protocolo (database.types: string | null).
-- Produção: GET documents retorna 400 "column documents.protocolo does not exist".

alter table public.documents
  add column if not exists protocolo text;

comment on column public.documents.protocolo is
  'Protocolo/número administrativo associado ao documento, quando houver.';

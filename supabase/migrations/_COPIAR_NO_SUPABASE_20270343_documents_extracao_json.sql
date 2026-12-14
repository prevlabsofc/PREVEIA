-- documents.extracao_json — tipada em database.types (Json | null).
-- Produção: coluna ausente; select/update em documentos e
-- /api/extrair-documento-pdf usam extracao_json.
-- (Migration antiga 20260727_documents_extracao_json.sql equivalente;
-- reemitida com COPIAR para aplicação em produção.)

alter table public.documents
  add column if not exists extracao_json jsonb;

comment on column public.documents.extracao_json is
  'JSON estruturado da extração via Claude (partes, numero_processo, teses, decisao, datas, resumo). Nulo quando não há extração.';

create index if not exists documents_lawyer_extracao_idx
  on public.documents (lawyer_id)
  where extracao_json is not null;

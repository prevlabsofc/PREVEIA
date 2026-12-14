-- documents.lawyer_snapshot — snapshot do advogado na geração da peça
-- (database.types: Json | null → jsonb). Usado em insert na geração e em
-- select no link público /documento/[token].

alter table public.documents
  add column if not exists lawyer_snapshot jsonb;

comment on column public.documents.lawyer_snapshot is
  'Snapshot JSON dos dados do advogado/escritório no momento da geração (OAB, logo, estilo, etc.).';

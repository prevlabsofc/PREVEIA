-- documents.processo_id — coluna usada na listagem de documentos e no
-- vínculo com processo (database.types: string | null → uuid).
-- Sem migration prévia de add column em public.documents.

alter table public.documents
  add column if not exists processo_id uuid;

comment on column public.documents.processo_id is
  'FK lógica para public.processos(id); documento vinculado a um processo cadastrado.';

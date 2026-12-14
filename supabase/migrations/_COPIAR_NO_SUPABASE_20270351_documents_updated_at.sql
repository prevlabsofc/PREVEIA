-- documents.updated_at — tipada em database.types e usada na listagem/ordenação.
-- Produção: GET documents retorna 400 "column documents.updated_at does not exist".
-- Índices alinhados ao filtro da lista (office_id / lawyer_id + data desc).
-- COPIAR no SQL Editor do Supabase (não aplicar via CLI neste fluxo).

alter table public.documents
  add column if not exists updated_at timestamptz;

update public.documents
set updated_at = coalesce(created_at, now())
where updated_at is null;

alter table public.documents
  alter column updated_at set default now();

alter table public.documents
  alter column updated_at set not null;

comment on column public.documents.updated_at is
  'Última atualização do documento; mantida por trigger BEFORE UPDATE.';

create or replace function public.trg_documents_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists documents_updated_at on public.documents;
create trigger documents_updated_at
  before update on public.documents
  for each row
  execute function public.trg_documents_updated_at();

create index if not exists documents_office_updated_at_idx
  on public.documents (office_id, updated_at desc);

create index if not exists documents_lawyer_updated_at_idx
  on public.documents (lawyer_id, updated_at desc);

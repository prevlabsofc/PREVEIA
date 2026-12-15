-- Anexos da petição (/documentos/[id] aba Anexos).
-- Storage: bucket conversation-attachments (path office/peticao/documentId/…).
-- RLS pelo escritório do documento.

create table if not exists public.document_anexos (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  office_id uuid not null references public.offices(id) on delete cascade,
  lawyer_id uuid references public.lawyers(id) on delete set null,
  client_id uuid,
  nome text not null,
  mime text,
  size_bytes bigint,
  storage_path text not null,
  tipo_detectado text,
  status text not null default 'pendente'
    check (status in ('pendente', 'lendo', 'lido', 'erro')),
  erro_msg text,
  campos_json jsonb,
  citar_nas_provas boolean not null default true,
  origem text not null default 'aba_anexos'
    check (origem in ('aba_anexos', 'formulario', 'chat')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists document_anexos_document_id_idx
  on public.document_anexos (document_id);

create index if not exists document_anexos_office_id_idx
  on public.document_anexos (office_id);

alter table public.document_anexos enable row level security;

-- Leitura: membro do mesmo escritório do anexo
drop policy if exists document_anexos_select on public.document_anexos;
create policy document_anexos_select on public.document_anexos
  for select using (
    office_id in (
      select l.office_id from public.lawyers l where l.id = auth.uid()
    )
  );

drop policy if exists document_anexos_insert on public.document_anexos;
create policy document_anexos_insert on public.document_anexos
  for insert with check (
    office_id in (
      select l.office_id from public.lawyers l where l.id = auth.uid()
    )
  );

drop policy if exists document_anexos_update on public.document_anexos;
create policy document_anexos_update on public.document_anexos
  for update using (
    office_id in (
      select l.office_id from public.lawyers l where l.id = auth.uid()
    )
  );

drop policy if exists document_anexos_delete on public.document_anexos;
create policy document_anexos_delete on public.document_anexos
  for delete using (
    office_id in (
      select l.office_id from public.lawyers l where l.id = auth.uid()
    )
  );

comment on table public.document_anexos is
  'Anexos da petição (aba Anexos). Não vão para logs nem memória da IA.';

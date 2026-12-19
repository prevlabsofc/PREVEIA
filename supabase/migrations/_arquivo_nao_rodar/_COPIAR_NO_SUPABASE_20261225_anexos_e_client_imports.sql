-- ============================================================================
-- Marple — Anexos (chat/IA) + importação em lote de clientes
-- Idempotente. Path storage: <office_id>/<contexto>/<conversa_ou_id>/<arquivo>
-- ============================================================================

-- ============================================================================
-- 1) Anexos em mensagens do Chat Interno
-- ============================================================================

alter table public.chat_messages
  add column if not exists attachments jsonb not null default '[]'::jsonb;

comment on column public.chat_messages.attachments is
  'Lista de anexos: [{id,name,mime,size,path,kind,url?}]';

-- ============================================================================
-- 2) Histórico de importações de clientes
-- ============================================================================

create table if not exists public.client_imports (
  id              uuid primary key default gen_random_uuid(),
  office_id       uuid not null,
  imported_by     uuid not null references public.lawyers(id) on delete cascade,
  source          text not null default 'csv'
                  check (source in ('csv', 'xlsx', 'pdf', 'image', 'text', 'ia', 'chat')),
  file_name       text,
  file_path       text,
  total_rows      int not null default 0,
  created_count   int not null default 0,
  updated_count   int not null default 0,
  skipped_count   int not null default 0,
  error_count     int not null default 0,
  client_ids      uuid[] not null default '{}',
  mapping         jsonb not null default '{}'::jsonb,
  status          text not null default 'completed'
                  check (status in ('pending', 'completed', 'undone', 'partial')),
  undone_at       timestamptz,
  created_at      timestamptz not null default now()
);

create index if not exists client_imports_office_created_idx
  on public.client_imports (office_id, created_at desc);

create index if not exists client_imports_by_idx
  on public.client_imports (imported_by, created_at desc);

alter table public.clients
  add column if not exists import_id uuid references public.client_imports(id) on delete set null;

create index if not exists clients_import_id_idx
  on public.clients (import_id)
  where import_id is not null;

-- ============================================================================
-- 3) RLS client_imports
-- ============================================================================

alter table public.client_imports enable row level security;

grant select, insert, update on public.client_imports to authenticated;

drop policy if exists client_imports_select on public.client_imports;
create policy client_imports_select on public.client_imports
  for select to authenticated
  using (public.is_office_member(office_id));

drop policy if exists client_imports_insert on public.client_imports;
create policy client_imports_insert on public.client_imports
  for insert to authenticated
  with check (
    imported_by = (select auth.uid())
    and public.is_office_member(office_id)
  );

drop policy if exists client_imports_update on public.client_imports;
create policy client_imports_update on public.client_imports
  for update to authenticated
  using (
    imported_by = (select auth.uid())
    and public.is_office_member(office_id)
  )
  with check (
    imported_by = (select auth.uid())
    and public.is_office_member(office_id)
  );

-- ============================================================================
-- 4) Storage bucket privado para anexos de conversa / petição / ficha
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'conversation-attachments',
  'conversation-attachments',
  false,
  20971520, -- 20 MB
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv',
    'text/plain',
    'application/octet-stream'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Path: <office_id>/<contexto>/<ref_id>/<arquivo>
-- Membro do escritório (1º segmento) pode ler/gravar.

drop policy if exists conv_attach_storage_select on storage.objects;
create policy conv_attach_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'conversation-attachments'
    and public.is_office_member((split_part(name, '/', 1))::uuid)
  );

drop policy if exists conv_attach_storage_insert on storage.objects;
create policy conv_attach_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'conversation-attachments'
    and public.is_office_member((split_part(name, '/', 1))::uuid)
  );

drop policy if exists conv_attach_storage_update on storage.objects;
create policy conv_attach_storage_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'conversation-attachments'
    and public.is_office_member((split_part(name, '/', 1))::uuid)
  )
  with check (
    bucket_id = 'conversation-attachments'
    and public.is_office_member((split_part(name, '/', 1))::uuid)
  );

drop policy if exists conv_attach_storage_delete on storage.objects;
create policy conv_attach_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'conversation-attachments'
    and public.is_office_member((split_part(name, '/', 1))::uuid)
  );

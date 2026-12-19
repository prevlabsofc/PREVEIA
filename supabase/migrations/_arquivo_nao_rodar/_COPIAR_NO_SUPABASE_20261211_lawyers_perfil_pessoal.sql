-- Perfil pessoal do advogado: endereço próprio, selfie e flag de endereço do escritório.
-- Não remove colunas legadas (trf_padrao, vara_padrao, honorarios_pct, etc.).

alter table public.lawyers
  add column if not exists whatsapp text;

alter table public.lawyers
  add column if not exists selfie_url text;

alter table public.lawyers
  add column if not exists endereco_mesmo_escritorio boolean default true;

alter table public.lawyers
  add column if not exists endereco_cep text;

alter table public.lawyers
  add column if not exists endereco_logradouro text;

alter table public.lawyers
  add column if not exists endereco_numero text;

alter table public.lawyers
  add column if not exists endereco_complemento text;

alter table public.lawyers
  add column if not exists endereco_bairro text;

alter table public.lawyers
  add column if not exists endereco_cidade text;

alter table public.lawyers
  add column if not exists endereco_uf text;

comment on column public.lawyers.selfie_url is
  'URL pública da selfie/foto de perfil do advogado (bucket selfies).';

comment on column public.lawyers.endereco_mesmo_escritorio is
  'Se true, o endereço pessoal é o do escritório (offices / cidade-estado do perfil).';

-- Bucket público para selfies (preview no perfil).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'selfies',
  'selfies',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
)
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists selfies_select on storage.objects;
create policy selfies_select on storage.objects
  for select to public using (bucket_id = 'selfies');

drop policy if exists selfies_insert on storage.objects;
create policy selfies_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'selfies'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists selfies_update on storage.objects;
create policy selfies_update on storage.objects
  for update to authenticated using (
    bucket_id = 'selfies'
    and auth.uid()::text = (storage.foldername(name))[1]
  ) with check (
    bucket_id = 'selfies'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists selfies_delete on storage.objects;
create policy selfies_delete on storage.objects
  for delete to authenticated using (
    bucket_id = 'selfies'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

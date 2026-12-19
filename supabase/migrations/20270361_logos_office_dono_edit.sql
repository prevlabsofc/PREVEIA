-- Logo do escritório: Sócio fundador (owner_id) + quem tem edit_office
-- podem inserir/atualizar/apagar em offices/<office_id>/…
-- Mantém bucket público sem listagem ampla (sem logos_select público).
-- Upload no app usa nome único + upsert:false (não depende de SELECT).

create or replace function public.is_office_dono(p_office_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    p_office_id is not null
    and auth.uid() is not null
    and (
      exists (
        select 1
          from public.offices o
         where o.id = p_office_id
           and o.owner_id = auth.uid()
      )
      or exists (
        select 1
          from public.office_members om
         where om.office_id = p_office_id
           and om.lawyer_id = auth.uid()
           and om.role in ('dono', 'gestor', 'owner')
      )
    );
$$;

revoke all on function public.is_office_dono(uuid) from public, anon;
grant execute on function public.is_office_dono(uuid) to authenticated;

-- Helper: path offices/<uuid>/… editável por dono OU edit_office
create or replace function public.can_edit_office_logo_path(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    (storage.foldername(p_name))[1] = 'offices'
    and (storage.foldername(p_name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and (
      public.is_office_dono(((storage.foldername(p_name))[2])::uuid)
      or (
        to_regprocedure('public.user_has_office_permission(text, uuid)') is not null
        and public.user_has_office_permission(
          'edit_office',
          ((storage.foldername(p_name))[2])::uuid
        )
      )
    );
$$;

revoke all on function public.can_edit_office_logo_path(text) from public, anon;
grant execute on function public.can_edit_office_logo_path(text) to authenticated;

drop policy if exists logos_insert on storage.objects;
create policy logos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'logos'
    and (
      (select auth.uid())::text = (storage.foldername(name))[1]
      or public.can_edit_office_logo_path(name)
      or (
        (storage.foldername(name))[1] = 'chat-groups'
        and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.can_access_office(((storage.foldername(name))[2])::uuid)
      )
    )
  );

drop policy if exists logos_update on storage.objects;
create policy logos_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'logos'
    and (
      (select auth.uid())::text = (storage.foldername(name))[1]
      or public.can_edit_office_logo_path(name)
      or (
        (storage.foldername(name))[1] = 'chat-groups'
        and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.can_access_office(((storage.foldername(name))[2])::uuid)
      )
    )
  )
  with check (
    bucket_id = 'logos'
    and (
      (select auth.uid())::text = (storage.foldername(name))[1]
      or public.can_edit_office_logo_path(name)
      or (
        (storage.foldername(name))[1] = 'chat-groups'
        and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.can_access_office(((storage.foldername(name))[2])::uuid)
      )
    )
  );

drop policy if exists logos_delete on storage.objects;
create policy logos_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'logos'
    and (
      (select auth.uid())::text = (storage.foldername(name))[1]
      or public.can_edit_office_logo_path(name)
      or public.is_super_admin()
    )
  );

-- SELECT autenticado só no próprio path (sem listagem pública ampla).
-- Necessário se algum cliente ainda usar upsert; não reabre listagem anônima.
drop policy if exists logos_select_own on storage.objects;
create policy logos_select_own on storage.objects
  for select to authenticated
  using (
    bucket_id = 'logos'
    and (
      (select auth.uid())::text = (storage.foldername(name))[1]
      or public.can_edit_office_logo_path(name)
      or (
        (storage.foldername(name))[1] = 'chat-groups'
        and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.can_access_office(((storage.foldername(name))[2])::uuid)
      )
    )
  );

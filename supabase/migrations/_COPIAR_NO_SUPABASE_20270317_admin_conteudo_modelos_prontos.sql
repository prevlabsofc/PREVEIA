-- ============================================================================
-- Marple — admin_conteudo: RLS/storage para modelos prontos
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0) Restaura is_admin_conteudo() com papel_plataforma (Fernando)
-- 20270107 restringiu só a lawyers.role; o produto usa papel_plataforma.
-- Super admin continua incluído (escrita de conteúdo).
-- ---------------------------------------------------------------------------

create or replace function public.is_admin_conteudo()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.lawyers l
    where l.id = auth.uid()
      and coalesce(l.status, 'ativo') not in ('inativo', 'bloqueado', 'excluido')
      and (
        l.is_super_admin is true
        or lower(coalesce(l.papel_plataforma, '')) = 'admin_conteudo'
        or lower(coalesce(l.role, '')) = 'admin_conteudo'
      )
  );
$$;

comment on function public.is_admin_conteudo() is
  'True se super admin OU papel_plataforma/role = admin_conteudo (ativo).';

create or replace function public.existe_admin_conteudo_ativo()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.lawyers l
    where coalesce(l.status, 'ativo') not in ('inativo', 'bloqueado', 'excluido')
      and (
        lower(coalesce(l.papel_plataforma, '')) = 'admin_conteudo'
        or lower(coalesce(l.role, '')) = 'admin_conteudo'
      )
  );
$$;

comment on function public.existe_admin_conteudo_ativo() is
  'True se há ao menos um lawyer com papel admin_conteudo ativo (fallback monitor).';

-- Aprovação do monitor: papel admin_conteudo (sem super via is_admin_conteudo);
-- super só no fallback se não houver admin_conteudo ativo.
create or replace function public.pode_aprovar_monitor()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    exists (
      select 1
      from public.lawyers l
      where l.id = auth.uid()
        and coalesce(l.status, 'ativo') not in ('inativo', 'bloqueado', 'excluido')
        and (
          lower(coalesce(l.papel_plataforma, '')) = 'admin_conteudo'
          or lower(coalesce(l.role, '')) = 'admin_conteudo'
        )
    )
    or (
      public.is_super_admin()
      and not public.existe_admin_conteudo_ativo()
    );
$$;

comment on function public.pode_aprovar_monitor() is
  'admin_conteudo sempre; super admin só se não houver admin_conteudo ativo.';

revoke all on function public.is_admin_conteudo() from public;
revoke all on function public.is_admin_conteudo() from anon;
grant execute on function public.is_admin_conteudo() to authenticated;

revoke all on function public.existe_admin_conteudo_ativo() from public;
revoke all on function public.existe_admin_conteudo_ativo() from anon;
grant execute on function public.existe_admin_conteudo_ativo() to authenticated;

revoke all on function public.pode_aprovar_monitor() from public;
revoke all on function public.pode_aprovar_monitor() from anon;
grant execute on function public.pode_aprovar_monitor() to authenticated;

-- ---------------------------------------------------------------------------
-- 1) conteudo_modelos_prontos — select/insert/update para admin_conteudo;
--    DELETE permanece só super admin (API também restringe).
-- ---------------------------------------------------------------------------

drop policy if exists conteudo_modelos_prontos_select on public.conteudo_modelos_prontos;
create policy conteudo_modelos_prontos_select on public.conteudo_modelos_prontos
  for select to authenticated
  using (
    public.is_admin_conteudo()
    or public.conteudo_pode_ver(
      publicado, vis_publico, vis_liberado, vis_pessoas,
      planos_liberados, 'modelo', id, (select auth.uid())
    )
  );

drop policy if exists conteudo_modelos_prontos_write on public.conteudo_modelos_prontos;
drop policy if exists conteudo_modelos_prontos_insert on public.conteudo_modelos_prontos;
drop policy if exists conteudo_modelos_prontos_update on public.conteudo_modelos_prontos;
drop policy if exists conteudo_modelos_prontos_delete on public.conteudo_modelos_prontos;

create policy conteudo_modelos_prontos_insert on public.conteudo_modelos_prontos
  for insert to authenticated
  with check (public.is_admin_conteudo());

create policy conteudo_modelos_prontos_update on public.conteudo_modelos_prontos
  for update to authenticated
  using (public.is_admin_conteudo())
  with check (public.is_admin_conteudo());

create policy conteudo_modelos_prontos_delete on public.conteudo_modelos_prontos
  for delete to authenticated
  using (public.is_super_admin());

-- Acessos explícitos (vis_pessoas): escrita para admin_conteudo
drop policy if exists conteudo_acessos_write on public.conteudo_acessos;
create policy conteudo_acessos_write on public.conteudo_acessos
  for all to authenticated
  using (public.is_admin_conteudo())
  with check (public.is_admin_conteudo());

-- ---------------------------------------------------------------------------
-- 2) Storage bucket conteudo-modelos — leitura/escrita admin_conteudo
-- ---------------------------------------------------------------------------

drop policy if exists conteudo_modelos_storage_select on storage.objects;
create policy conteudo_modelos_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'conteudo-modelos'
    and (
      public.is_admin_conteudo()
      or exists (
        select 1 from public.conteudo_modelos_prontos m
         where m.arquivo_path = name
           and public.conteudo_pode_ver_modelo(m.id)
      )
    )
  );

drop policy if exists conteudo_modelos_storage_write on storage.objects;
create policy conteudo_modelos_storage_write on storage.objects
  for all to authenticated
  using (bucket_id = 'conteudo-modelos' and public.is_admin_conteudo())
  with check (bucket_id = 'conteudo-modelos' and public.is_admin_conteudo());

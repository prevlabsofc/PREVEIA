-- Fecha leitura cross-tenant de tabelas usadas pelo painel admin via client.
-- Advogado vê só o próprio; super admin (is_super_admin) vê tudo.
-- Idempotente.

-- ---------------------------------------------------------------------------
-- support_tickets
-- ---------------------------------------------------------------------------
alter table public.support_tickets enable row level security;

drop policy if exists support_tickets_select_own on public.support_tickets;
create policy support_tickets_select_own on public.support_tickets
  for select to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  );

drop policy if exists support_tickets_insert_own on public.support_tickets;
create policy support_tickets_insert_own on public.support_tickets
  for insert to authenticated
  with check (lawyer_id = (select auth.uid()));

drop policy if exists support_tickets_update_own_or_admin on public.support_tickets;
create policy support_tickets_update_own_or_admin on public.support_tickets
  for update to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  )
  with check (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  );

-- ---------------------------------------------------------------------------
-- audit_logs (somente super admin lê; inserts tipicamente via service role)
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.audit_logs') is null then
    return;
  end if;

  execute 'alter table public.audit_logs enable row level security';

  execute 'drop policy if exists audit_logs_select_admin on public.audit_logs';
  execute $p$
    create policy audit_logs_select_admin on public.audit_logs
      for select to authenticated
      using (public.is_super_admin())
  $p$;
end $$;

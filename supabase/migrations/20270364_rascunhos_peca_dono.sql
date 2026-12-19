-- rascunhos_peca: GRANT da Data API + RLS só do dono.
-- A migration 20270362 criou a tabela sem GRANT; inserts autenticados falhavam.

grant select, insert, update, delete on public.rascunhos_peca to authenticated;

drop policy if exists rascunhos_peca_insert on public.rascunhos_peca;
create policy rascunhos_peca_insert on public.rascunhos_peca
  for insert with check (user_id = auth.uid());

drop policy if exists rascunhos_peca_select on public.rascunhos_peca;
create policy rascunhos_peca_select on public.rascunhos_peca
  for select using (user_id = auth.uid());

drop policy if exists rascunhos_peca_update on public.rascunhos_peca;
create policy rascunhos_peca_update on public.rascunhos_peca
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists rascunhos_peca_delete on public.rascunhos_peca;
create policy rascunhos_peca_delete on public.rascunhos_peca
  for delete using (user_id = auth.uid());

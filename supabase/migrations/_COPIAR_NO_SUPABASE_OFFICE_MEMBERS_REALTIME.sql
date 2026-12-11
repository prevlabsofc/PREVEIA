-- Copiar/colar no SQL Editor do Supabase se a migration versionada ainda não foi aplicada.
-- Chat Interno: Realtime em office_members (aba Pessoais).

alter table public.office_members replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'office_members'
  ) then
    alter publication supabase_realtime add table public.office_members;
  end if;
end $$;

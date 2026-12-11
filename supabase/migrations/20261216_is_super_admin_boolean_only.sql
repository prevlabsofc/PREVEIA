-- Fonte da verdade: lawyers.is_super_admin (boolean).
-- Distinto de office_role owner / cargo CEO-Dono do escritório.
-- role = 'super_admin' permanece só como legado se a flag não for false.

alter table public.lawyers
  add column if not exists is_super_admin boolean not null default false;

comment on column public.lawyers.is_super_admin is
  'Super admin da plataforma Marple (/admin, /escolha). NÃO é dono de escritório.';

-- Migra legado: quem já era role=super_admin recebe a flag boolean.
-- NÃO promove office_role owner / cargo CEO-Dono.
update public.lawyers
   set is_super_admin = true
 where role = 'super_admin'
   and is_super_admin is not true;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.lawyers
     where id = auth.uid()
       and is_super_admin is true
  );
$$;

grant execute on function public.is_super_admin() to authenticated;

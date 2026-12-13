-- Permite owner_id do office na criação, pois o gatilho trg_offices_seed_roles roda antes de office_members. Corrige cadastro novo (nao_autorizado) causado por 20261213_SEC_advisor.

create or replace function public.ensure_office_default_roles(p_office_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ceo_id uuid;
  v_adv_id uuid;
begin
  if p_office_id is null then
    return;
  end if;

  -- service_role (sem JWT) ou membro com permissão / dono / super admin
  -- ou owner_id do office (seed roda no AFTER INSERT, antes de office_members)
  if v_uid is not null then
    if not (
      public.is_super_admin()
      or public.is_office_dono(p_office_id)
      or public.can_access_office(p_office_id)
      or exists (
        select 1 from public.offices o
         where o.id = p_office_id
           and o.owner_id = v_uid
      )
    ) then
      raise exception 'nao_autorizado';
    end if;
  end if;

  insert into public.office_roles (office_id, nome, cor, nivel, permissoes, is_system)
  select p_office_id, v.nome, v.cor, v.nivel, v.permissoes, v.is_system
    from (
      values
        ('CEO / Dono'::text, '#D4AF37'::text, 100, public.default_role_permissions('ceo'), true),
        ('Gestor', '#3B82F6', 80, public.default_role_permissions('gestor'), false),
        ('Advogado', '#10B981', 50, public.default_role_permissions('advogado'), false),
        ('Estagiário', '#8B5CF6', 20, public.default_role_permissions('estagiario'), false),
        ('Assistente', '#F59E0B', 30, public.default_role_permissions('assistente'), false),
        ('Financeiro', '#14B8A6', 60, public.default_role_permissions('financeiro'), false)
    ) as v(nome, cor, nivel, permissoes, is_system)
   where not exists (
     select 1 from public.office_roles r
      where r.office_id = p_office_id
        and lower(r.nome) = lower(v.nome)
   );

  if not exists (
    select 1 from public.office_roles
     where office_id = p_office_id and is_system = true
  ) then
    insert into public.office_roles (office_id, nome, cor, nivel, permissoes, is_system)
    values (p_office_id, 'CEO / Dono', '#D4AF37', 100, public.default_role_permissions('ceo'), true);
  end if;

  select id into v_ceo_id
    from public.office_roles
   where office_id = p_office_id and is_system = true
   order by nivel desc
   limit 1;

  select id into v_adv_id
    from public.office_roles
   where office_id = p_office_id and lower(nome) = 'advogado'
   limit 1;

  if v_adv_id is null then
    select id into v_adv_id
      from public.office_roles
     where office_id = p_office_id and is_system = false
     order by nivel desc
     limit 1;
  end if;

  update public.office_members om
     set role_id = v_ceo_id
   where om.office_id = p_office_id
     and om.role = 'dono'
     and (om.role_id is null or om.role_id <> v_ceo_id);

  if v_adv_id is not null then
    update public.office_members om
       set role_id = v_adv_id
     where om.office_id = p_office_id
       and om.role <> 'dono'
       and om.role_id is null;
  end if;

  if to_regprocedure('public.ensure_finance_default_categories(uuid)') is not null then
    perform public.ensure_finance_default_categories(p_office_id);
  end if;
end;
$$;

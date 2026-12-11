-- Corrige membros que não são dono mas estão com cargo de sistema "CEO / Dono".
-- Só o owner (office_members.role = 'dono') deve usar esse cargo.
-- Fonte de aplicação manual: _COPIAR_NO_SUPABASE_CORRIGIR_CARGO_CEO_NAO_DONO.sql
--
-- Nota: o rótulo "CEO / Dono" vive em office_roles.nome (via office_members.role_id).
-- Em lawyers a coluna legada de dono/membro é office_role ('owner'/'member'),
-- NÃO lawyers.cargo (essa é outra dimensão: socio/advogado/secretaria/estagiario
-- e pode nem existir se 20260727 ainda não foi aplicada).

-- 1) Garante cargo "Advogado" nos escritórios que têm membros mal rotulados
insert into public.office_roles (office_id, nome, cor, nivel, permissoes, is_system)
select distinct
  om.office_id,
  'Advogado',
  '#94A3B8',
  50,
  public.default_role_permissions('advogado'),
  false
from public.office_members om
join public.office_roles r on r.id = om.role_id
where om.role is distinct from 'dono'
  and (
    r.is_system is true
    or lower(trim(r.nome)) in ('ceo / dono', 'dono', 'ceo', 'owner')
  )
  and not exists (
    select 1
    from public.office_roles r2
    where r2.office_id = om.office_id
      and lower(trim(r2.nome)) = 'advogado'
  );

-- 2) Remapeia role_id dos não-donos que estavam como CEO / Dono → Advogado
update public.office_members om
   set role_id = adv.id
  from public.office_roles ceo
  join public.office_roles adv
    on adv.office_id = ceo.office_id
   and lower(trim(adv.nome)) = 'advogado'
 where om.role_id = ceo.id
   and om.office_id = ceo.office_id
   and om.role is distinct from 'dono'
   and (
     ceo.is_system is true
     or lower(trim(ceo.nome)) in ('ceo / dono', 'dono', 'ceo', 'owner')
   );

-- 3) Limpa lawyers.office_role legado 'owner'/'dono' em quem não é dono de nenhum escritório
update public.lawyers l
   set office_role = 'member'
 where lower(trim(coalesce(l.office_role, ''))) in ('owner', 'dono')
   and not exists (
     select 1
     from public.office_members om
     where om.lawyer_id = l.id
       and om.role = 'dono'
   );

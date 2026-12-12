-- =====================================================================
-- COPIAR E COLAR NO SUPABASE SQL EDITOR
-- Espelho de: 20270314_rls_auth_uid_otimizacao.sql
-- NÃO rode via CLI neste fluxo — cole manualmente no Dashboard.
-- =====================================================================
-- Otimização RLS: (select auth.uid()) + helpers STABLE SECURITY DEFINER.
-- Idempotente. NÃO aplicar via CLI neste fluxo — copiar no SQL Editor.
-- Fonte manual: _COPIAR_NO_SUPABASE_RLS_AUTH_UID_OTIMIZACAO.sql
--
-- Objetivo: avaliar auth.uid() 1x por query (não por linha) e garantir
-- search_path fixo nas funções usadas em policies.

-- ---------------------------------------------------------------------------
-- 1) Helpers de chat / escritório — reafirmar STABLE + SECURITY DEFINER
-- ---------------------------------------------------------------------------

create or replace function public.is_membro_conversa(
  p_conversa_id uuid,
  p_user_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if p_conversa_id is null or p_user_id is null then
    return false;
  end if;

  if to_regprocedure('public.is_participante(uuid, uuid)') is not null then
    return public.is_participante(p_conversa_id, p_user_id);
  end if;

  return exists (
    select 1
      from public.chat_conversation_members m
     where m.conversation_id = p_conversa_id
       and m.user_id = p_user_id
  );
end;
$$;

revoke execute on function public.is_membro_conversa(uuid, uuid) from public, anon;
grant execute on function public.is_membro_conversa(uuid, uuid) to authenticated;

create or replace function public.sou_membro_conversa(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_membro_conversa(p_conversation_id, (select auth.uid()));
$$;

revoke execute on function public.sou_membro_conversa(uuid) from public, anon;
grant execute on function public.sou_membro_conversa(uuid) to authenticated;

create or replace function public.mesmo_escritorio(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when a is null or b is null then false
    when a = b then true
    else exists (
      select 1
        from public.office_members ma
        join public.office_members mb
          on mb.office_id = ma.office_id
       where ma.lawyer_id = a
         and mb.lawyer_id = b
    )
    or exists (
      select 1
        from public.office_members ma
        join public.offices oa on oa.id = ma.office_id
        join public.office_members mb on mb.lawyer_id = b
        join public.offices ob on ob.id = mb.office_id
       where ma.lawyer_id = a
         and coalesce(oa.parent_office_id, oa.id) = coalesce(ob.parent_office_id, ob.id)
    )
  end;
$$;

revoke all on function public.mesmo_escritorio(uuid, uuid) from public, anon;
grant execute on function public.mesmo_escritorio(uuid, uuid) to authenticated;

-- Stubs/helpers de dono/gestor: (select auth.uid())
create or replace function public.is_dono_grupo(p_office_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.offices o
     where o.id = p_office_id and o.owner_id = (select auth.uid())
  )
  or exists (
    select 1 from public.office_members om
     where om.office_id = p_office_id
       and om.lawyer_id = (select auth.uid())
       and om.role = 'dono'
  );
$$;

revoke execute on function public.is_dono_grupo(uuid) from public, anon;
grant execute on function public.is_dono_grupo(uuid) to authenticated;

create or replace function public.is_gestor_unidade(p_office_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_dono_grupo(p_office_id)
  or exists (
    select 1 from public.office_members om
     where om.office_id = p_office_id
       and om.lawyer_id = (select auth.uid())
       and om.role in ('dono', 'gestor')
  );
$$;

revoke execute on function public.is_gestor_unidade(uuid) from public, anon;
grant execute on function public.is_gestor_unidade(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Nota
-- Policies grandes já usam (select auth.uid()) em 20270114 / 20270107.
-- Esta migration reforça helpers; reescrever TODAS as policies legadas
-- (ex.: 20261224 com auth.uid() nu) fica como pendência segura/incremental.
-- ---------------------------------------------------------------------------


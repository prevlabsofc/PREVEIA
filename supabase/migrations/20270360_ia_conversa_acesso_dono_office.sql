-- ============================================================================
-- Marple — Acesso Marple IA: dono + compartilhado + escritório; backfill office_id
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
--
-- Corrige regressão da 20270350 que removeu SELECT por escritório e deixa o
-- dono (lawyer_id) sempre explícito nas policies. Backfill office_id a partir
-- de lawyers para conversas antigas.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Backfill office_id (conversas antigas sem o campo preenchido)
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.ia_conversations') is null then
    return;
  end if;
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public'
       and table_name = 'ia_conversations'
       and column_name = 'office_id'
  ) then
    alter table public.ia_conversations
      add column office_id uuid references public.offices(id) on delete set null;
  end if;
end $$;

update public.ia_conversations i
   set office_id = l.office_id
  from public.lawyers l
 where i.lawyer_id = l.id
   and i.office_id is null
   and l.office_id is not null;

create index if not exists ia_conversations_office_id_idx
  on public.ia_conversations (office_id);

-- ---------------------------------------------------------------------------
-- 2) Papel: dono → share → membro do escritório (visualizador)
--    Só redefine se a função da 20270350 já existir.
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regprocedure('public.ia_conversa_meu_papel(uuid)') is null then
    return;
  end if;

  execute $fn$
    create or replace function public.ia_conversa_meu_papel(p_conversa_id uuid)
    returns text
    language plpgsql
    stable
    security definer
    set search_path = public
    as $body$
    declare
      v_uid uuid := auth.uid();
      v_papel text;
      v_office uuid;
    begin
      if v_uid is null or p_conversa_id is null then
        return null;
      end if;

      if exists (
        select 1
          from public.ia_conversations c
         where c.id = p_conversa_id
           and c.lawyer_id = v_uid
      ) then
        return 'dono';
      end if;

      if to_regclass('public.conversa_compartilhamentos') is not null then
        select cc.papel into v_papel
          from public.conversa_compartilhamentos cc
         where cc.conversa_id = p_conversa_id
           and cc.usuario_id = v_uid
         limit 1;
        if v_papel is not null then
          return v_papel;
        end if;
      end if;

      select c.office_id into v_office
        from public.ia_conversations c
       where c.id = p_conversa_id
       limit 1;

      if v_office is not null
         and to_regprocedure('public.can_access_office(uuid)') is not null
         and public.can_access_office(v_office)
      then
        return 'visualizador';
      end if;

      return null;
    end;
    $body$;
  $fn$;

  comment on function public.ia_conversa_meu_papel(uuid) is
    'Retorna dono|editor|visualizador|null — dono, compartilhado ou membro do escritório.';
end $$;

-- ---------------------------------------------------------------------------
-- 3) RLS ia_conversations: dono OU share OU escritório
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.ia_conversations') is null then
    return;
  end if;

  alter table public.ia_conversations enable row level security;

  drop policy if exists ia_conversations_select on public.ia_conversations;
  drop policy if exists ia_conversations_office_select on public.ia_conversations;
  drop policy if exists ia_conversations_insert on public.ia_conversations;
  drop policy if exists ia_conversations_update on public.ia_conversations;
  drop policy if exists ia_conversations_delete on public.ia_conversations;

  if to_regprocedure('public.ia_conversa_posso_ler(uuid)') is not null
     and to_regprocedure('public.can_access_office(uuid)') is not null then
    execute $p$
      create policy ia_conversations_select on public.ia_conversations
        for select to authenticated
        using (
          lawyer_id = (select auth.uid())
          or public.ia_conversa_posso_ler(id)
          or (office_id is not null and public.can_access_office(office_id))
        )
    $p$;
  elsif to_regprocedure('public.can_access_office(uuid)') is not null then
    execute $p$
      create policy ia_conversations_select on public.ia_conversations
        for select to authenticated
        using (
          lawyer_id = (select auth.uid())
          or (office_id is not null and public.can_access_office(office_id))
        )
    $p$;
  else
    execute $p$
      create policy ia_conversations_select on public.ia_conversations
        for select to authenticated
        using (lawyer_id = (select auth.uid()))
    $p$;
  end if;

  execute $p$
    create policy ia_conversations_insert on public.ia_conversations
      for insert to authenticated
      with check (lawyer_id = (select auth.uid()))
  $p$;

  if to_regprocedure('public.ia_conversa_posso_editar(uuid)') is not null
     and to_regprocedure('public.ia_conversa_dono_id(uuid)') is not null then
    execute $p$
      create policy ia_conversations_update on public.ia_conversations
        for update to authenticated
        using (public.ia_conversa_posso_editar(id))
        with check (
          public.ia_conversa_posso_editar(id)
          and lawyer_id = public.ia_conversa_dono_id(id)
        )
    $p$;
  else
    execute $p$
      create policy ia_conversations_update on public.ia_conversations
        for update to authenticated
        using (lawyer_id = (select auth.uid()))
        with check (lawyer_id = (select auth.uid()))
    $p$;
  end if;

  execute $p$
    create policy ia_conversations_delete on public.ia_conversations
      for delete to authenticated
      using (lawyer_id = (select auth.uid()))
  $p$;
end $$;

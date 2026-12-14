-- Marple — Chat: "Geral — Todas as unidades" só quando há filial
-- Aditivo / idempotente. NÃO apaga nem altera conversas/mensagens existentes.
--
-- Contexto: ensure_chat_geral_unidade cria "Geral" (type=general) por unidade.
-- ensure_chat_geral_todas_unidades cria canal cross-unit (type=group) na matriz.
-- São canais diferentes de propósito; em escritório sem filial o segundo
-- aparecia vazio e parecia duplicata. Agora só INSERE se existir filial ativa.
-- Se o canal já existir, apenas sincroniza membros (sem DELETE).

create or replace function public.ensure_chat_geral_todas_unidades(p_matriz_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_conv uuid;
  v_owner uuid;
  v_parent uuid;
  v_tem_filial boolean;
begin
  if p_matriz_id is null then
    return null;
  end if;

  if to_regclass('public.chat_conversations') is null then
    return null;
  end if;

  select parent_office_id, owner_id into v_parent, v_owner
    from public.offices where id = p_matriz_id;
  if v_parent is not null then
    -- Só matrizes
    return null;
  end if;

  select id into v_conv
    from public.chat_conversations
   where office_id = p_matriz_id
     and type = 'group'
     and name = 'Geral — Todas as unidades'
   limit 1;

  if v_conv is null then
    select exists (
      select 1
        from public.offices o
       where o.parent_office_id = p_matriz_id
         and coalesce(o.is_active, true)
    ) into v_tem_filial;

    -- Sem filial: não cria canal cross-unit (idempotente; nada a fazer)
    if not coalesce(v_tem_filial, false) then
      return null;
    end if;

    insert into public.chat_conversations (office_id, type, name, description, created_by)
    values (
      p_matriz_id,
      'group',
      'Geral — Todas as unidades',
      'Canal compartilhado entre matriz e filiais',
      v_owner
    )
    returning id into v_conv;
  end if;

  -- Membros da matriz + filiais ativas (canal já existente ou recém-criado)
  insert into public.chat_conversation_members (conversation_id, user_id, role)
  select v_conv, om.lawyer_id,
         case when om.lawyer_id = v_owner then 'admin' else 'member' end
    from public.office_members om
   where om.office_id = p_matriz_id
      or om.office_id in (
           select o.id from public.offices o
            where o.parent_office_id = p_matriz_id
              and coalesce(o.is_active, true)
         )
  on conflict do nothing;

  return v_conv;
end;
$$;

revoke all on function public.ensure_chat_geral_todas_unidades(uuid) from public, anon;
grant execute on function public.ensure_chat_geral_todas_unidades(uuid) to authenticated;

-- Matriz nova sem filial: não tenta seed do canal cross-unit.
-- Filial nova: garante Geral da unidade + canal "Todas as unidades" na matriz.
create or replace function public.offices_after_insert_chat()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.ensure_chat_geral_unidade(new.id);
  if new.parent_office_id is not null then
    perform public.ensure_chat_geral_todas_unidades(new.parent_office_id);
  end if;
  return new;
exception when others then
  raise warning 'offices_after_insert_chat: %', sqlerrm;
  return new;
end;
$$;

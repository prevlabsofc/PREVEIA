-- ============================================================================
-- Marple — Preferências de chat por usuário (silenciar / apagar só para mim)
-- + cargo CEO só para offices.owner_id
-- Idempotente. NÃO aplicar via CLI neste fluxo — copiar no SQL Editor.
-- Fonte de aplicação manual: _COPIAR_NO_SUPABASE_CHAT_PREFERENCIAS.sql
-- ============================================================================

-- ============================================================================
-- 1) Preferências: silenciada_ate + oculta_em (tabela existente chat_user_prefs)
-- ============================================================================

create table if not exists public.chat_user_prefs (
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  user_id         uuid not null references public.lawyers(id) on delete cascade,
  hidden_at       timestamptz,
  muted           boolean not null default false,
  updated_at      timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

alter table public.chat_user_prefs
  add column if not exists silenciada_ate timestamptz;

alter table public.chat_user_prefs
  add column if not exists oculta_em timestamptz;

comment on column public.chat_user_prefs.silenciada_ate is
  'Null = não silenciada. Timestamp futuro = silenciada até; 9999-12-31 = sempre.';
comment on column public.chat_user_prefs.oculta_em is
  'Quando o usuário apagou a conversa só para si. Mensagens anteriores somem da vista dele.';

-- Backfill a partir das colunas antigas
update public.chat_user_prefs
   set oculta_em = hidden_at
 where oculta_em is null
   and hidden_at is not null;

update public.chat_user_prefs
   set silenciada_ate = '9999-12-31 23:59:59.999+00'::timestamptz
 where silenciada_ate is null
   and coalesce(muted, false) = true;

update public.chat_user_prefs
   set muted = (silenciada_ate is not null and silenciada_ate > now())
 where true;

update public.chat_user_prefs
   set hidden_at = oculta_em
 where oculta_em is not null
   and hidden_at is distinct from oculta_em;

create index if not exists chat_user_prefs_user_idx
  on public.chat_user_prefs (user_id);

create unique index if not exists chat_user_prefs_user_conv_uidx
  on public.chat_user_prefs (user_id, conversation_id);

-- ============================================================================
-- 2) RLS: só o próprio usuário (nunca afeta outros participantes)
-- ============================================================================

alter table public.chat_user_prefs enable row level security;

grant select, insert, update, delete on public.chat_user_prefs to authenticated;

drop policy if exists chat_user_prefs_select on public.chat_user_prefs;
create policy chat_user_prefs_select on public.chat_user_prefs
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists chat_user_prefs_insert on public.chat_user_prefs;
create policy chat_user_prefs_insert on public.chat_user_prefs
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists chat_user_prefs_update on public.chat_user_prefs;
create policy chat_user_prefs_update on public.chat_user_prefs
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists chat_user_prefs_delete on public.chat_user_prefs;
create policy chat_user_prefs_delete on public.chat_user_prefs
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ============================================================================
-- 3) Helpers de preferência
-- ============================================================================

create or replace function public.chat_pref_esta_silenciada(
  p_silenciada_ate timestamptz,
  p_muted boolean
)
returns boolean
language sql
stable
as $$
  select case
    when p_silenciada_ate is not null then p_silenciada_ate > now()
    else coalesce(p_muted, false)
  end;
$$;

-- ============================================================================
-- 4) RPCs: ocultar / silenciar (SECURITY DEFINER + upsert)
-- ============================================================================

create or replace function public.chat_hide_conversation(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then
    raise exception 'Não autenticado';
  end if;
  if p_conversation_id is null then
    raise exception 'Conversa inválida';
  end if;

  -- Qualquer participante (inclui Geral via is_participante)
  if to_regprocedure('public.is_participante(uuid, uuid)') is not null then
    if not public.is_participante(p_conversation_id, v_me) then
      raise exception 'Sem permissão';
    end if;
  elsif to_regprocedure('public.sou_membro_conversa(uuid)') is not null then
    if not public.sou_membro_conversa(p_conversation_id) then
      raise exception 'Sem permissão';
    end if;
  end if;

  insert into public.chat_user_prefs as p (
    conversation_id, user_id, oculta_em, hidden_at, updated_at
  )
  values (p_conversation_id, v_me, now(), now(), now())
  on conflict (conversation_id, user_id) do update
    set oculta_em  = excluded.oculta_em,
        hidden_at  = excluded.hidden_at,
        updated_at = excluded.updated_at;
end;
$$;

create or replace function public.chat_set_silenciada(
  p_conversation_id uuid,
  p_silenciada_ate timestamptz
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
  v_muted boolean;
begin
  if v_me is null then
    raise exception 'Não autenticado';
  end if;
  if p_conversation_id is null then
    raise exception 'Conversa inválida';
  end if;

  if to_regprocedure('public.is_participante(uuid, uuid)') is not null then
    if not public.is_participante(p_conversation_id, v_me) then
      raise exception 'Sem permissão';
    end if;
  elsif to_regprocedure('public.sou_membro_conversa(uuid)') is not null then
    if not public.sou_membro_conversa(p_conversation_id) then
      raise exception 'Sem permissão';
    end if;
  end if;

  v_muted := (p_silenciada_ate is not null and p_silenciada_ate > now());

  insert into public.chat_user_prefs as p (
    conversation_id, user_id, silenciada_ate, muted, updated_at
  )
  values (p_conversation_id, v_me, p_silenciada_ate, v_muted, now())
  on conflict (conversation_id, user_id) do update
    set silenciada_ate = excluded.silenciada_ate,
        muted          = excluded.muted,
        updated_at     = excluded.updated_at;
end;
$$;

-- Compat: boolean antigo
create or replace function public.chat_set_muted(
  p_conversation_id uuid,
  p_muted boolean
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(p_muted, false) then
    perform public.chat_set_silenciada(
      p_conversation_id,
      '9999-12-31 23:59:59.999+00'::timestamptz
    );
  else
    perform public.chat_set_silenciada(p_conversation_id, null);
  end if;
end;
$$;

revoke execute on function public.chat_hide_conversation(uuid) from public, anon;
revoke execute on function public.chat_set_silenciada(uuid, timestamptz) from public, anon;
revoke execute on function public.chat_set_muted(uuid, boolean) from public, anon;

grant execute on function public.chat_hide_conversation(uuid) to authenticated;
grant execute on function public.chat_set_silenciada(uuid, timestamptz) to authenticated;
grant execute on function public.chat_set_muted(uuid, boolean) to authenticated;

-- ============================================================================
-- 5) Não lidas / notificações respeitam oculta_em e silenciada_ate
-- ============================================================================

create or replace function public.chat_unread_total()
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select count(msg.id)::integer
       from public.chat_messages msg
       join public.chat_conversation_members cm
         on cm.conversation_id = msg.conversation_id
        and cm.user_id = (select auth.uid())
       left join public.chat_reads cr
         on cr.conversation_id = msg.conversation_id
        and cr.user_id = (select auth.uid())
       left join public.chat_user_prefs pref
         on pref.conversation_id = msg.conversation_id
        and pref.user_id = (select auth.uid())
      where msg.sender_id <> (select auth.uid())
        and coalesce(msg.message_type, 'user') = 'user'
        and msg.created_at > coalesce(cr.last_read_at, '1970-01-01'::timestamptz)
        and (
          coalesce(pref.oculta_em, pref.hidden_at) is null
          or msg.created_at > coalesce(pref.oculta_em, pref.hidden_at)
        )
    ),
    0
  );
$$;

create or replace function public.chat_unread_per_conv()
returns table (conversation_id uuid, unread_count bigint)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select msg.conversation_id, count(msg.id) as unread_count
    from public.chat_messages msg
    join public.chat_conversation_members cm
      on cm.conversation_id = msg.conversation_id
     and cm.user_id = (select auth.uid())
    left join public.chat_reads cr
      on cr.conversation_id = msg.conversation_id
     and cr.user_id = (select auth.uid())
    left join public.chat_user_prefs pref
      on pref.conversation_id = msg.conversation_id
     and pref.user_id = (select auth.uid())
   where msg.sender_id <> (select auth.uid())
     and coalesce(msg.message_type, 'user') = 'user'
     and msg.created_at > coalesce(cr.last_read_at, '1970-01-01'::timestamptz)
     and (
       coalesce(pref.oculta_em, pref.hidden_at) is null
       or msg.created_at > coalesce(pref.oculta_em, pref.hidden_at)
     )
   group by msg.conversation_id;
$$;

-- Só altera o filtro de silêncio; mantém o restante da trigger 20270103
create or replace function public.chat_notify_members()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_sender_name text;
  v_member_id uuid;
  v_preview text;
  v_titulo text;
  v_corpo text;
  v_link text;
  v_existing_id uuid;
  v_count int;
  v_office_id uuid;
begin
  begin
    if to_regclass('public.notifications') is null then
      return new;
    end if;

    if coalesce(new.message_type, 'user') = 'system' then
      return new;
    end if;

    v_sender_name := coalesce(nullif(trim(new.sender_name), ''), 'Membro da equipe');
    v_preview := left(coalesce(new.content, ''), 120);
    v_link := '/chat?conversa=' || new.conversation_id::text;

    select office_id into v_office_id
      from public.chat_conversations
     where id = new.conversation_id;

    for v_member_id in
      select m.user_id
        from public.chat_conversation_members m
        left join public.chat_user_prefs p
          on p.conversation_id = m.conversation_id
         and p.user_id = m.user_id
       where m.conversation_id = new.conversation_id
         and m.user_id is distinct from new.sender_id
         and not public.chat_pref_esta_silenciada(p.silenciada_ate, p.muted)
    loop
      begin
        if to_regclass('public.chat_active_views') is not null then
          if exists (
            select 1 from public.chat_active_views
             where user_id = v_member_id
               and conversation_id = new.conversation_id
               and updated_at > now() - interval '45 seconds'
          ) then
            continue;
          end if;
        end if;

        if to_regprocedure('public.notif_pref_enabled(uuid, text)') is not null then
          begin
            if not public.notif_pref_enabled(v_member_id, 'mensagens') then
              continue;
            end if;
          exception when others then
            null;
          end;
        end if;

        select id, unread_count into v_existing_id, v_count
          from public.notifications
         where coalesce(user_id, lawyer_id) = v_member_id
           and type = 'chat_message'
           and ref_id = new.conversation_id::text
           and read = false
           and ocultada_em is null
         order by created_at desc
         limit 1;

        if v_existing_id is not null then
          v_count := coalesce(v_count, 1) + 1;
          if v_count = 1 then
            v_titulo := v_sender_name || ': ' || v_preview;
            v_corpo := v_preview;
          else
            v_titulo := v_count::text || ' novas mensagens de ' || v_sender_name;
            v_corpo := v_preview;
          end if;

          update public.notifications
             set title = v_titulo,
                 corpo = v_corpo,
                 ator_id = new.sender_id,
                 unread_count = v_count,
                 created_at = now(),
                 link = v_link,
                 office_id = coalesce(office_id, v_office_id),
                 categoria = 'mensagens',
                 user_id = v_member_id,
                 lawyer_id = v_member_id,
                 meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object(
                   'conversation_id', new.conversation_id,
                   'last_message_id', new.id,
                   'sender_name', v_sender_name
                 )
           where id = v_existing_id;
        else
          v_titulo := v_sender_name || ': ' || v_preview;
          insert into public.notifications (
            lawyer_id, user_id, title, type, corpo, link, office_id,
            ator_id, ref_id, categoria, status, progress, read, unread_count, meta
          ) values (
            v_member_id, v_member_id, v_titulo, 'chat_message', v_preview, v_link, v_office_id,
            new.sender_id, new.conversation_id::text, 'mensagens', 'done', 100, false, 1,
            jsonb_build_object(
              'conversation_id', new.conversation_id,
              'last_message_id', new.id,
              'sender_name', v_sender_name
            )
          );
        end if;
      exception when others then
        raise warning 'chat_notify_members membro %: %', v_member_id, sqlerrm;
      end;
    end loop;
  exception when others then
    raise warning 'chat_notify_members falhou (mensagem preservada): %', sqlerrm;
  end;

  return new;
end;
$$;

-- ============================================================================
-- 6) Cargo CEO / Dono: offices.owner_id é a fonte da verdade
-- ============================================================================

-- Garante cargo Advogado nos escritórios com membros mal rotulados
insert into public.office_roles (office_id, nome, cor, nivel, permissoes, is_system)
select distinct
  om.office_id,
  'Advogado',
  '#94A3B8',
  50,
  '{}'::jsonb,
  false
from public.office_members om
join public.offices o on o.id = om.office_id
left join public.office_roles r on r.id = om.role_id
where om.lawyer_id is distinct from o.owner_id
  and (
    om.role = 'dono'
    or (
      r.id is not null
      and (
        r.is_system is true
        or lower(trim(r.nome)) in ('ceo / dono', 'dono', 'ceo', 'owner')
      )
    )
  )
  and not exists (
    select 1
    from public.office_roles r2
    where r2.office_id = om.office_id
      and lower(trim(r2.nome)) = 'advogado'
  );

do $$
begin
  if to_regprocedure('public.default_role_permissions(text)') is not null then
    update public.office_roles
       set permissoes = public.default_role_permissions('advogado')
     where lower(trim(nome)) = 'advogado'
       and (permissoes is null or permissoes = '{}'::jsonb);
  end if;
end $$;

-- Remapeia role_id de quem NÃO é owner_id mas está como CEO / Dono
update public.office_members om
   set role_id = adv.id,
       role = case when om.role = 'dono' then 'advogado' else om.role end
  from public.offices o
  join public.office_roles ceo
    on ceo.office_id = o.id
  join public.office_roles adv
    on adv.office_id = o.id
   and lower(trim(adv.nome)) = 'advogado'
 where om.office_id = o.id
   and om.lawyer_id is distinct from o.owner_id
   and om.role_id = ceo.id
   and (
     ceo.is_system is true
     or lower(trim(ceo.nome)) in ('ceo / dono', 'dono', 'ceo', 'owner')
   );

-- Quem não é owner_id não pode ter role='dono'
update public.office_members om
   set role = 'advogado'
  from public.offices o
 where om.office_id = o.id
   and om.lawyer_id is distinct from o.owner_id
   and om.role = 'dono';

-- Owner real: garante role='dono' + cargo CEO
do $$
declare
  v_ceo_id uuid;
  r record;
begin
  for r in
    select o.id as office_id, o.owner_id
      from public.offices o
     where o.owner_id is not null
  loop
    select id into v_ceo_id
      from public.office_roles
     where office_id = r.office_id
       and (
         is_system is true
         or lower(trim(nome)) in ('ceo / dono', 'dono', 'ceo', 'owner')
       )
     order by case when lower(trim(nome)) = 'ceo / dono' then 0 else 1 end
     limit 1;

    if v_ceo_id is null then
      insert into public.office_roles (office_id, nome, cor, nivel, permissoes, is_system)
      values (
        r.office_id,
        'CEO / Dono',
        '#D4AF37',
        100,
        '{}'::jsonb,
        true
      )
      returning id into v_ceo_id;

      if to_regprocedure('public.default_role_permissions(text)') is not null then
        update public.office_roles
           set permissoes = public.default_role_permissions('ceo')
         where id = v_ceo_id;
      end if;
    end if;

    update public.office_members
       set role = 'dono',
           role_id = coalesce(v_ceo_id, role_id)
     where office_id = r.office_id
       and lawyer_id = r.owner_id;
  end loop;
end $$;

-- Limpa lawyers.office_role legado em quem não é owner de nenhum escritório
update public.lawyers l
   set office_role = 'member'
 where lower(trim(coalesce(l.office_role, ''))) in ('owner', 'dono')
   and not exists (
     select 1 from public.offices o where o.owner_id = l.id
   );

-- Owners: office_role legado consistente
update public.lawyers l
   set office_role = 'owner'
 where exists (select 1 from public.offices o where o.owner_id = l.id)
   and lower(trim(coalesce(l.office_role, ''))) is distinct from 'owner';

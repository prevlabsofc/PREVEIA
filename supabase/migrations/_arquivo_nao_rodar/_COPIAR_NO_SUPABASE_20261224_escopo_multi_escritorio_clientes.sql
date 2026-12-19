-- Marple — Escopo multi-escritório: eventos de cliente (mover) + permissão move_clients.
-- Idempotente. Depende de can_access_office / office_roles.

-- ---------------------------------------------------------------------------
-- 1) Histórico de eventos do cliente (mover entre escritórios, etc.)
-- ---------------------------------------------------------------------------
create table if not exists public.client_events (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  actor_id uuid references public.lawyers(id) on delete set null,
  office_id uuid references public.offices(id) on delete set null,
  tipo text not null,
  mensagem text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint client_events_tipo_not_blank check (length(trim(tipo)) > 0)
);

create index if not exists client_events_client_idx
  on public.client_events (client_id, created_at desc);

create index if not exists client_events_office_idx
  on public.client_events (office_id, created_at desc)
  where office_id is not null;

alter table public.client_events enable row level security;

drop policy if exists client_events_select on public.client_events;
create policy client_events_select on public.client_events
  for select to authenticated
  using (
    exists (
      select 1 from public.clients c
       where c.id = client_id
         and (
           c.lawyer_id = (select auth.uid())
           or (c.office_id is not null and public.can_access_office(c.office_id))
         )
    )
  );

drop policy if exists client_events_insert on public.client_events;
create policy client_events_insert on public.client_events
  for insert to authenticated
  with check (
    actor_id = (select auth.uid())
    and exists (
      select 1 from public.clients c
       where c.id = client_id
         and (
           c.lawyer_id = (select auth.uid())
           or (c.office_id is not null and public.can_access_office(c.office_id))
         )
    )
  );

revoke all on table public.client_events from public, anon;
grant select, insert on table public.client_events to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Permissão move_clients nos cargos padrão (JSONB)
-- ---------------------------------------------------------------------------
-- Dono / Gestor / Sócio: true; demais: false (se chave ausente, UI/API usa view_all_clients).
update public.office_roles
   set permissoes = coalesce(permissoes, '{}'::jsonb) || jsonb_build_object(
     'move_clients',
     case
       when lower(coalesce(nome, '')) ~ '(ceo|dono|gestor|s[oó]cio|admin)' then true
       when is_system is true then true
       else coalesce((permissoes->>'move_clients')::boolean, false)
     end
   )
 where permissoes is null
    or not (permissoes ? 'move_clients');

-- ---------------------------------------------------------------------------
-- 3) RPC mover cliente entre escritórios (valida can_access_office)
-- ---------------------------------------------------------------------------
create or replace function public.mover_cliente_escritorio(
  p_client_id uuid,
  p_destino_office_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_cli public.clients%rowtype;
  v_origem uuid;
  v_dest_nome text;
  v_origem_nome text;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_cli from public.clients where id = p_client_id for update;
  if not found then
    raise exception 'cliente_nao_encontrado';
  end if;

  v_origem := v_cli.office_id;

  if v_origem is not null and not public.can_access_office(v_origem) then
    raise exception 'sem_acesso_origem';
  end if;

  if v_origem is null and v_cli.lawyer_id is distinct from v_uid then
    raise exception 'sem_acesso_origem';
  end if;

  if p_destino_office_id is null then
    raise exception 'destino_invalido';
  end if;

  if not public.can_access_office(p_destino_office_id) then
    raise exception 'sem_acesso_destino';
  end if;

  if v_origem is not distinct from p_destino_office_id then
    return jsonb_build_object('ok', true, 'unchanged', true);
  end if;

  -- CPF único por office: bloqueia se já existir no destino
  if v_cli.cpf is not null and length(regexp_replace(v_cli.cpf, '[^0-9]', '', 'g')) > 0 then
    if exists (
      select 1 from public.clients c2
       where c2.office_id = p_destino_office_id
         and c2.id is distinct from p_client_id
         and regexp_replace(coalesce(c2.cpf, ''), '[^0-9]', '', 'g')
           = regexp_replace(coalesce(v_cli.cpf, ''), '[^0-9]', '', 'g')
    ) then
      raise exception 'cpf_duplicado_destino';
    end if;
  end if;

  update public.clients
     set office_id = p_destino_office_id
   where id = p_client_id;

  select nome into v_dest_nome from public.offices where id = p_destino_office_id;
  if v_origem is not null then
    select nome into v_origem_nome from public.offices where id = v_origem;
  else
    v_origem_nome := 'Pessoal';
  end if;

  insert into public.client_events (client_id, actor_id, office_id, tipo, mensagem, payload)
  values (
    p_client_id,
    v_uid,
    p_destino_office_id,
    'move_office',
    format('Movido de %s para %s', coalesce(v_origem_nome, 'Pessoal'), coalesce(v_dest_nome, 'Escritório')),
    jsonb_build_object(
      'from_office_id', v_origem,
      'to_office_id', p_destino_office_id,
      'from_label', v_origem_nome,
      'to_label', v_dest_nome
    )
  );

  -- Espelha no histórico de anotações, se a tabela existir
  if to_regclass('public.client_notes') is not null then
    insert into public.client_notes (client_id, lawyer_id, texto)
    values (
      p_client_id,
      v_uid,
      format(
        'Escritório alterado: %s → %s',
        coalesce(v_origem_nome, 'Pessoal'),
        coalesce(v_dest_nome, 'Escritório')
      )
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'from_office_id', v_origem,
    'to_office_id', p_destino_office_id
  );
end;
$$;

revoke all on function public.mover_cliente_escritorio(uuid, uuid) from public, anon;
grant execute on function public.mover_cliente_escritorio(uuid, uuid) to authenticated;

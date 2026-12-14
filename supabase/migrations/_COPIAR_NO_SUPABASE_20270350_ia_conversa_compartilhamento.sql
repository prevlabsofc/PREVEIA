-- ============================================================================
-- Marple — Compartilhamento de conversas Marple IA (Visualizador / Editor)
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
--
-- Contexto: mensagens ficam em ia_conversations.messages (jsonb), sem tabela
-- ia_messages. Papéis de escrita/leitura são aplicados no UPDATE/SELECT da
-- conversa + checagem server-side nas rotas de API.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Tabelas
-- ---------------------------------------------------------------------------

create table if not exists public.conversa_compartilhamentos (
  id uuid primary key default gen_random_uuid(),
  conversa_id uuid not null references public.ia_conversations(id) on delete cascade,
  usuario_id uuid not null references public.lawyers(id) on delete cascade,
  papel text not null check (papel in ('visualizador', 'editor')),
  criado_por uuid not null references public.lawyers(id) on delete cascade,
  criado_em timestamptz not null default now(),
  unique (conversa_id, usuario_id)
);

comment on table public.conversa_compartilhamentos is
  'Acesso compartilhado a conversas Marple IA (exceto o dono em ia_conversations.lawyer_id).';
comment on column public.conversa_compartilhamentos.papel is
  'visualizador = só leitura; editor = lê/envia/renomeia (não gerencia acessos nem exclui).';

create table if not exists public.conversa_pedidos_acesso (
  id uuid primary key default gen_random_uuid(),
  conversa_id uuid not null references public.ia_conversations(id) on delete cascade,
  usuario_id uuid not null references public.lawyers(id) on delete cascade,
  status text not null default 'pendente'
    check (status in ('pendente', 'aprovado', 'recusado', 'cancelado')),
  papel_sugerido text check (papel_sugerido is null or papel_sugerido in ('visualizador', 'editor')),
  resolvido_por uuid references public.lawyers(id) on delete set null,
  resolvido_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (conversa_id, usuario_id)
);

comment on table public.conversa_pedidos_acesso is
  'Pedidos de acesso a conversa Marple IA quando o link é aberto sem permissão.';

create index if not exists conversa_compartilhamentos_conversa_id_idx
  on public.conversa_compartilhamentos (conversa_id);
create index if not exists conversa_compartilhamentos_usuario_id_idx
  on public.conversa_compartilhamentos (usuario_id);
create index if not exists conversa_pedidos_acesso_conversa_id_idx
  on public.conversa_pedidos_acesso (conversa_id);
create index if not exists conversa_pedidos_acesso_usuario_id_idx
  on public.conversa_pedidos_acesso (usuario_id);
create index if not exists conversa_pedidos_acesso_pendente_idx
  on public.conversa_pedidos_acesso (conversa_id, status)
  where status = 'pendente';

-- ---------------------------------------------------------------------------
-- 2) Helpers (SECURITY DEFINER só para evitar recursão RLS; checa auth.uid())
-- ---------------------------------------------------------------------------

create or replace function public.ia_conversa_meu_papel(p_conversa_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_papel text;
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

  select cc.papel into v_papel
    from public.conversa_compartilhamentos cc
   where cc.conversa_id = p_conversa_id
     and cc.usuario_id = v_uid
   limit 1;

  return v_papel;
end;
$$;

comment on function public.ia_conversa_meu_papel(uuid) is
  'Retorna dono|editor|visualizador|null para auth.uid() na conversa.';

create or replace function public.ia_conversa_posso_ler(p_conversa_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.ia_conversa_meu_papel(p_conversa_id) is not null;
$$;

create or replace function public.ia_conversa_posso_editar(p_conversa_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.ia_conversa_meu_papel(p_conversa_id) in ('dono', 'editor');
$$;

create or replace function public.ia_conversa_sou_dono(p_conversa_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.ia_conversa_meu_papel(p_conversa_id) = 'dono';
$$;

create or replace function public.ia_conversa_dono_id(p_conversa_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select c.lawyer_id
    from public.ia_conversations c
   where c.id = p_conversa_id
   limit 1;
$$;

revoke all on function public.ia_conversa_meu_papel(uuid) from public;
revoke all on function public.ia_conversa_posso_ler(uuid) from public;
revoke all on function public.ia_conversa_posso_editar(uuid) from public;
revoke all on function public.ia_conversa_sou_dono(uuid) from public;
revoke all on function public.ia_conversa_dono_id(uuid) from public;
grant execute on function public.ia_conversa_meu_papel(uuid) to authenticated;
grant execute on function public.ia_conversa_posso_ler(uuid) to authenticated;
grant execute on function public.ia_conversa_posso_editar(uuid) to authenticated;
grant execute on function public.ia_conversa_sou_dono(uuid) to authenticated;
grant execute on function public.ia_conversa_dono_id(uuid) to authenticated;

-- Fatia de mensagens (jsonb) sem devolver o array inteiro ao client
create or replace function public.ia_conversa_mensagens_pagina(
  p_conversa_id uuid,
  p_limit int default 30,
  p_before_index int default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_msgs jsonb;
  v_total int;
  v_lim int;
  v_end int;
  v_start int;
  v_slice jsonb := '[]'::jsonb;
  v_i int;
begin
  if not public.ia_conversa_posso_ler(p_conversa_id) then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;

  select coalesce(c.messages, '[]'::jsonb)
    into v_msgs
    from public.ia_conversations c
   where c.id = p_conversa_id;

  if v_msgs is null or jsonb_typeof(v_msgs) <> 'array' then
    return jsonb_build_object(
      'messages', '[]'::jsonb,
      'total', 0,
      'start_index', 0,
      'has_more', false
    );
  end if;

  v_total := jsonb_array_length(v_msgs);
  v_lim := greatest(1, least(coalesce(p_limit, 30), 100));
  v_end := case
    when p_before_index is null then v_total
    else greatest(0, least(p_before_index, v_total))
  end;
  v_start := greatest(0, v_end - v_lim);

  if v_end > v_start then
    for v_i in v_start .. (v_end - 1) loop
      v_slice := v_slice || jsonb_build_array(v_msgs -> v_i);
    end loop;
  end if;

  return jsonb_build_object(
    'messages', v_slice,
    'total', v_total,
    'start_index', v_start,
    'has_more', v_start > 0
  );
end;
$$;

revoke all on function public.ia_conversa_mensagens_pagina(uuid, int, int) from public;
grant execute on function public.ia_conversa_mensagens_pagina(uuid, int, int) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) RLS — compartilhamentos e pedidos
-- ---------------------------------------------------------------------------

alter table public.conversa_compartilhamentos enable row level security;
alter table public.conversa_pedidos_acesso enable row level security;

drop policy if exists conversa_comp_select on public.conversa_compartilhamentos;
drop policy if exists conversa_comp_insert on public.conversa_compartilhamentos;
drop policy if exists conversa_comp_update on public.conversa_compartilhamentos;
drop policy if exists conversa_comp_delete on public.conversa_compartilhamentos;

create policy conversa_comp_select on public.conversa_compartilhamentos
  for select to authenticated
  using (
    usuario_id = (select auth.uid())
    or public.ia_conversa_sou_dono(conversa_id)
  );

create policy conversa_comp_insert on public.conversa_compartilhamentos
  for insert to authenticated
  with check (
    public.ia_conversa_sou_dono(conversa_id)
    and criado_por = (select auth.uid())
    and usuario_id <> (select auth.uid())
  );

create policy conversa_comp_update on public.conversa_compartilhamentos
  for update to authenticated
  using (public.ia_conversa_sou_dono(conversa_id))
  with check (public.ia_conversa_sou_dono(conversa_id));

create policy conversa_comp_delete on public.conversa_compartilhamentos
  for delete to authenticated
  using (
    public.ia_conversa_sou_dono(conversa_id)
    or usuario_id = (select auth.uid())
  );

drop policy if exists conversa_pedido_select on public.conversa_pedidos_acesso;
drop policy if exists conversa_pedido_insert on public.conversa_pedidos_acesso;
drop policy if exists conversa_pedido_update on public.conversa_pedidos_acesso;
drop policy if exists conversa_pedido_delete on public.conversa_pedidos_acesso;

create policy conversa_pedido_select on public.conversa_pedidos_acesso
  for select to authenticated
  using (
    usuario_id = (select auth.uid())
    or public.ia_conversa_sou_dono(conversa_id)
  );

create policy conversa_pedido_insert on public.conversa_pedidos_acesso
  for insert to authenticated
  with check (
    usuario_id = (select auth.uid())
    and status = 'pendente'
    and not public.ia_conversa_posso_ler(conversa_id)
  );

create policy conversa_pedido_update on public.conversa_pedidos_acesso
  for update to authenticated
  using (
    public.ia_conversa_sou_dono(conversa_id)
    or (usuario_id = (select auth.uid()) and status = 'pendente')
  )
  with check (
    public.ia_conversa_sou_dono(conversa_id)
    or (usuario_id = (select auth.uid()) and status in ('pendente', 'cancelado'))
  );

create policy conversa_pedido_delete on public.conversa_pedidos_acesso
  for delete to authenticated
  using (
    public.ia_conversa_sou_dono(conversa_id)
    or usuario_id = (select auth.uid())
  );

grant select, insert, update, delete on public.conversa_compartilhamentos to authenticated;
grant select, insert, update, delete on public.conversa_pedidos_acesso to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Ajustar RLS de ia_conversations (mantém dono; adiciona compartilhado)
-- ---------------------------------------------------------------------------

alter table public.ia_conversations enable row level security;

do $$
declare
  r record;
begin
  for r in
    select policyname
      from pg_policies
     where schemaname = 'public'
       and tablename = 'ia_conversations'
  loop
    execute format('drop policy if exists %I on public.ia_conversations', r.policyname);
  end loop;
end $$;

create policy ia_conversations_select on public.ia_conversations
  for select to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.ia_conversa_posso_ler(id)
  );

create policy ia_conversations_insert on public.ia_conversations
  for insert to authenticated
  with check (lawyer_id = (select auth.uid()));

-- Dono: tudo. Editor: atualiza (mensagens/título). Visualizador: sem UPDATE
-- (não há tabela de mensagens — insert de mensagem = update do jsonb).
create policy ia_conversations_update on public.ia_conversations
  for update to authenticated
  using (public.ia_conversa_posso_editar(id))
  with check (
    public.ia_conversa_posso_editar(id)
    and lawyer_id = public.ia_conversa_dono_id(id)
  );

create policy ia_conversations_delete on public.ia_conversations
  for delete to authenticated
  using (lawyer_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 5) Notificação: tipo para pedido de acesso
-- ---------------------------------------------------------------------------

alter table public.notifications drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check
  check (
    type is null
    or type in (
      'chat_message',
      'chat',
      'task_assigned',
      'task_done',
      'task_due',
      'task_overdue',
      'task',
      'prazo_tarefa',
      'invite_accepted',
      'office_joined',
      'office_invite',
      'role_changed',
      'petition_generated',
      'client_created',
      'lembrete_contato',
      'success',
      'warning',
      'info',
      'error',
      'cota',
      'aprovacao_cliente',
      'intimacao_nova',
      'intimacao_lembrete',
      'portal_documento',
      'whatsapp_inbound',
      'whatsapp_limite',
      'ia_pedido_acesso'
    )
  );

comment on constraint notifications_type_check on public.notifications is
  'Tipos canônicos de notificação (lib/notifications.ts → NOTIFICATION_TYPES).';

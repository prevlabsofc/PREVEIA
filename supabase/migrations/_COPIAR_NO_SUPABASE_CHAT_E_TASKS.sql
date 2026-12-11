-- chat_v2 corrigido (cast office_id text/uuid) + tasks

-- ##### 20261210_chat_v2.sql #####
-- ============================================================================
-- Marple — Chat Interno v2
-- Conversas privadas (1×1), grupos e canal Geral por escritório.
-- Inclui: leitura não lida (chat_reads), Realtime, RLS, triggers de notificação
-- e migração dos dados legados de chat_escritorio → canal Geral.
-- ============================================================================

-- ============================================================================
-- 1. TABELAS
-- ============================================================================

-- Conversas (private | group | general)
create table if not exists public.chat_conversations (
  id                   uuid primary key default gen_random_uuid(),
  office_id            uuid not null,
  type                 text not null check (type in ('private', 'group', 'general')),
  name                 text,          -- para group e general
  created_by           uuid references public.lawyers(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  last_message_content text,          -- desnormalizado para listagem rápida
  last_message_sender  text,
  last_message_at      timestamptz
);

-- Membros de cada conversa
create table if not exists public.chat_conversation_members (
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  user_id         uuid not null references public.lawyers(id) on delete cascade,
  joined_at       timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

-- Mensagens (substitui o papel de chat_escritorio para conversas tipadas)
create table if not exists public.chat_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  sender_id       uuid not null references public.lawyers(id) on delete cascade,
  sender_name     text,
  content         text not null,
  created_at      timestamptz not null default now()
);

-- Controle de leitura por usuário por conversa
create table if not exists public.chat_reads (
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  user_id         uuid not null references public.lawyers(id) on delete cascade,
  last_read_at    timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

-- ============================================================================
-- 2. ÍNDICES
-- ============================================================================

create index if not exists chat_conversations_office_updated_idx
  on public.chat_conversations (office_id, updated_at desc);

create index if not exists chat_members_user_idx
  on public.chat_conversation_members (user_id);

create index if not exists chat_messages_conv_created_idx
  on public.chat_messages (conversation_id, created_at);

create index if not exists chat_reads_user_idx
  on public.chat_reads (user_id);

-- ============================================================================
-- 3. FUNÇÕES AUXILIARES
-- ============================================================================

-- Verifica se o usuário autenticado é membro da conversa.
-- SECURITY DEFINER para ser usada em políticas RLS.
create or replace function public.sou_membro_conversa(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.chat_conversation_members
    where conversation_id = p_conversation_id
      and user_id = (select auth.uid())
  );
$$;

-- Verifica se o usuário pode criar grupos.
-- Não depende de public.cargos (pode não existir): usa office_members / owner.
create or replace function public.pode_criar_grupo()
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_ok boolean;
begin
  -- Legado: tabela cargos, se existir
  if to_regclass('public.cargos') is not null then
    select c.acesso_total into v_ok
      from public.lawyers l
      join public.cargos c on c.cargo = l.cargo
     where l.id = auth.uid();
    if v_ok is not null then
      return v_ok;
    end if;
  end if;

  -- Novo modelo: dono/gestor do escritório
  if exists (
    select 1
      from public.office_members om
     where om.lawyer_id = auth.uid()
       and om.role in ('dono', 'gestor')
  ) then
    return true;
  end if;

  -- Fallback: office_role = owner
  select (office_role = 'owner') into v_ok
    from public.lawyers
   where id = auth.uid();

  return coalesce(v_ok, false);
end;
$$;

-- Contagem total de mensagens não lidas para o usuário autenticado.
create or replace function public.chat_unread_total()
returns integer
language sql
stable
security definer
set search_path = public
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
      where msg.sender_id <> (select auth.uid())
        and msg.created_at > coalesce(cr.last_read_at, '1970-01-01'::timestamptz)
    ),
    0
  );
$$;

-- Contagem de não lidas por conversa para o usuário autenticado.
create or replace function public.chat_unread_per_conv()
returns table (conversation_id uuid, unread_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select msg.conversation_id, count(msg.id) as unread_count
    from public.chat_messages msg
    join public.chat_conversation_members cm
      on cm.conversation_id = msg.conversation_id
     and cm.user_id = (select auth.uid())
    left join public.chat_reads cr
      on cr.conversation_id = msg.conversation_id
     and cr.user_id = (select auth.uid())
   where msg.sender_id <> (select auth.uid())
     and msg.created_at > coalesce(cr.last_read_at, '1970-01-01'::timestamptz)
   group by msg.conversation_id;
$$;

-- ============================================================================
-- 4. RLS
-- ============================================================================

alter table public.chat_conversations enable row level security;
alter table public.chat_conversation_members enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_reads enable row level security;

-- Grants básicos
grant select, insert on public.chat_conversations          to authenticated;
grant select, insert, delete on public.chat_conversation_members to authenticated;
grant select, insert on public.chat_messages               to authenticated;
grant select, insert, update on public.chat_reads          to authenticated;

-- ----- chat_conversations -----
drop policy if exists "chat_conv_select" on public.chat_conversations;
create policy "chat_conv_select" on public.chat_conversations
  for select to authenticated
  using (public.sou_membro_conversa(id));

drop policy if exists "chat_conv_insert" on public.chat_conversations;
create policy "chat_conv_insert" on public.chat_conversations
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (
      (type = 'private' and office_id = public.current_office_id())
      or (type = 'group'  and office_id = public.current_office_id() and public.pode_criar_grupo())
      -- type = 'general' só via seed/migration (security definer)
    )
  );

-- ----- chat_conversation_members -----
drop policy if exists "chat_members_select" on public.chat_conversation_members;
create policy "chat_members_select" on public.chat_conversation_members
  for select to authenticated
  using (public.sou_membro_conversa(conversation_id));

drop policy if exists "chat_members_insert" on public.chat_conversation_members;
create policy "chat_members_insert" on public.chat_conversation_members
  for insert to authenticated
  with check (
    -- criador da conversa pode adicionar membros (bootstrap)
    exists (
      select 1 from public.chat_conversations c
      where c.id = conversation_id
        and c.office_id = public.current_office_id()
        and (
          c.created_by = (select auth.uid())
          or public.sou_membro_conversa(conversation_id)
        )
    )
    -- o membro adicionado deve ser do mesmo escritório
    and exists (
      select 1 from public.lawyers l
      where l.id = user_id
        and l.office_id = public.current_office_id()
    )
  );

drop policy if exists "chat_members_delete" on public.chat_conversation_members;
create policy "chat_members_delete" on public.chat_conversation_members
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ----- chat_messages -----
drop policy if exists "chat_messages_select" on public.chat_messages;
create policy "chat_messages_select" on public.chat_messages
  for select to authenticated
  using (public.sou_membro_conversa(conversation_id));

drop policy if exists "chat_messages_insert" on public.chat_messages;
create policy "chat_messages_insert" on public.chat_messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.sou_membro_conversa(conversation_id)
  );

-- ----- chat_reads -----
drop policy if exists "chat_reads_select" on public.chat_reads;
create policy "chat_reads_select" on public.chat_reads
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "chat_reads_insert" on public.chat_reads;
create policy "chat_reads_insert" on public.chat_reads
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "chat_reads_update" on public.chat_reads;
create policy "chat_reads_update" on public.chat_reads
  for update to authenticated
  using  (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ============================================================================
-- 5. TRIGGER: atualizar conversa ao chegar nova mensagem (desnormalização)
-- ============================================================================

create or replace function public.chat_update_conversation_ts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.chat_conversations
     set updated_at           = now(),
         last_message_content = left(new.content, 100),
         last_message_sender  = new.sender_name,
         last_message_at      = new.created_at
   where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists chat_msg_update_ts on public.chat_messages;
create trigger chat_msg_update_ts
  after insert on public.chat_messages
  for each row execute function public.chat_update_conversation_ts();

-- ============================================================================
-- 6. TRIGGER: notificação no sininho para membros não-remetentes
-- ============================================================================

create or replace function public.chat_notify_members()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sender_name text;
  v_member_id   uuid;
begin
  if to_regclass('public.notifications') is null then
    return new;
  end if;

  v_sender_name := coalesce(new.sender_name, 'Membro da equipe');

  for v_member_id in
    select user_id
      from public.chat_conversation_members
     where conversation_id = new.conversation_id
       and user_id <> new.sender_id
  loop
    insert into public.notifications (lawyer_id, title, type, link)
    values (
      v_member_id,
      v_sender_name || ': ' || left(new.content, 60),
      'chat_message',
      '/chat'
    );
  end loop;

  return new;
end;
$$;

drop trigger if exists chat_msg_notify on public.chat_messages;
create trigger chat_msg_notify
  after insert on public.chat_messages
  for each row execute function public.chat_notify_members();

-- ============================================================================
-- 7. TRIGGER: adicionar novo membro ao canal GERAL ao entrar no escritório
-- ============================================================================

create or replace function public.chat_add_to_geral()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_geral_id uuid;
begin
  -- Só age quando office_id é preenchido (INSERT ou UPDATE com office_id)
  if new.office_id is null then
    return new;
  end if;

  -- Se foi UPDATE e office_id não mudou, não repete
  if tg_op = 'UPDATE' and old.office_id is not distinct from new.office_id then
    return new;
  end if;

  select id into v_geral_id
    from public.chat_conversations
   where office_id = new.office_id
     and type = 'general'
   limit 1;

  if v_geral_id is not null then
    insert into public.chat_conversation_members (conversation_id, user_id)
    values (v_geral_id, new.id)
    on conflict do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists chat_lawyer_join_geral on public.lawyers;
create trigger chat_lawyer_join_geral
  after insert or update of office_id on public.lawyers
  for each row execute function public.chat_add_to_geral();

-- ============================================================================
-- 8. REALTIME
-- ============================================================================

alter table public.chat_conversations          replica identity full;
alter table public.chat_conversation_members   replica identity full;
alter table public.chat_messages               replica identity full;
alter table public.chat_reads                  replica identity full;

do $$
begin
  if not exists (select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_conversations') then
    alter publication supabase_realtime add table public.chat_conversations;
  end if;
  if not exists (select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_conversation_members') then
    alter publication supabase_realtime add table public.chat_conversation_members;
  end if;
  if not exists (select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages') then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
  if not exists (select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_reads') then
    alter publication supabase_realtime add table public.chat_reads;
  end if;
end
$$;

-- ============================================================================
-- 9. SEED: canal GERAL para escritórios existentes + migração legado
-- ============================================================================

do $$
declare
  v_office_id  uuid;
  v_conv_id    uuid;
  v_owner_id   uuid;
begin
  for v_office_id in
    select distinct office_id from public.lawyers where office_id is not null
  loop
    -- Pula se já existe canal geral para este escritório
    if exists (
      select 1 from public.chat_conversations
       where office_id = v_office_id and type = 'general'
    ) then
      continue;
    end if;

    -- Dono do escritório como criador
    select id into v_owner_id
      from public.lawyers
     where office_id = v_office_id and office_role = 'owner'
     limit 1;

    -- Criar canal geral
    insert into public.chat_conversations (office_id, type, name, created_by)
    values (v_office_id, 'general', 'Geral', v_owner_id)
    returning id into v_conv_id;

    -- Adicionar todos os membros atuais do escritório
    insert into public.chat_conversation_members (conversation_id, user_id)
    select v_conv_id, l.id
      from public.lawyers l
     where l.office_id = v_office_id
    on conflict do nothing;
  end loop;
end $$;

-- Migrar mensagens legadas (chat_escritorio → canal Geral correspondente).
-- Desativa triggers durante o backfill para não criar notificações antigas.
do $$
begin
  if to_regclass('public.chat_escritorio') is null then
    return;
  end if;

  alter table public.chat_messages disable trigger chat_msg_notify;
  alter table public.chat_messages disable trigger chat_msg_update_ts;

  -- ce.office_id pode ser text (legado); conv.office_id é uuid → compara via ::text
  insert into public.chat_messages (conversation_id, sender_id, sender_name, content, created_at)
  select
    conv.id,
    ce.lawyer_id,
    ce.lawyer_name,
    ce.mensagem,
    ce.created_at
  from public.chat_escritorio ce
  join public.chat_conversations conv
    on conv.type = 'general'
   and conv.office_id::text = ce.office_id::text
  where ce.mensagem is not null
    -- evita duplicatas se a migration já foi rodada antes
    and not exists (
      select 1 from public.chat_messages m
       where m.conversation_id = conv.id
         and m.sender_id       = ce.lawyer_id
         and m.created_at      = ce.created_at
         and m.content         = ce.mensagem
    )
  on conflict do nothing;

  alter table public.chat_messages enable trigger chat_msg_notify;
  alter table public.chat_messages enable trigger chat_msg_update_ts;

  -- Atualizar metadados desnormalizados nas conversas gerais após backfill
  update public.chat_conversations c
     set updated_at           = coalesce(
                                  (select max(m.created_at) from public.chat_messages m where m.conversation_id = c.id),
                                  c.created_at),
         last_message_at      = (select max(m.created_at) from public.chat_messages m where m.conversation_id = c.id),
         last_message_content = (select left(m.content, 100) from public.chat_messages m where m.conversation_id = c.id order by m.created_at desc limit 1),
         last_message_sender  = (select m.sender_name from public.chat_messages m where m.conversation_id = c.id order by m.created_at desc limit 1)
   where c.type = 'general';
end $$;

-- ============================================================================
-- 10. PRIVILEGES
-- ============================================================================

revoke execute on function public.sou_membro_conversa(uuid) from public, anon;
revoke execute on function public.pode_criar_grupo()        from public, anon;
revoke execute on function public.chat_unread_total()       from public, anon;
revoke execute on function public.chat_unread_per_conv()    from public, anon;

grant execute on function public.sou_membro_conversa(uuid) to authenticated;
grant execute on function public.pode_criar_grupo()        to authenticated;
grant execute on function public.chat_unread_total()       to authenticated;
grant execute on function public.chat_unread_per_conv()    to authenticated;


-- ##### 20261213_tasks.sql #####
-- Marple — Sistema de Tarefas da equipe
-- Idempotente. Depende de offices, office_members, office_roles e
-- user_has_office_permission (20261212_office_roles_permissoes_convites.sql).
-- Permissões create_assign_tasks / view_all_tasks já estão no seed de cargos.

-- ---------------------------------------------------------------------------
-- 1) Tabela tasks
-- ---------------------------------------------------------------------------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  office_id uuid not null references public.offices(id) on delete cascade,
  titulo text not null,
  descricao text,
  criado_por uuid not null references public.lawyers(id) on delete cascade,
  responsavel_id uuid not null references public.lawyers(id) on delete cascade,
  status text not null default 'a_fazer'
    check (status in ('a_fazer', 'em_andamento', 'concluida')),
  prioridade text not null default 'normal'
    check (prioridade in ('baixa', 'normal', 'alta', 'urgente')),
  prazo date,
  cliente_id uuid references public.clients(id) on delete set null,
  tipo_peticao text,
  document_id uuid references public.documents(id) on delete set null,
  checklist jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  concluida_em timestamptz,
  constraint tasks_titulo_not_blank check (length(trim(titulo)) > 0)
);

create index if not exists tasks_office_id_idx
  on public.tasks (office_id);

create index if not exists tasks_responsavel_idx
  on public.tasks (office_id, responsavel_id, status);

create index if not exists tasks_status_idx
  on public.tasks (office_id, status);

create index if not exists tasks_prazo_idx
  on public.tasks (prazo)
  where status <> 'concluida' and prazo is not null;

create index if not exists tasks_cliente_peticao_idx
  on public.tasks (office_id, cliente_id, tipo_peticao, responsavel_id)
  where status <> 'concluida' and cliente_id is not null and tipo_peticao is not null;

create index if not exists tasks_concluida_em_idx
  on public.tasks (office_id, responsavel_id, concluida_em)
  where status = 'concluida';

-- ---------------------------------------------------------------------------
-- 2) Notificações: coluna read para bolinha de não lidas
-- ---------------------------------------------------------------------------
alter table public.notifications
  add column if not exists read boolean not null default false;

create index if not exists notifications_lawyer_unread_idx
  on public.notifications (lawyer_id, created_at desc)
  where read = false;

-- ---------------------------------------------------------------------------
-- 3) RLS
-- ---------------------------------------------------------------------------
alter table public.tasks enable row level security;

-- SELECT: membro do escritório vê as próprias; quem tem view_all_tasks vê todas
drop policy if exists tasks_select on public.tasks;
create policy tasks_select on public.tasks
  for select to authenticated
  using (
    public.is_office_member(office_id)
    and (
      responsavel_id = auth.uid()
      or criado_por = auth.uid()
      or public.user_has_office_permission('view_all_tasks', office_id)
    )
  );

-- INSERT: membro; se atribuir a outro, precisa create_assign_tasks
drop policy if exists tasks_insert on public.tasks;
create policy tasks_insert on public.tasks
  for insert to authenticated
  with check (
    public.is_office_member(office_id)
    and criado_por = auth.uid()
    and (
      responsavel_id = auth.uid()
      or public.user_has_office_permission('create_assign_tasks', office_id)
    )
  );

-- UPDATE: criador, responsável ou quem atribui tarefas.
-- WITH CHECK: sem create_assign_tasks, o responsável precisa continuar sendo
-- o próprio usuário (impede reatribuição indevida).
drop policy if exists tasks_update on public.tasks;
create policy tasks_update on public.tasks
  for update to authenticated
  using (
    public.is_office_member(office_id)
    and (
      responsavel_id = auth.uid()
      or criado_por = auth.uid()
      or public.user_has_office_permission('create_assign_tasks', office_id)
    )
  )
  with check (
    public.is_office_member(office_id)
    and (
      public.user_has_office_permission('create_assign_tasks', office_id)
      or responsavel_id = auth.uid()
    )
  );

-- DELETE: criador ou quem atribui
drop policy if exists tasks_delete on public.tasks;
create policy tasks_delete on public.tasks
  for delete to authenticated
  using (
    public.is_office_member(office_id)
    and (
      criado_por = auth.uid()
      or public.user_has_office_permission('create_assign_tasks', office_id)
    )
  );

grant select, insert, update, delete on public.tasks to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Auto-conclusão ao gerar petição (RPC usada pelo backend com service role
--    ou pelo próprio usuário autenticado).
-- ---------------------------------------------------------------------------
create or replace function public.concluir_tarefas_por_peticao(
  p_office_id uuid,
  p_lawyer_id uuid,
  p_cliente_id uuid,
  p_tipo_peticao text,
  p_document_id uuid
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer := 0;
  r record;
  v_checklist jsonb;
  v_item jsonb;
  v_novo jsonb;
  v_i integer;
  v_texto text;
begin
  if p_office_id is null or p_lawyer_id is null or p_cliente_id is null
     or p_tipo_peticao is null or length(trim(p_tipo_peticao)) = 0 then
    return 0;
  end if;

  for r in
    select id, checklist
      from public.tasks
     where office_id = p_office_id
       and responsavel_id = p_lawyer_id
       and cliente_id = p_cliente_id
       and tipo_peticao = p_tipo_peticao
       and status <> 'concluida'
  loop
    v_checklist := coalesce(r.checklist, '[]'::jsonb);
    if jsonb_typeof(v_checklist) <> 'array' then
      v_checklist := '[]'::jsonb;
    end if;

    v_novo := '[]'::jsonb;
    for v_i in 0 .. greatest(jsonb_array_length(v_checklist) - 1, -1) loop
      v_item := v_checklist -> v_i;
      v_texto := lower(coalesce(v_item ->> 'texto', ''));
      if v_texto like '%gerar peti%' or v_texto = 'gerar peticao' or v_texto = 'gerar petição' then
        v_item := v_item || jsonb_build_object('feito', true);
      end if;
      v_novo := v_novo || jsonb_build_array(v_item);
    end loop;

    update public.tasks
       set status = 'concluida',
           concluida_em = coalesce(concluida_em, now()),
           document_id = coalesce(document_id, p_document_id),
           checklist = v_novo
     where id = r.id;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.concluir_tarefas_por_peticao(uuid, uuid, uuid, text, uuid)
  from public, anon;
grant execute on function public.concluir_tarefas_por_peticao(uuid, uuid, uuid, text, uuid)
  to authenticated, service_role;

comment on table public.tasks is
  'Tarefas da equipe do escritório. Atribuição a terceiros exige create_assign_tasks.';
comment on function public.concluir_tarefas_por_peticao(uuid, uuid, uuid, text, uuid) is
  'Marca tarefas ligadas a cliente+tipo_peticao como concluídas e checa item Gerar petição.';



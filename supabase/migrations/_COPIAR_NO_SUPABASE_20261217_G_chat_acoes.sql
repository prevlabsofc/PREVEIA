-- =====================================================================
-- COPIAR E COLAR NO SUPABASE SQL EDITOR
-- Espelho de: 20261217_G_chat_acoes.sql
-- NÃO rode via CLI neste fluxo — cole manualmente no Dashboard.
-- =====================================================================
-- ============================================================================
-- Marple — Estrutura de ações do chat IA Geral + travas (F2-01 / Prompt G)
-- Log de ações, ações pendentes (confirmação) e tokens de desfazer.
-- Idempotente. NÃO aplica sozinho: use _COPIAR_NO_SUPABASE_20261217_G_chat_acoes.sql
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Log de ações executadas pelo chat
-- ---------------------------------------------------------------------------

create table if not exists public.chat_acoes_log (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.lawyers(id) on delete cascade,
  office_id       uuid references public.offices(id) on delete set null,
  acao            text not null,
  -- Resumo da entrada SEM dados sensíveis (sem CPF completo, sem laudo).
  entrada_resumo  text not null default '',
  resultado       text not null default '',
  sucesso         boolean not null default true,
  reversivel      boolean not null default false,
  -- Token de desfazer (uso único, válido 10 min quando reversivel=true).
  undo_token      text,
  undo_expires_at timestamptz,
  undo_usado_em   timestamptz,
  -- Payload mínimo para o handler de desfazer (sem dados sensíveis).
  undo_payload    jsonb,
  conversation_id uuid,
  created_at      timestamptz not null default now()
);

create index if not exists chat_acoes_log_user_created_idx
  on public.chat_acoes_log (user_id, created_at desc);

create index if not exists chat_acoes_log_office_created_idx
  on public.chat_acoes_log (office_id, created_at desc)
  where office_id is not null;

create unique index if not exists chat_acoes_log_undo_token_uidx
  on public.chat_acoes_log (undo_token)
  where undo_token is not null;

comment on table public.chat_acoes_log is
  'Auditoria de ações executadas via tool use no chat IA Geral (F2-01).';

comment on column public.chat_acoes_log.entrada_resumo is
  'Resumo sanitizado da entrada (sem CPF completo, laudos ou PII sensível).';

comment on column public.chat_acoes_log.undo_token is
  'Token de desfazer; válido por 10 minutos quando reversivel=true.';

-- ---------------------------------------------------------------------------
-- 2) Ações pendentes (confirmação antes de apagar/alterar/consumir cota)
-- ---------------------------------------------------------------------------

create table if not exists public.chat_acoes_pendentes (
  id              uuid primary key default gen_random_uuid(),
  token           text not null,
  user_id         uuid not null references public.lawyers(id) on delete cascade,
  office_id       uuid references public.offices(id) on delete set null,
  acao            text not null,
  -- Entrada validada (json) para reexecutar após Confirmar.
  input           jsonb not null default '{}'::jsonb,
  -- Texto exibido no cartão: o que vai acontecer.
  resumo          text not null default '',
  -- Info de cota opcional (tipo, quantidade, usado, limite).
  cota_info       jsonb,
  conversation_id uuid,
  expires_at      timestamptz not null,
  used_at         timestamptz,
  cancelled_at    timestamptz,
  created_at      timestamptz not null default now(),
  constraint chat_acoes_pendentes_token_unique unique (token)
);

create index if not exists chat_acoes_pendentes_user_idx
  on public.chat_acoes_pendentes (user_id, created_at desc);

create index if not exists chat_acoes_pendentes_expires_idx
  on public.chat_acoes_pendentes (expires_at)
  where used_at is null and cancelled_at is null;

comment on table public.chat_acoes_pendentes is
  'Ações do chat aguardando Confirmar/Cancelar (token único, 10 min, uso único).';

-- ---------------------------------------------------------------------------
-- 3) RLS
-- ---------------------------------------------------------------------------

alter table public.chat_acoes_log enable row level security;
alter table public.chat_acoes_pendentes enable row level security;

revoke all on table public.chat_acoes_log from anon, authenticated;
revoke all on table public.chat_acoes_pendentes from anon, authenticated;

grant select, insert, update on public.chat_acoes_log to authenticated;
grant select, insert, update on public.chat_acoes_pendentes to authenticated;

-- Log: só o próprio usuário (ou membro do office) lê; insert só como self.
drop policy if exists chat_acoes_log_select on public.chat_acoes_log;
create policy chat_acoes_log_select on public.chat_acoes_log
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
  );

drop policy if exists chat_acoes_log_insert on public.chat_acoes_log;
create policy chat_acoes_log_insert on public.chat_acoes_log
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

drop policy if exists chat_acoes_log_update on public.chat_acoes_log;
create policy chat_acoes_log_update on public.chat_acoes_log
  for update to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_super_admin()
  )
  with check (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

-- Pendentes: só o dono da ação.
drop policy if exists chat_acoes_pendentes_select on public.chat_acoes_pendentes;
create policy chat_acoes_pendentes_select on public.chat_acoes_pendentes
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

drop policy if exists chat_acoes_pendentes_insert on public.chat_acoes_pendentes;
create policy chat_acoes_pendentes_insert on public.chat_acoes_pendentes
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

drop policy if exists chat_acoes_pendentes_update on public.chat_acoes_pendentes;
create policy chat_acoes_pendentes_update on public.chat_acoes_pendentes
  for update to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_super_admin()
  )
  with check (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

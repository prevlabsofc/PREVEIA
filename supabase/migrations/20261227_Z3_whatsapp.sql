-- ============================================================================
-- Marple — PROMPT Z3: WhatsApp oficial (Cloud API Meta) para cliente final
-- Opt-in/opt-out (LGPD), mensagens/status, conversas/custos, limite mensal.
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Limite mensal configurável por escritório (override do plano)
-- ---------------------------------------------------------------------------

alter table public.offices
  add column if not exists whatsapp_limite_mensal int;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'offices_whatsapp_limite_mensal_check'
  ) then
    alter table public.offices
      add constraint offices_whatsapp_limite_mensal_check
      check (
        whatsapp_limite_mensal is null
        or (whatsapp_limite_mensal >= 0 and whatsapp_limite_mensal <= 1000000)
      );
  end if;
end $$;

comment on column public.offices.whatsapp_limite_mensal is
  'Override do limite de conversas WhatsApp/mês. NULL = usa padrão do plano (lib/planos/limites).';

-- ---------------------------------------------------------------------------
-- 2) Consentimento WhatsApp (histórico de opt-in / opt-out — LGPD)
-- Alinhado ao modelo de aceite (versão/data/IP) da migration 20261222_U.
-- ---------------------------------------------------------------------------

create table if not exists public.whatsapp_consentimentos (
  id              uuid primary key default gen_random_uuid(),
  client_id       uuid not null references public.clients(id) on delete cascade,
  office_id       uuid references public.offices(id) on delete set null,
  telefone_e164   text not null,
  status          text not null
                  check (status in ('opted_in', 'opted_out')),
  origem          text not null default 'ficha'
                  check (origem in (
                    'portal_aceite',
                    'cadastro',
                    'ficha',
                    'opt_out_link',
                    'opt_out_reply',
                    'sistema'
                  )),
  registrado_em   timestamptz not null default now(),
  ip              text,
  user_agent      text,
  meta            jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);

create index if not exists whatsapp_consentimentos_client_idx
  on public.whatsapp_consentimentos (client_id, registrado_em desc);

create index if not exists whatsapp_consentimentos_office_idx
  on public.whatsapp_consentimentos (office_id, registrado_em desc);

create index if not exists whatsapp_consentimentos_telefone_idx
  on public.whatsapp_consentimentos (telefone_e164, registrado_em desc);

comment on table public.whatsapp_consentimentos is
  'Histórico LGPD de opt-in/opt-out WhatsApp do cliente final (data, origem, IP).';

alter table public.whatsapp_consentimentos enable row level security;

grant select on public.whatsapp_consentimentos to authenticated;
grant select, insert, update, delete on public.whatsapp_consentimentos to service_role;

drop policy if exists whatsapp_consentimentos_select on public.whatsapp_consentimentos;
create policy whatsapp_consentimentos_select on public.whatsapp_consentimentos
  for select to authenticated
  using (
    office_id is not null
    and public.is_office_member(office_id)
    or public.is_super_admin()
  );

-- Insert/update só via service_role (APIs server-side). Sem policy authenticated INSERT.

-- Snapshot rápido no cliente (denormalizado a partir do último consentimento)
alter table public.clients
  add column if not exists whatsapp_opt_in_em timestamptz;

alter table public.clients
  add column if not exists whatsapp_opt_out_em timestamptz;

comment on column public.clients.whatsapp_opt_in_em is
  'Último opt-in WhatsApp registrado (NULL = sem consentimento ativo).';
comment on column public.clients.whatsapp_opt_out_em is
  'Último opt-out WhatsApp. Se >= whatsapp_opt_in_em, não enviar.';

-- ---------------------------------------------------------------------------
-- 3) Conversas (janela de cobrança Meta — custo por conversa)
-- ---------------------------------------------------------------------------

create table if not exists public.whatsapp_conversas (
  id                    uuid primary key default gen_random_uuid(),
  office_id             uuid not null references public.offices(id) on delete cascade,
  client_id             uuid references public.clients(id) on delete set null,
  telefone_e164         text not null,
  meta_conversation_id  text,
  categoria             text not null default 'utility'
                        check (categoria in (
                          'utility',
                          'marketing',
                          'authentication',
                          'service'
                        )),
  iniciada_em           timestamptz not null default now(),
  expira_em             timestamptz,
  mes_ref               text not null,
  custo_estimado_usd    numeric(12, 6) not null default 0,
  custo_estimado_brl    numeric(12, 4) not null default 0,
  billable              boolean not null default true,
  meta                  jsonb not null default '{}'::jsonb,
  created_at            timestamptz not null default now(),
  constraint whatsapp_conversas_mes_ref_check
    check (mes_ref ~ '^[0-9]{4}-[0-9]{2}$')
);

create index if not exists whatsapp_conversas_office_mes_idx
  on public.whatsapp_conversas (office_id, mes_ref, created_at desc);

create index if not exists whatsapp_conversas_client_idx
  on public.whatsapp_conversas (client_id, created_at desc);

create index if not exists whatsapp_conversas_telefone_idx
  on public.whatsapp_conversas (telefone_e164, iniciada_em desc);

create unique index if not exists whatsapp_conversas_meta_id_uidx
  on public.whatsapp_conversas (meta_conversation_id)
  where meta_conversation_id is not null;

comment on table public.whatsapp_conversas is
  'Conversas WhatsApp cobradas pela Meta (CBP). Custo estimado por escritório/mês.';

alter table public.whatsapp_conversas enable row level security;

grant select on public.whatsapp_conversas to authenticated;
grant select, insert, update, delete on public.whatsapp_conversas to service_role;

drop policy if exists whatsapp_conversas_select on public.whatsapp_conversas;
create policy whatsapp_conversas_select on public.whatsapp_conversas
  for select to authenticated
  using (
    public.is_office_member(office_id)
    or public.is_super_admin()
  );

-- ---------------------------------------------------------------------------
-- 4) Mensagens + status (enviado, entregue, lido, falhou)
-- ---------------------------------------------------------------------------

create table if not exists public.whatsapp_mensagens (
  id              uuid primary key default gen_random_uuid(),
  office_id       uuid not null references public.offices(id) on delete cascade,
  client_id       uuid references public.clients(id) on delete set null,
  conversa_id     uuid references public.whatsapp_conversas(id) on delete set null,
  wamid           text,
  direcao         text not null
                  check (direcao in ('outbound', 'inbound')),
  template_nome   text,
  corpo           text,
  status          text not null default 'queued'
                  check (status in (
                    'queued',
                    'sent',
                    'delivered',
                    'read',
                    'failed',
                    'received'
                  )),
  status_em       timestamptz,
  erro_codigo     text,
  erro_mensagem   text,
  telefone_e164   text,
  meta            jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);

create unique index if not exists whatsapp_mensagens_wamid_uidx
  on public.whatsapp_mensagens (wamid)
  where wamid is not null;

create index if not exists whatsapp_mensagens_office_idx
  on public.whatsapp_mensagens (office_id, created_at desc);

create index if not exists whatsapp_mensagens_client_idx
  on public.whatsapp_mensagens (client_id, created_at desc);

create index if not exists whatsapp_mensagens_status_idx
  on public.whatsapp_mensagens (status, status_em desc);

comment on table public.whatsapp_mensagens is
  'Log de mensagens WhatsApp Cloud API (templates outbound + respostas inbound + status).';

alter table public.whatsapp_mensagens enable row level security;

grant select on public.whatsapp_mensagens to authenticated;
grant select, insert, update, delete on public.whatsapp_mensagens to service_role;

drop policy if exists whatsapp_mensagens_select on public.whatsapp_mensagens;
create policy whatsapp_mensagens_select on public.whatsapp_mensagens
  for select to authenticated
  using (
    public.is_office_member(office_id)
    or public.is_super_admin()
  );

-- ---------------------------------------------------------------------------
-- 5) Uso mensal agregado (limite + aviso)
-- ---------------------------------------------------------------------------

create table if not exists public.whatsapp_uso_mensal (
  id                    uuid primary key default gen_random_uuid(),
  office_id             uuid not null references public.offices(id) on delete cascade,
  mes_ref               text not null,
  conversas_count       int not null default 0,
  custo_estimado_brl    numeric(12, 4) not null default 0,
  aviso_80_enviado_em   timestamptz,
  limite_atingido_em    timestamptz,
  updated_at            timestamptz not null default now(),
  constraint whatsapp_uso_mensal_mes_ref_check
    check (mes_ref ~ '^[0-9]{4}-[0-9]{2}$'),
  constraint whatsapp_uso_mensal_office_mes_uidx unique (office_id, mes_ref)
);

create index if not exists whatsapp_uso_mensal_office_idx
  on public.whatsapp_uso_mensal (office_id, mes_ref desc);

comment on table public.whatsapp_uso_mensal is
  'Contagem mensal de conversas WhatsApp por escritório (limite do plano / override).';

alter table public.whatsapp_uso_mensal enable row level security;

grant select on public.whatsapp_uso_mensal to authenticated;
grant select, insert, update, delete on public.whatsapp_uso_mensal to service_role;

drop policy if exists whatsapp_uso_mensal_select on public.whatsapp_uso_mensal;
create policy whatsapp_uso_mensal_select on public.whatsapp_uso_mensal
  for select to authenticated
  using (
    public.is_office_member(office_id)
    or public.is_super_admin()
  );

-- ---------------------------------------------------------------------------
-- 6) Tipo de notificação interna (resposta do cliente → escritório)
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
      'portal_documento',
      'intimacao_nova',
      'intimacao_lembrete',
      'whatsapp_inbound',
      'whatsapp_limite'
    )
  );

comment on constraint notifications_type_check on public.notifications is
  'Tipos canônicos (lib/notifications.ts). Inclui whatsapp_inbound / whatsapp_limite (Z3).';

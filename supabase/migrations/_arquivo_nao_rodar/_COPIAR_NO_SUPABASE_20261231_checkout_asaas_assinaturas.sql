-- Checkout Asaas: assinaturas, pagamentos e colunas no lawyers.
-- Fonte de aplicação manual: _COPIAR_NO_SUPABASE_CHECKOUT_ASAAS.sql
-- NÃO expor service_role no client. RLS: select próprio / super admin.

-- 1) Colunas Asaas em lawyers
alter table public.lawyers
  add column if not exists asaas_customer_id text,
  add column if not exists asaas_subscription_id text;

create index if not exists lawyers_asaas_subscription_id_idx
  on public.lawyers (asaas_subscription_id)
  where asaas_subscription_id is not null;

-- 2) Assinaturas (1 ativa por lawyer)
create table if not exists public.assinaturas (
  id                          uuid primary key default gen_random_uuid(),
  lawyer_id                   uuid not null references public.lawyers(id) on delete cascade,
  office_id                   uuid references public.offices(id) on delete set null,
  plano                       text not null,
  ciclo                       text not null default 'mensal'
                              check (ciclo in ('mensal', 'anual')),
  status                      text not null default 'pendente'
                              check (status in ('pendente', 'ativa', 'cancelada', 'past_due', 'expirada')),
  provedor                    text not null default 'asaas',
  provedor_customer_id        text,
  provedor_subscription_id    text,
  valor_centavos              int not null default 0,
  current_period_end          timestamptz,
  metadata                    jsonb not null default '{}'::jsonb,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),
  unique (lawyer_id)
);

create index if not exists assinaturas_provedor_sub_idx
  on public.assinaturas (provedor, provedor_subscription_id);

alter table public.assinaturas enable row level security;

drop policy if exists assinaturas_select_own_or_admin on public.assinaturas;
create policy assinaturas_select_own_or_admin on public.assinaturas
  for select to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  );

comment on table public.assinaturas is
  'Assinaturas Marple (Asaas/Stripe). Escrita via service role / webhooks.';

-- 3) Pagamentos do checkout novo
create table if not exists public.checkout_pagamentos (
  id                          uuid primary key default gen_random_uuid(),
  lawyer_id                   uuid not null references public.lawyers(id) on delete cascade,
  assinatura_id               uuid references public.assinaturas(id) on delete set null,
  tipo                        text not null
                              check (tipo in ('assinatura', 'pacote', 'assinatura_com_pacotes')),
  provedor                    text not null default 'asaas',
  provedor_payment_id         text not null,
  provedor_subscription_id    text,
  provedor_customer_id        text,
  status                      text not null default 'pendente',
  metodo                      text not null default 'unknown'
                              check (metodo in ('pix', 'credit_card', 'unknown')),
  plano                       text,
  ciclo                       text,
  valor_centavos              int not null default 0,
  pacotes                     jsonb not null default '[]'::jsonb,
  cupom                       text,
  metadata                    jsonb not null default '{}'::jsonb,
  paid_at                     timestamptz,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),
  unique (provedor, provedor_payment_id)
);

create index if not exists checkout_pagamentos_lawyer_created_idx
  on public.checkout_pagamentos (lawyer_id, created_at desc);

create index if not exists checkout_pagamentos_status_idx
  on public.checkout_pagamentos (status);

alter table public.checkout_pagamentos enable row level security;

drop policy if exists checkout_pagamentos_select_own_or_admin on public.checkout_pagamentos;
create policy checkout_pagamentos_select_own_or_admin on public.checkout_pagamentos
  for select to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  );

comment on table public.checkout_pagamentos is
  'Pagamentos do checkout Marple (Asaas). Idempotente por provedor+payment_id.';

-- 4) Tabela payments legada (histórico UI) — se não existir
create table if not exists public.payments (
  id          uuid primary key default gen_random_uuid(),
  lawyer_id   uuid references public.lawyers(id) on delete set null,
  plan        text,
  amount      int not null default 0,
  provider    text,
  status      text default 'paid',
  created_at  timestamptz not null default now()
);

alter table public.payments enable row level security;

drop policy if exists payments_select_own_or_admin on public.payments;
create policy payments_select_own_or_admin on public.payments
  for select to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  );

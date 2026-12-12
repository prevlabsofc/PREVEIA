-- T-07 Pagamentos: método, campos Pix (InfinitePay), grace/bloqueio.
-- Fonte de aplicação manual: _COPIAR_NO_SUPABASE_20261222_T_pagamentos.sql
-- Idempotente. NÃO rodar db push automaticamente.

-- 1) Garantir colunas de provedor em assinaturas (podem já existir do CHECKOUT_ASAAS)
alter table public.assinaturas
  add column if not exists provedor text,
  add column if not exists provedor_customer_id text,
  add column if not exists provedor_subscription_id text;

update public.assinaturas
set provedor = coalesce(provedor, 'asaas')
where provedor is null;

-- 2) Método de pagamento + campos Pix / bloqueio
alter table public.assinaturas
  add column if not exists metodo_pagamento text
    check (metodo_pagamento is null or metodo_pagamento in ('pix', 'credit_card')),
  add column if not exists pix_checkout_url text,
  add column if not exists pix_order_nsu text,
  add column if not exists pix_lembrete_enviado_em timestamptz,
  add column if not exists acesso_bloqueado_em timestamptz;

create index if not exists assinaturas_metodo_period_idx
  on public.assinaturas (metodo_pagamento, current_period_end)
  where status in ('ativa', 'past_due');

create index if not exists assinaturas_pix_order_nsu_idx
  on public.assinaturas (pix_order_nsu)
  where pix_order_nsu is not null;

comment on column public.assinaturas.metodo_pagamento is
  'pix (InfinitePay + cron) | credit_card (Asaas recorrente)';
comment on column public.assinaturas.pix_checkout_url is
  'Último link de pagamento Pix (renovação)';
comment on column public.assinaturas.acesso_bloqueado_em is
  'Quando o acesso foi bloqueado após grace sem pagamento (dados preservados)';

-- 3) checkout_pagamentos — garantir tabela (idempotente com CHECKOUT_ASAAS)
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

alter table public.checkout_pagamentos enable row level security;

drop policy if exists checkout_pagamentos_select_own_or_admin on public.checkout_pagamentos;
create policy checkout_pagamentos_select_own_or_admin on public.checkout_pagamentos
  for select to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  );

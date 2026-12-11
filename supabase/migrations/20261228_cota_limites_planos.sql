-- Limites de uso por plano (petições, mensagens, anexos, contratos IA).
-- Fonte de verdade de números: lib/planos/limites.ts
-- Escrita via service role; leitura pelo próprio usuário ou super admin.

-- 1) Uso mensal por usuário
create table if not exists public.cota_uso (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.lawyers(id) on delete cascade,
  office_id     uuid references public.offices(id) on delete set null,
  periodo       text not null, -- 'YYYY-MM' (UTC)
  peticoes      int not null default 0 check (peticoes >= 0),
  mensagens     int not null default 0 check (mensagens >= 0),
  anexos        int not null default 0 check (anexos >= 0),
  contratos_ia  int not null default 0 check (contratos_ia >= 0),
  updated_at    timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  unique (user_id, periodo)
);

create index if not exists cota_uso_office_periodo_idx
  on public.cota_uso (office_id, periodo);

create index if not exists cota_uso_periodo_idx
  on public.cota_uso (periodo);

alter table public.cota_uso enable row level security;

drop policy if exists cota_uso_select_own_or_admin on public.cota_uso;
create policy cota_uso_select_own_or_admin on public.cota_uso
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

comment on table public.cota_uso is
  'Contadores mensais de cota (petições pagas, mensagens, anexos, contratos IA). Trial: petições em lawyers.docs_trial_used.';

-- 2) Pacotes avulsos comprados (+500 msgs / +20 petições)
create table if not exists public.cota_pacotes (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references public.lawyers(id) on delete cascade,
  tipo                 text not null check (tipo in ('peticao', 'mensagem', 'anexo', 'contrato_ia')),
  pacote_id            text not null,
  quantidade           int not null check (quantidade > 0),
  quantidade_restante  int not null check (quantidade_restante >= 0),
  preco_centavos       int not null default 0,
  payment_ref          text,
  created_at           timestamptz not null default now()
);

create index if not exists cota_pacotes_user_tipo_idx
  on public.cota_pacotes (user_id, tipo)
  where quantidade_restante > 0;

alter table public.cota_pacotes enable row level security;

drop policy if exists cota_pacotes_select_own_or_admin on public.cota_pacotes;
create policy cota_pacotes_select_own_or_admin on public.cota_pacotes
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

comment on table public.cota_pacotes is
  'Pacotes avulsos de cota (ex.: +500 mensagens, +20 petições).';

-- 3) Log de consumo (auditoria / admin)
create table if not exists public.cota_eventos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references public.lawyers(id) on delete set null,
  office_id  uuid references public.offices(id) on delete set null,
  tipo       text not null,
  quantidade int not null default 1,
  periodo    text not null,
  meta       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists cota_eventos_user_created_idx
  on public.cota_eventos (user_id, created_at desc);

create index if not exists cota_eventos_office_created_idx
  on public.cota_eventos (office_id, created_at desc);

alter table public.cota_eventos enable row level security;

drop policy if exists cota_eventos_select_own_or_admin on public.cota_eventos;
create policy cota_eventos_select_own_or_admin on public.cota_eventos
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

comment on table public.cota_eventos is
  'Eventos de consumo de cota (auditoria).';

-- 4) Anti-abuso: 2 trials por IP / mês
create table if not exists public.trial_signup_ips (
  id         uuid primary key default gen_random_uuid(),
  ip         text not null,
  user_id    uuid not null references public.lawyers(id) on delete cascade,
  periodo    text not null default to_char((now() at time zone 'utc'), 'YYYY-MM'),
  created_at timestamptz not null default now(),
  unique (ip, user_id, periodo)
);

create index if not exists trial_signup_ips_ip_periodo_idx
  on public.trial_signup_ips (ip, periodo);

alter table public.trial_signup_ips enable row level security;

drop policy if exists trial_signup_ips_admin_select on public.trial_signup_ips;
create policy trial_signup_ips_admin_select on public.trial_signup_ips
  for select to authenticated
  using (public.is_super_admin());

comment on table public.trial_signup_ips is
  'Registro de IPs de cadastro/primeira petição no trial (máx. 2 contas/IP/mês).';

-- 5) Alinha docs_limit dos planos pagos à config única (lib/planos/limites.ts)
update public.lawyers
set docs_limit = case lower(coalesce(plan, 'trial'))
  when 'trial' then 5
  when 'starter' then 30
  when 'plus' then 80
  when 'premium' then 200
  when 'enterprise' then 2000
  else docs_limit
end
where lower(coalesce(plan, '')) in ('trial', 'starter', 'plus', 'premium', 'enterprise');

-- 6) Grants Data API (RLS ainda restringe linhas)
grant select on public.cota_uso to authenticated;
grant select on public.cota_pacotes to authenticated;
grant select on public.cota_eventos to authenticated;
grant select on public.trial_signup_ips to authenticated;

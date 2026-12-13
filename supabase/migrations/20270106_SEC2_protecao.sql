-- ============================================================================
-- Marple — SEC-2: proteção contra ataque, contas em massa e burlas
-- Rate limit Postgres, webhooks idempotentes, eventos de segurança,
-- unicidade de trial, pausa de IA, TOTP admin.
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- --------------------------------------------------------------------------
-- Rate limit (janela deslizante por chave)
-- --------------------------------------------------------------------------
create table if not exists public.rate_limit_janelas (
  chave text not null,
  janela_inicio timestamptz not null,
  contagem integer not null default 0,
  primary key (chave, janela_inicio)
);

create index if not exists rate_limit_janelas_inicio_idx
  on public.rate_limit_janelas (janela_inicio);

alter table public.rate_limit_janelas enable row level security;

grant select, insert, update, delete on public.rate_limit_janelas to service_role;

comment on table public.rate_limit_janelas is
  'Contadores de rate limit (SEC-2). Escrita só via service_role / RPC.';

-- Consome 1 unidade na janela. Retorna { ok, usado, limite }.
create or replace function public.consumir_rate_limit(
  p_chave text,
  p_limite integer,
  p_janela_segundos integer default 60
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inicio timestamptz;
  v_usado integer;
begin
  if p_chave is null or length(trim(p_chave)) = 0 then
    return jsonb_build_object('ok', true, 'usado', 0, 'limite', p_limite);
  end if;
  if p_limite is null or p_limite <= 0 then
    return jsonb_build_object('ok', true, 'usado', 0, 'limite', p_limite);
  end if;

  v_inicio := to_timestamp(
    floor(extract(epoch from now()) / greatest(p_janela_segundos, 1))
    * greatest(p_janela_segundos, 1)
  );

  insert into public.rate_limit_janelas (chave, janela_inicio, contagem)
  values (left(trim(p_chave), 200), v_inicio, 1)
  on conflict (chave, janela_inicio)
  do update set contagem = public.rate_limit_janelas.contagem + 1
  returning contagem into v_usado;

  if v_usado > p_limite then
    return jsonb_build_object('ok', false, 'usado', v_usado, 'limite', p_limite);
  end if;
  return jsonb_build_object('ok', true, 'usado', v_usado, 'limite', p_limite);
end;
$$;

revoke all on function public.consumir_rate_limit(text, integer, integer) from public;
grant execute on function public.consumir_rate_limit(text, integer, integer) to service_role;

-- Limpeza ocasional (chamada pelo cron / admin)
create or replace function public.limpar_rate_limit_antigo(
  p_idade_horas integer default 24
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n integer;
begin
  delete from public.rate_limit_janelas
  where janela_inicio < now() - make_interval(hours => greatest(p_idade_horas, 1));
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

revoke all on function public.limpar_rate_limit_antigo(integer) from public;
grant execute on function public.limpar_rate_limit_antigo(integer) to service_role;

-- --------------------------------------------------------------------------
-- Idempotência de webhooks
-- --------------------------------------------------------------------------
create table if not exists public.webhook_eventos (
  id uuid primary key default gen_random_uuid(),
  origem text not null,
  evento_id text not null,
  processado_em timestamptz not null default now(),
  payload_resumo jsonb not null default '{}'::jsonb,
  unique (origem, evento_id)
);

create index if not exists webhook_eventos_origem_idx
  on public.webhook_eventos (origem, processado_em desc);

alter table public.webhook_eventos enable row level security;

grant select, insert, update, delete on public.webhook_eventos to service_role;

comment on table public.webhook_eventos is
  'Idempotência de webhooks por (origem, evento_id). SEC-2.';

-- --------------------------------------------------------------------------
-- Eventos de segurança (bloqueios, 429, falhas de login, webhook inválido)
-- --------------------------------------------------------------------------
create table if not exists public.seguranca_eventos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,
  severidade text not null default 'info'
    check (severidade in ('info', 'aviso', 'alto', 'critico')),
  ip text,
  user_id uuid,
  office_id uuid,
  rota text,
  detalhe jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists seguranca_eventos_created_idx
  on public.seguranca_eventos (created_at desc);

create index if not exists seguranca_eventos_tipo_idx
  on public.seguranca_eventos (tipo, created_at desc);

alter table public.seguranca_eventos enable row level security;

grant select on public.seguranca_eventos to authenticated;
grant select, insert, update, delete on public.seguranca_eventos to service_role;

drop policy if exists seguranca_eventos_select_super on public.seguranca_eventos;
create policy seguranca_eventos_select_super on public.seguranca_eventos
  for select to authenticated
  using (public.is_super_admin());

comment on table public.seguranca_eventos is
  'Log de bloqueios, 429, falhas de login e webhooks inválidos. SEC-2.';

-- --------------------------------------------------------------------------
-- Unicidade de trial (CPF / OAB / CNPJ / dispositivo)
-- --------------------------------------------------------------------------
create table if not exists public.trial_identidades (
  id uuid primary key default gen_random_uuid(),
  tipo text not null
    check (tipo in ('cpf', 'oab', 'cnpj', 'dispositivo', 'ip_dia')),
  valor_hash text not null,
  user_id uuid references public.lawyers(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (tipo, valor_hash)
);

create index if not exists trial_identidades_user_idx
  on public.trial_identidades (user_id);

alter table public.trial_identidades enable row level security;

grant select, insert, update, delete on public.trial_identidades to service_role;

comment on table public.trial_identidades is
  '1 período de teste por CPF/OAB/CNPJ/dispositivo (+ limite IP/dia). SEC-2.';

-- --------------------------------------------------------------------------
-- Pausa de IA (escritório ou global)
-- --------------------------------------------------------------------------
create table if not exists public.ia_pausa (
  id uuid primary key default gen_random_uuid(),
  escopo text not null
    check (escopo in ('global', 'office')),
  office_id uuid references public.offices(id) on delete cascade,
  motivo text not null,
  ativo boolean not null default true,
  criado_por uuid references public.lawyers(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ia_pausa_escopo_office check (
    (escopo = 'global' and office_id is null)
    or (escopo = 'office' and office_id is not null)
  )
);

create unique index if not exists ia_pausa_global_unica
  on public.ia_pausa (escopo)
  where escopo = 'global' and ativo = true;

create unique index if not exists ia_pausa_office_unica
  on public.ia_pausa (office_id)
  where escopo = 'office' and ativo = true;

alter table public.ia_pausa enable row level security;

grant select on public.ia_pausa to authenticated;
grant select, insert, update, delete on public.ia_pausa to service_role;

drop policy if exists ia_pausa_select_auth on public.ia_pausa;
create policy ia_pausa_select_auth on public.ia_pausa
  for select to authenticated
  using (
    public.is_super_admin()
    or escopo = 'global'
    or (
      escopo = 'office'
      and office_id is not null
      and exists (
        select 1 from public.office_members om
        where om.office_id = ia_pausa.office_id
          and om.lawyer_id = (select auth.uid())
      )
    )
  );

comment on table public.ia_pausa is
  'Corte automático/manual de IA por escritório ou global. SEC-2.';

-- --------------------------------------------------------------------------
-- Falhas de login (Turnstile após 3 falhas)
-- --------------------------------------------------------------------------
create table if not exists public.login_falhas (
  id uuid primary key default gen_random_uuid(),
  email_norm text not null,
  ip text not null default 'unknown',
  tentativas integer not null default 1,
  ultima_em timestamptz not null default now(),
  unique (email_norm, ip)
);

create index if not exists login_falhas_ultima_idx
  on public.login_falhas (ultima_em desc);

alter table public.login_falhas enable row level security;

grant select, insert, update, delete on public.login_falhas to service_role;

-- --------------------------------------------------------------------------
-- TOTP 2FA para super admin / admin_conteudo
-- --------------------------------------------------------------------------
create table if not exists public.admin_totp (
  user_id uuid primary key references public.lawyers(id) on delete cascade,
  secret_encrypted text not null,
  habilitado boolean not null default false,
  backup_codes_hash text[] not null default '{}',
  verificado_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.admin_totp enable row level security;

grant select, insert, update, delete on public.admin_totp to service_role;

-- Usuário só lê o próprio status (sem secret)
drop policy if exists admin_totp_select_own on public.admin_totp;
create policy admin_totp_select_own on public.admin_totp
  for select to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.admin_totp to authenticated;

comment on table public.admin_totp is
  'TOTP obrigatório para super admin e admin_conteudo. SEC-2.';

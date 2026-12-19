-- Registros técnicos de erros do cliente (avisos Marple).
-- LGPD: sem conteúdo de petição, nomes, CPF, chat, corpos ou tokens.
-- Insert: qualquer usuário autenticado (só o próprio lawyer_id).
-- Select: apenas super admin.

create table if not exists public.erros_cliente (
  id uuid primary key default gen_random_uuid(),
  codigo text not null,
  tipo text not null,
  origem text,
  origem_registro text not null default 'auto'
    check (origem_registro in ('auto', 'suporte')),
  lawyer_id uuid not null references public.lawyers (id) on delete cascade,
  office_id uuid references public.offices (id) on delete set null,
  rota_tela text,
  rota_api text,
  metodo text,
  status_http integer,
  mensagem_tecnica text,
  horario_cliente text,
  versao_app text,
  navegador text,
  sentry_event_id text,
  feedback_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists erros_cliente_codigo_idx
  on public.erros_cliente (codigo, created_at desc);

create index if not exists erros_cliente_lawyer_idx
  on public.erros_cliente (lawyer_id, created_at desc);

create index if not exists erros_cliente_tipo_idx
  on public.erros_cliente (tipo, created_at desc);

comment on table public.erros_cliente is
  'Erros técnicos do cliente (MRP-*) — só metadados; sem PII de cliente.';

alter table public.erros_cliente enable row level security;

grant select, insert on public.erros_cliente to authenticated;
grant select, insert, update, delete on public.erros_cliente to service_role;

drop policy if exists erros_cliente_insert on public.erros_cliente;
create policy erros_cliente_insert on public.erros_cliente
  for insert to authenticated
  with check (lawyer_id = (select auth.uid()));

drop policy if exists erros_cliente_select on public.erros_cliente;
create policy erros_cliente_select on public.erros_cliente
  for select to authenticated
  using (public.is_super_admin());

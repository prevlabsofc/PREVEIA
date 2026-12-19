-- Rascunhos de formulário de peças (/gerar-peca) — caso inteiro, privado do autor.

create table if not exists public.rascunhos_peca (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.lawyers(id) on delete cascade,
  office_id uuid not null references public.offices(id) on delete cascade,
  tipo_peca text not null,
  titulo text not null,
  dados jsonb not null default '{}'::jsonb,
  campos_faltando int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rascunhos_peca_user_updated_idx
  on public.rascunhos_peca (user_id, updated_at desc);

create index if not exists rascunhos_peca_office_user_idx
  on public.rascunhos_peca (office_id, user_id);

alter table public.rascunhos_peca enable row level security;

drop policy if exists rascunhos_peca_select on public.rascunhos_peca;
create policy rascunhos_peca_select on public.rascunhos_peca
  for select using (user_id = auth.uid());

drop policy if exists rascunhos_peca_insert on public.rascunhos_peca;
create policy rascunhos_peca_insert on public.rascunhos_peca
  for insert with check (user_id = auth.uid());

grant select, insert, update, delete on public.rascunhos_peca to authenticated;

drop policy if exists rascunhos_peca_update on public.rascunhos_peca;
create policy rascunhos_peca_update on public.rascunhos_peca
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists rascunhos_peca_delete on public.rascunhos_peca;
create policy rascunhos_peca_delete on public.rascunhos_peca
  for delete using (user_id = auth.uid());

comment on table public.rascunhos_peca is
  'Rascunhos manuais de formulários de peças (dados do caso). Privados do autor; distinto de modelos de preenchimento.';
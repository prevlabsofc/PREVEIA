-- Modelos de preenchimento de formulário (/gerar-peca) — textos e marcações padrão, sem PII.
-- Distinto de modelos_pessoais (DOCX) e conteudo_modelos_prontos.

create table if not exists public.modelos_preenchimento (
  id uuid primary key default gen_random_uuid(),
  office_id uuid not null references public.offices(id) on delete cascade,
  autor_id uuid not null references public.lawyers(id) on delete cascade,
  tipo_peca text not null,
  nome text not null,
  conteudo jsonb not null default '{"textos":{},"marcacoes":{}}'::jsonb,
  padrao boolean not null default false,
  compartilhado boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint modelos_preenchimento_nome_unico
    unique (office_id, autor_id, tipo_peca, nome)
);

create index if not exists modelos_preenchimento_office_tipo_idx
  on public.modelos_preenchimento (office_id, tipo_peca);

create index if not exists modelos_preenchimento_padrao_compartilhado_idx
  on public.modelos_preenchimento (office_id, tipo_peca, compartilhado, padrao)
  where padrao = true;

alter table public.modelos_preenchimento enable row level security;

drop policy if exists modelos_preenchimento_select on public.modelos_preenchimento;
create policy modelos_preenchimento_select on public.modelos_preenchimento
  for select using (
    public.is_office_member(office_id)
    and (autor_id = auth.uid() or compartilhado = true)
  );

drop policy if exists modelos_preenchimento_insert on public.modelos_preenchimento;
create policy modelos_preenchimento_insert on public.modelos_preenchimento
  for insert with check (
    public.is_office_member(office_id)
    and autor_id = auth.uid()
  );

drop policy if exists modelos_preenchimento_update on public.modelos_preenchimento;
create policy modelos_preenchimento_update on public.modelos_preenchimento
  for update using (
    public.is_office_member(office_id)
    and (
      autor_id = auth.uid()
      or public.is_office_dono(office_id)
    )
  );

drop policy if exists modelos_preenchimento_delete on public.modelos_preenchimento;
create policy modelos_preenchimento_delete on public.modelos_preenchimento
  for delete using (
    public.is_office_member(office_id)
    and (
      autor_id = auth.uid()
      or public.is_office_dono(office_id)
    )
  );

comment on table public.modelos_preenchimento is
  'Modelos de preenchimento de formulário de petição (textos/marcações). Não vai para logs nem memória da IA.';
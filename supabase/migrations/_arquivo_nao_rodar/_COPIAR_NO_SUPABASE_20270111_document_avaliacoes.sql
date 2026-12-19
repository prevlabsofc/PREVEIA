-- Marple — Histórico de avaliações de peça (item 9: Avaliar e Julgar)
-- Idempotente. NÃO aplica sozinho: use o arquivo _COPIAR_NO_SUPABASE_ correspondente.

create table if not exists public.document_avaliacoes (
  id uuid primary key default gen_random_uuid(),
  document_id uuid references public.documents(id) on delete cascade,
  lawyer_id uuid not null references public.lawyers(id) on delete cascade,
  office_id uuid,
  modo text not null default 'avaliar'
    check (modo in ('avaliar', 'juiz', 'inss')),
  nota_geral numeric(3,1) not null default 0
    check (nota_geral >= 0 and nota_geral <= 10),
  forca_geral text not null default 'moderado'
    check (forca_geral in ('forte', 'moderado', 'fraco')),
  versao_hash text not null default '',
  agent_type text,
  payload jsonb not null default '{}'::jsonb,
  sugestoes_aplicadas text[] not null default '{}',
  sugestoes_ignoradas text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists document_avaliacoes_doc_idx
  on public.document_avaliacoes (document_id, created_at desc);

create index if not exists document_avaliacoes_lawyer_idx
  on public.document_avaliacoes (lawyer_id, created_at desc);

comment on table public.document_avaliacoes is
  'Avaliações sob demanda da peça (nota, riscos, sugestões). Histórico para comparar notas após correção.';

alter table public.document_avaliacoes enable row level security;

grant select, insert, update on public.document_avaliacoes to authenticated;

drop policy if exists document_avaliacoes_select on public.document_avaliacoes;
create policy document_avaliacoes_select on public.document_avaliacoes
  for select to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
  );

drop policy if exists document_avaliacoes_insert on public.document_avaliacoes;
create policy document_avaliacoes_insert on public.document_avaliacoes
  for insert to authenticated
  with check (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  );

drop policy if exists document_avaliacoes_update on public.document_avaliacoes;
create policy document_avaliacoes_update on public.document_avaliacoes
  for update to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  )
  with check (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  );

-- Marple — Memória do Escritório (IA aprende com modelos e correções)
-- Idempotente. NÃO aplica sozinho: use o arquivo _COPIAR_NO_SUPABASE_ correspondente.

-- ============================================================================
-- 1) Preferências do advogado
-- ============================================================================

alter table public.lawyers
  add column if not exists ia_aprender boolean not null default true;

alter table public.lawyers
  add column if not exists ia_compartilhar_memoria_escritorio boolean not null default false;

comment on column public.lawyers.ia_aprender is
  'Quando true, a IA aprende com modelos clonados e correções aprovadas/rejeitadas.';

comment on column public.lawyers.ia_compartilhar_memoria_escritorio is
  'Quando true (dono/admin), novos itens de memória podem ser compartilhados com o escritório por padrão.';

-- ============================================================================
-- 2) Tabela ia_memoria
-- ============================================================================

create table if not exists public.ia_memoria (
  id uuid primary key default gen_random_uuid(),
  lawyer_id uuid not null references public.lawyers(id) on delete cascade,
  office_id uuid references public.offices(id) on delete set null,
  tipo text not null,
  tipo_peca text,
  beneficio text,
  conteudo text not null,
  fonte_modelo_id uuid references public.modelos_pessoais(id) on delete set null,
  compartilhado boolean not null default false,
  origem text not null default 'automatico',
  usos_count integer not null default 0,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'ia_memoria_tipo_check'
  ) then
    alter table public.ia_memoria
      add constraint ia_memoria_tipo_check
      check (tipo in ('modelo', 'estilo', 'tese', 'preferencia', 'rejeicao'));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'ia_memoria_origem_check'
  ) then
    alter table public.ia_memoria
      add constraint ia_memoria_origem_check
      check (origem in ('automatico', 'manual'));
  end if;
end $$;

create index if not exists ia_memoria_lawyer_idx
  on public.ia_memoria (lawyer_id, created_at desc);

create index if not exists ia_memoria_office_shared_idx
  on public.ia_memoria (office_id, compartilhado)
  where compartilhado = true;

create index if not exists ia_memoria_tipo_peca_idx
  on public.ia_memoria (lawyer_id, tipo_peca, beneficio);

create index if not exists ia_memoria_fonte_modelo_idx
  on public.ia_memoria (fonte_modelo_id)
  where fonte_modelo_id is not null;

comment on table public.ia_memoria is
  'Memória jurídica do advogado/escritório: estilo, teses, preferências e rejeições. Sem dados pessoais de clientes (LGPD).';

comment on column public.ia_memoria.origem is
  'manual tem prioridade sobre automatico ao montar o resumo para geração.';

comment on column public.ia_memoria.conteudo is
  'Texto jurídico sanitizado (padrões/estilo/teses). Nunca nome/CPF/endereço de cliente.';

-- updated_at trigger
create or replace function public.trg_ia_memoria_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists ia_memoria_updated_at on public.ia_memoria;
create trigger ia_memoria_updated_at
  before update on public.ia_memoria
  for each row
  execute function public.trg_ia_memoria_updated_at();

-- ============================================================================
-- 3) RLS
-- ============================================================================

alter table public.ia_memoria enable row level security;

grant select, insert, update, delete on public.ia_memoria to authenticated;

drop policy if exists ia_memoria_select on public.ia_memoria;
create policy ia_memoria_select on public.ia_memoria
  for select to authenticated
  using (
    lawyer_id = (select auth.uid())
    or (
      compartilhado = true
      and office_id is not null
      and public.is_office_member(office_id)
    )
  );

drop policy if exists ia_memoria_insert on public.ia_memoria;
create policy ia_memoria_insert on public.ia_memoria
  for insert to authenticated
  with check (
    lawyer_id = (select auth.uid())
  );

drop policy if exists ia_memoria_update on public.ia_memoria;
create policy ia_memoria_update on public.ia_memoria
  for update to authenticated
  using (lawyer_id = (select auth.uid()))
  with check (lawyer_id = (select auth.uid()));

drop policy if exists ia_memoria_delete on public.ia_memoria;
create policy ia_memoria_delete on public.ia_memoria
  for delete to authenticated
  using (lawyer_id = (select auth.uid()));

-- =====================================================================
-- COPIAR E COLAR NO SUPABASE SQL EDITOR
-- Espelho de: 20261218_K_base_juridica.sql
-- NÃO rode via CLI neste fluxo — cole manualmente no Dashboard.
-- =====================================================================
-- ============================================================================
-- Marple — F3-03 / F3-04: Base jurídica verificada + decisões de citação (PROMPT K)
-- Estrutura apenas — conteúdo jurídico é cadastrado/revisado por Super Admin.
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Itens da base jurídica
-- ---------------------------------------------------------------------------

create table if not exists public.base_juridica_itens (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,
  -- Identificador normalizado para comparação (ex.: "Lei 8.213/1991, art. 25, II").
  identificador text not null,
  -- Forma canônica de busca (sem acentos/pontuação excessiva, lower).
  identificador_norm text not null,
  ementa text,
  fonte_url text,
  vigencia_inicio date,
  vigencia_fim date,
  status text not null default 'rascunho',
  revisado_em timestamptz,
  revisado_por uuid references public.lawyers(id) on delete set null,
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint base_juridica_itens_tipo_check check (
    tipo in (
      'lei',
      'artigo',
      'sumula',
      'tema',
      'instrucao_normativa',
      'portaria',
      'valor'
    )
  ),
  constraint base_juridica_itens_status_check check (
    status in ('rascunho', 'vigente', 'revogado')
  )
);

comment on table public.base_juridica_itens is
  'Base jurídica verificada (F3-03). Conteúdo cadastrado/revisado por Super Admin — não inventar no código.';
comment on column public.base_juridica_itens.identificador is
  'Forma legível normalizada (ex.: Lei 8.213/1991, art. 25, II; Súmula 149 STJ; Tema 1.007 STJ).';
comment on column public.base_juridica_itens.identificador_norm is
  'Chave de comparação (lower, sem acento, espaços colapsados).';
comment on column public.base_juridica_itens.status is
  'rascunho | vigente | revogado. Só vigente entra na verificação de citações.';

create unique index if not exists base_juridica_itens_identificador_norm_uidx
  on public.base_juridica_itens (identificador_norm);

-- Garante UNIQUE utilizável por ON CONFLICT / upsert da API.
do $$
begin
  alter table public.base_juridica_itens
    add constraint base_juridica_itens_identificador_norm_key unique (identificador_norm);
exception
  when duplicate_object then null;
  when unique_violation then null;
end $$;

create index if not exists base_juridica_itens_status_idx
  on public.base_juridica_itens (status);

create index if not exists base_juridica_itens_tipo_idx
  on public.base_juridica_itens (tipo);

create index if not exists base_juridica_itens_revisado_em_idx
  on public.base_juridica_itens (revisado_em);

create index if not exists base_juridica_itens_identificador_idx
  on public.base_juridica_itens (identificador);

-- Extensão trigram (opcional) para busca por similaridade.
do $$
begin
  create extension if not exists pg_trgm with schema extensions;
exception
  when others then
    begin
      create extension if not exists pg_trgm;
    exception
      when others then null;
    end;
end $$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_trgm') then
    execute $sql$
      create index if not exists base_juridica_itens_busca_trgm_idx
        on public.base_juridica_itens using gin (
          (coalesce(identificador, '') || ' ' || coalesce(ementa, '')) gin_trgm_ops
        )
    $sql$;
  end if;
exception
  when others then null;
end $$;

create or replace function public.trg_base_juridica_itens_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists base_juridica_itens_updated_at on public.base_juridica_itens;
create trigger base_juridica_itens_updated_at
  before update on public.base_juridica_itens
  for each row
  execute function public.trg_base_juridica_itens_updated_at();

alter table public.base_juridica_itens enable row level security;

grant select on public.base_juridica_itens to authenticated;
grant insert, update, delete on public.base_juridica_itens to authenticated;

drop policy if exists base_juridica_itens_select on public.base_juridica_itens;
create policy base_juridica_itens_select on public.base_juridica_itens
  for select to authenticated
  using (true);

drop policy if exists base_juridica_itens_insert on public.base_juridica_itens;
create policy base_juridica_itens_insert on public.base_juridica_itens
  for insert to authenticated
  with check (public.is_super_admin());

drop policy if exists base_juridica_itens_update on public.base_juridica_itens;
create policy base_juridica_itens_update on public.base_juridica_itens
  for update to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists base_juridica_itens_delete on public.base_juridica_itens;
create policy base_juridica_itens_delete on public.base_juridica_itens
  for delete to authenticated
  using (public.is_super_admin());

-- Exemplo estrutural apenas (não é conteúdo jurídico real). Status rascunho — revisar.
insert into public.base_juridica_itens (
  tipo, identificador, identificador_norm, ementa, status, observacoes
)
select
  'lei',
  'EXEMPLO — substituir por citação real',
  'exemplo substituir por citacao real',
  'Item de exemplo estrutural. Apagar ou substituir após revisão humana.',
  'rascunho',
  'rascunho — revisar'
where not exists (
  select 1 from public.base_juridica_itens
  where identificador_norm = 'exemplo substituir por citacao real'
);

-- ---------------------------------------------------------------------------
-- 2) Decisões sobre citações não verificadas (F3-04)
-- ---------------------------------------------------------------------------

create table if not exists public.base_juridica_citacao_decisoes (
  id uuid primary key default gen_random_uuid(),
  document_id uuid references public.documents(id) on delete set null,
  citacao text not null,
  citacao_norm text,
  decisao text not null,
  -- Quando substituir: identificador da base escolhida.
  substituicao_identificador text,
  substituicao_item_id uuid references public.base_juridica_itens(id) on delete set null,
  user_id uuid not null references public.lawyers(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint base_juridica_citacao_decisoes_decisao_check check (
    decisao in ('manter', 'remover', 'substituir')
  )
);

comment on table public.base_juridica_citacao_decisoes is
  'Registro da decisão do advogado sobre citação não encontrada na base verificada (F3-04).';
comment on column public.base_juridica_citacao_decisoes.decisao is
  'manter | remover | substituir';

create index if not exists base_juridica_citacao_decisoes_doc_idx
  on public.base_juridica_citacao_decisoes (document_id, created_at desc);

create index if not exists base_juridica_citacao_decisoes_user_idx
  on public.base_juridica_citacao_decisoes (user_id, created_at desc);

alter table public.base_juridica_citacao_decisoes enable row level security;

grant select, insert on public.base_juridica_citacao_decisoes to authenticated;
grant update, delete on public.base_juridica_citacao_decisoes to authenticated;

-- Leitura: próprio usuário ou super admin.
drop policy if exists base_juridica_citacao_decisoes_select on public.base_juridica_citacao_decisoes;
create policy base_juridica_citacao_decisoes_select on public.base_juridica_citacao_decisoes
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

drop policy if exists base_juridica_citacao_decisoes_insert on public.base_juridica_citacao_decisoes;
create policy base_juridica_citacao_decisoes_insert on public.base_juridica_citacao_decisoes
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists base_juridica_citacao_decisoes_update on public.base_juridica_citacao_decisoes;
create policy base_juridica_citacao_decisoes_update on public.base_juridica_citacao_decisoes
  for update to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists base_juridica_citacao_decisoes_delete on public.base_juridica_citacao_decisoes;
create policy base_juridica_citacao_decisoes_delete on public.base_juridica_citacao_decisoes
  for delete to authenticated
  using (public.is_super_admin());


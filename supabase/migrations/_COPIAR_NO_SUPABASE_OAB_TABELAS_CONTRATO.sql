-- =====================================================================
-- COPIAR E COLAR NO SUPABASE SQL EDITOR
-- Espelho de: 20270313_oab_tabelas_contrato_honorarios.sql
-- NÃO rode via CLI neste fluxo — cole manualmente no Dashboard.
-- =====================================================================

-- Marple / PrevEIA — Tabelas OAB + config enriquecida de Contrato de Honorários
-- Idempotente. NÃO aplicar automaticamente neste fluxo — use a cópia _COPIAR_.

-- ============================================================================
-- 1) Cache das tabelas de honorários por seccional (UF)
-- ============================================================================

create table if not exists public.oab_tabelas (
  id uuid primary key default gen_random_uuid(),
  uf text not null,
  ano integer not null,
  nome text,
  itens jsonb not null default '[]'::jsonb,
  fonte_url text,
  consultado_em timestamptz not null default now(),
  verificado_por uuid references public.lawyers(id) on delete set null,
  atualizado_em timestamptz not null default now(),
  meta jsonb not null default '{}'::jsonb,
  constraint oab_tabelas_uf_check check (uf ~ '^[A-Z]{2}$'),
  constraint oab_tabelas_ano_check check (ano >= 1990 and ano <= 2100)
);

comment on table public.oab_tabelas is
  'Cache das tabelas de honorários da OAB por UF (seccional). Revalidar a cada ~30 dias.';
comment on column public.oab_tabelas.itens is
  'Itens de Direito Previdenciário (judicial/administrativo): [{nome, ambito, valor_minimo, percentual_minimo, codigo, observacao}]';
comment on column public.oab_tabelas.verificado_por is
  'Super Admin que corrigiu/validou manualmente a tabela.';

-- Uma tabela vigente por UF (a mais recente fica na linha; histórico opcional em meta).
create unique index if not exists oab_tabelas_uf_uidx
  on public.oab_tabelas (uf);

create index if not exists oab_tabelas_consultado_em_idx
  on public.oab_tabelas (consultado_em desc);

alter table public.oab_tabelas enable row level security;

grant select on public.oab_tabelas to authenticated;
grant insert, update, delete on public.oab_tabelas to authenticated;

-- Leitura: qualquer advogado autenticado (tabela pública de referência).
drop policy if exists oab_tabelas_select on public.oab_tabelas;
create policy oab_tabelas_select on public.oab_tabelas
  for select to authenticated
  using (true);

-- Escrita: apenas super admin (flag em lawyers).
drop policy if exists oab_tabelas_insert on public.oab_tabelas;
create policy oab_tabelas_insert on public.oab_tabelas
  for insert to authenticated
  with check (
    exists (
      select 1 from public.lawyers l
       where l.id = auth.uid()
         and l.is_super_admin is true
    )
  );

drop policy if exists oab_tabelas_update on public.oab_tabelas;
create policy oab_tabelas_update on public.oab_tabelas
  for update to authenticated
  using (
    exists (
      select 1 from public.lawyers l
       where l.id = auth.uid()
         and l.is_super_admin is true
    )
  )
  with check (
    exists (
      select 1 from public.lawyers l
       where l.id = auth.uid()
         and l.is_super_admin is true
    )
  );

drop policy if exists oab_tabelas_delete on public.oab_tabelas;
create policy oab_tabelas_delete on public.oab_tabelas
  for delete to authenticated
  using (
    exists (
      select 1 from public.lawyers l
       where l.id = auth.uid()
         and l.is_super_admin is true
    )
  );

-- API/service role e edge: insert via service_role bypassa RLS.
-- Consulta automática (rota server) usa supabaseAdmin.

-- ============================================================================
-- 2) Colunas enriquecidas em contract_fees (config do contrato gerado)
-- ============================================================================

alter table public.contract_fees
  add column if not exists meta jsonb not null default '{}'::jsonb;

comment on column public.contract_fees.meta is
  'Detalhes do honorário: bases percentuais, forma de pagamento, parcelas, recurso, oab_uf, valor_minimo, etc.';

-- Ampliar tipos aceitos (mantém percentual|fixo; mesclado mapeia para linhas).
do $$
begin
  if exists (
    select 1 from pg_constraint where conname = 'contract_fees_tipo_check'
  ) then
    alter table public.contract_fees drop constraint contract_fees_tipo_check;
  end if;
  alter table public.contract_fees
    add constraint contract_fees_tipo_check
    check (tipo is null or tipo in ('percentual', 'fixo', 'mesclado'));
exception
  when duplicate_object then null;
end $$;

-- Ampliar etapas para parcelas / bases / recurso (legado inicial|intermediario|final permanece).
do $$
begin
  if exists (
    select 1 from pg_constraint where conname = 'contract_fees_etapa_check'
  ) then
    alter table public.contract_fees drop constraint contract_fees_etapa_check;
  end if;
  alter table public.contract_fees
    add constraint contract_fees_etapa_check
    check (
      etapa in (
        'inicial',
        'intermediario',
        'final',
        'fixo',
        'parcela',
        'percentual_retroativo',
        'percentual_proveito',
        'percentual_danos',
        'minimo',
        'recurso'
      )
    );
exception
  when duplicate_object then null;
end $$;

-- Índice auxiliar para buscar fees de um contrato com meta.
create index if not exists contract_fees_meta_gin_idx
  on public.contract_fees using gin (meta);


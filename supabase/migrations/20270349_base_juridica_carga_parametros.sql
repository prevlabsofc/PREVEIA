-- ============================================================================
-- Marple — Base jurídica: colunas da carga Marple + tabela de parâmetros numéricos
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Colunas novas em base_juridica_itens
-- ---------------------------------------------------------------------------

alter table public.base_juridica_itens
  add column if not exists beneficio text,
  add column if not exists aplicacao_tipo text,
  add column if not exists data_referencia text,
  add column if not exists aplicar_de date,
  add column if not exists aplicar_ate date,
  add column if not exists filiado_de date,
  add column if not exists filiado_ate date,
  add column if not exists ano_requisitos int,
  add column if not exists condicao_alternativa text,
  add column if not exists aplicar_quando text,
  add column if not exists nao_aplicar text,
  add column if not exists autorizacao_citacao text,
  add column if not exists vigencia_vazia_motivo text,
  add column if not exists resultado_auditoria text;

comment on column public.base_juridica_itens.beneficio is
  'Benefício / tema da regra (carga Marple).';
comment on column public.base_juridica_itens.aplicacao_tipo is
  'Tipo de aplicação temporal (ex.: SEM_RECORTE).';
comment on column public.base_juridica_itens.data_referencia is
  'Marco temporal a conferir no caso (texto da carga).';
comment on column public.base_juridica_itens.resultado_auditoria is
  'Resultado da auditoria da carga (não inventar no código).';

-- ---------------------------------------------------------------------------
-- 2) Ampliar checks de tipo e status
-- ---------------------------------------------------------------------------

do $$
begin
  alter table public.base_juridica_itens
    drop constraint if exists base_juridica_itens_tipo_check;
exception
  when undefined_table then null;
  when undefined_object then null;
end $$;

do $$
begin
  alter table public.base_juridica_itens
    add constraint base_juridica_itens_tipo_check
    check (tipo in (
      'lei',
      'artigo',
      'sumula',
      'tema',
      'instrucao_normativa',
      'portaria',
      'valor',
      'decreto',
      'enunciado',
      'adi',
      'resolucao',
      'orientacao',
      'irdr',
      'medida_provisoria'
    ));
exception
  when undefined_table then null;
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.base_juridica_itens
    drop constraint if exists base_juridica_itens_status_check;
exception
  when undefined_table then null;
  when undefined_object then null;
end $$;

do $$
begin
  alter table public.base_juridica_itens
    add constraint base_juridica_itens_status_check
    check (status in (
      'rascunho',
      'pendente',
      'vigente',
      'revogado',
      'uso_condicionado',
      'consulta',
      'em_acompanhamento'
    ));
exception
  when undefined_table then null;
  when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- 3) Tabela base_juridica_parametros (números estruturados — sem regex em ementa)
-- ---------------------------------------------------------------------------

create table if not exists public.base_juridica_parametros (
  id uuid primary key default gen_random_uuid(),
  item_id uuid references public.base_juridica_itens(id) on delete set null,
  chave text not null,
  beneficio text,
  sexo text,
  valor_numerico numeric not null,
  unidade text,
  vigencia_inicio date,
  vigencia_fim date,
  filiado_de date,
  filiado_ate date,
  ano_requisitos int,
  vigencia_vazia_motivo text,
  status text not null default 'rascunho',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint base_juridica_parametros_sexo_check check (
    sexo is null or sexo in ('M', 'F')
  ),
  constraint base_juridica_parametros_unidade_check check (
    unidade is null or unidade in (
      'anos',
      'meses',
      'contribuicoes',
      'dias',
      'BRL',
      'percentual'
    )
  )
);

comment on table public.base_juridica_parametros is
  'Parâmetros numéricos estruturados da base jurídica. Cálculos leem daqui — nunca extrair número de ementa.';

create unique index if not exists base_juridica_parametros_chave_sexo_vig_uidx
  on public.base_juridica_parametros (
    chave,
    (coalesce(sexo, '')),
    (coalesce(vigencia_inicio, '0001-01-01'::date))
  );

create index if not exists base_juridica_parametros_chave_idx
  on public.base_juridica_parametros (chave);

create index if not exists base_juridica_parametros_vigencia_idx
  on public.base_juridica_parametros (vigencia_inicio, vigencia_fim);

create or replace function public.trg_base_juridica_parametros_updated_at()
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

drop trigger if exists base_juridica_parametros_updated_at on public.base_juridica_parametros;
create trigger base_juridica_parametros_updated_at
  before update on public.base_juridica_parametros
  for each row
  execute function public.trg_base_juridica_parametros_updated_at();

alter table public.base_juridica_parametros enable row level security;

grant select on public.base_juridica_parametros to authenticated;
grant insert, update, delete on public.base_juridica_parametros to authenticated;

drop policy if exists base_juridica_parametros_select on public.base_juridica_parametros;
create policy base_juridica_parametros_select on public.base_juridica_parametros
  for select to authenticated
  using (true);

drop policy if exists base_juridica_parametros_insert on public.base_juridica_parametros;
create policy base_juridica_parametros_insert on public.base_juridica_parametros
  for insert to authenticated
  with check (public.is_super_admin());

drop policy if exists base_juridica_parametros_update on public.base_juridica_parametros;
create policy base_juridica_parametros_update on public.base_juridica_parametros
  for update to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists base_juridica_parametros_delete on public.base_juridica_parametros;
create policy base_juridica_parametros_delete on public.base_juridica_parametros
  for delete to authenticated
  using (public.is_super_admin());

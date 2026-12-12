-- =====================================================================
-- COPIAR E COLAR NO SUPABASE SQL EDITOR
-- Espelho de: 20261220_O_ab_regressao.sql
-- NÃO rode via CLI neste fluxo — cole manualmente no Dashboard.
-- =====================================================================
-- ============================================================================
-- Marple — Teste A/B às cegas + regressão fixa (F3-08 / F3-09 / Prompt O)
-- Extende peticao_ab_avaliacoes, sessões A/B, casos e runs de regressão, gate de ativação.
-- Idempotente. NÃO aplica sozinho: use _COPIAR_NO_SUPABASE_20261220_O_ab_regressao.sql
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Extensões em peticao_ab_avaliacoes (notas por critério, tempo, sessão)
-- ---------------------------------------------------------------------------

alter table public.peticao_ab_avaliacoes
  add column if not exists sessao_id uuid;

alter table public.peticao_ab_avaliacoes
  add column if not exists caso_codigo text;

alter table public.peticao_ab_avaliacoes
  add column if not exists caso_rotulo text;

alter table public.peticao_ab_avaliacoes
  add column if not exists tempo_a_ms int;

alter table public.peticao_ab_avaliacoes
  add column if not exists tempo_b_ms int;

-- Notas 0–10 por critério: { fundamentacao, fatos, pedidos, portugues, citacoes }
alter table public.peticao_ab_avaliacoes
  add column if not exists notas_a jsonb;

alter table public.peticao_ab_avaliacoes
  add column if not exists notas_b jsonb;

alter table public.peticao_ab_avaliacoes
  add column if not exists form_data jsonb;

comment on column public.peticao_ab_avaliacoes.notas_a is
  'Notas 0–10 da Versão A (cego): fundamentacao, fatos, pedidos, portugues, citacoes';
comment on column public.peticao_ab_avaliacoes.notas_b is
  'Notas 0–10 da Versão B (cego): fundamentacao, fatos, pedidos, portugues, citacoes';
comment on column public.peticao_ab_avaliacoes.versao_a is
  'Modo sorteado da Versão A: sonnet|hibrido (legado: atual|hibrida)';

-- ---------------------------------------------------------------------------
-- 2) Sessões de teste A/B às cegas (lote de ~10 casos)
-- ---------------------------------------------------------------------------

create table if not exists public.peticao_ab_sessoes (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.lawyers(id) on delete cascade,
  office_id           uuid,
  status              text not null default 'em_andamento'
                      check (status in ('em_andamento', 'concluida', 'cancelada')),
  agent_type          text not null default 'salario-maternidade-rural',
  casos_codigos       text[] not null default '{}',
  -- Médias calculadas ao concluir (por modo e critério)
  media_sonnet        jsonb,
  media_hibrido       jsonb,
  custo_medio_sonnet  numeric(12, 4),
  custo_medio_hibrido numeric(12, 4),
  tempo_medio_sonnet_ms int,
  tempo_medio_hibrido_ms int,
  -- Aceite: Híbrido >= Sonnet em TODOS os critérios
  criterio_aceite_ok  boolean,
  mensagem_aceite     text,
  created_at          timestamptz not null default now(),
  concluida_em        timestamptz
);

create index if not exists peticao_ab_sessoes_user_idx
  on public.peticao_ab_sessoes (user_id, created_at desc);

create index if not exists peticao_ab_avaliacoes_sessao_idx
  on public.peticao_ab_avaliacoes (sessao_id)
  where sessao_id is not null;

alter table public.peticao_ab_sessoes enable row level security;

grant select, insert, update on public.peticao_ab_sessoes to authenticated;

drop policy if exists peticao_ab_sessoes_select on public.peticao_ab_sessoes;
create policy peticao_ab_sessoes_select on public.peticao_ab_sessoes
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

drop policy if exists peticao_ab_sessoes_insert on public.peticao_ab_sessoes;
create policy peticao_ab_sessoes_insert on public.peticao_ab_sessoes
  for insert to authenticated
  with check (user_id = (select auth.uid()) or public.is_super_admin());

drop policy if exists peticao_ab_sessoes_update on public.peticao_ab_sessoes;
create policy peticao_ab_sessoes_update on public.peticao_ab_sessoes
  for update to authenticated
  using (user_id = (select auth.uid()) or public.is_super_admin())
  with check (user_id = (select auth.uid()) or public.is_super_admin());

comment on table public.peticao_ab_sessoes is
  'Lotes de comparação A/B às cegas (F3-08). Aceite: híbrido >= sonnet em todos os critérios.';

-- ---------------------------------------------------------------------------
-- 3) Casos-padrão de regressão (~30 slots)
-- ---------------------------------------------------------------------------

create table if not exists public.peticao_regressao_casos (
  id              uuid primary key default gen_random_uuid(),
  codigo          text not null,
  titulo          text not null,
  agent_type      text not null default 'salario-maternidade-rural',
  -- Entrada anonimizada (formData) para gerar a petição
  entrada         jsonb not null default '{}'::jsonb,
  -- Itens obrigatórios esperados — NÃO inventar respostas jurídicas
  -- { teses: string[], base_legal: string[], pedidos: string[], numeros: Record<string,string|number> }
  esperado        jsonb not null default '{}'::jsonb,
  -- false até Fernando validar o conteúdo jurídico
  validado_por_fernando boolean not null default false,
  ativo           boolean not null default true,
  ordem           int not null default 0,
  notas           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint peticao_regressao_casos_codigo_unique unique (codigo)
);

create index if not exists peticao_regressao_casos_ativo_idx
  on public.peticao_regressao_casos (ativo, ordem);

alter table public.peticao_regressao_casos enable row level security;

grant select on public.peticao_regressao_casos to authenticated;
grant insert, update, delete on public.peticao_regressao_casos to authenticated;

drop policy if exists peticao_regressao_casos_select on public.peticao_regressao_casos;
create policy peticao_regressao_casos_select on public.peticao_regressao_casos
  for select to authenticated
  using (public.is_super_admin());

drop policy if exists peticao_regressao_casos_write on public.peticao_regressao_casos;
create policy peticao_regressao_casos_write on public.peticao_regressao_casos
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

comment on table public.peticao_regressao_casos is
  'Casos-padrão de regressão de petição (F3-09). Esperados jurídicos devem ser validados pelo Fernando.';

-- ---------------------------------------------------------------------------
-- 4) Runs de regressão
-- ---------------------------------------------------------------------------

create table if not exists public.peticao_regressao_runs (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid references public.lawyers(id) on delete set null,
  modo            text not null check (modo in ('sonnet', 'hibrido')),
  -- manual | modelo | prompt | base | botao_admin
  trigger_motivo  text not null default 'botao_admin',
  total_casos     int not null default 0,
  casos_ok        int not null default 0,
  taxa_acerto     numeric(6, 4) not null default 0,
  taxa_minima     numeric(6, 4) not null default 0.90,
  passou          boolean not null default false,
  detalhes        jsonb not null default '[]'::jsonb,
  mensagem        text,
  created_at      timestamptz not null default now()
);

create index if not exists peticao_regressao_runs_created_idx
  on public.peticao_regressao_runs (created_at desc);

alter table public.peticao_regressao_runs enable row level security;

grant select, insert on public.peticao_regressao_runs to authenticated;

drop policy if exists peticao_regressao_runs_select on public.peticao_regressao_runs;
create policy peticao_regressao_runs_select on public.peticao_regressao_runs
  for select to authenticated
  using (public.is_super_admin());

drop policy if exists peticao_regressao_runs_insert on public.peticao_regressao_runs;
create policy peticao_regressao_runs_insert on public.peticao_regressao_runs
  for insert to authenticated
  with check (public.is_super_admin());

comment on table public.peticao_regressao_runs is
  'Resultados de regressão automática. Se passou=false, não permitir ativar híbrido.';

-- ---------------------------------------------------------------------------
-- 5) Gate de qualidade (última aprovação A/B + regressão)
-- ---------------------------------------------------------------------------

create table if not exists public.peticao_qa_gate (
  chave               text primary key,
  ab_aceite_ok        boolean not null default false,
  ab_sessao_id        uuid,
  regressao_ok        boolean not null default false,
  regressao_run_id    uuid,
  pode_ativar         boolean not null default false,
  mensagem            text,
  updated_at          timestamptz not null default now(),
  updated_by          uuid
);

alter table public.peticao_qa_gate enable row level security;

grant select on public.peticao_qa_gate to authenticated;
grant insert, update on public.peticao_qa_gate to authenticated;

drop policy if exists peticao_qa_gate_select on public.peticao_qa_gate;
create policy peticao_qa_gate_select on public.peticao_qa_gate
  for select to authenticated
  using (public.is_super_admin());

drop policy if exists peticao_qa_gate_write on public.peticao_qa_gate;
create policy peticao_qa_gate_write on public.peticao_qa_gate
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

insert into public.peticao_qa_gate (chave, mensagem)
values (
  'peticao_hibrida_salario_maternidade_rural',
  'Aguardando teste A/B às cegas e regressão (Fernando). Não ativar até ambos OK.'
)
on conflict (chave) do nothing;

-- ---------------------------------------------------------------------------
-- 6) Seed: 3 exemplos a validar + 27 slots vazios (~30 casos)
-- ---------------------------------------------------------------------------

insert into public.peticao_regressao_casos (
  codigo, titulo, agent_type, entrada, esperado, validado_por_fernando, ativo, ordem, notas
) values
(
  'REG-SM-001',
  'SM rural — indeferimento por carência (exemplo)',
  'salario-maternidade-rural',
  '{
    "nome": "Maria Teste Anonimizada",
    "cpf": "000.000.000-00",
    "data_nascimento": "15/03/1995",
    "data_parto": "10/01/2025",
    "municipio": "São Luís",
    "uf": "MA",
    "nb": "000.000.000-0",
    "motivo_inss": "Falta de período de carência",
    "data_requerimento": "20/02/2025",
    "data_indeferimento": "15/03/2025",
    "profissao": "agricultora",
    "provas": ["Certidão de Nascido Vivo — profissão AGRICULTORA", "CadÚnico rural", "Bolsa Família rural"]
  }'::jsonb,
  '{
    "teses": ["tese_carencia_sm_rural", "segurada_especial"],
    "base_legal": ["art. 71 da Lei nº 8.213/1991", "STF, ADIs 2.110 e 2.111", "art. 39, parágrafo único, da Lei nº 8.213/1991"],
    "pedidos": ["concessão do salário-maternidade", "justiça gratuita", "audiência"],
    "numeros": { "meses_beneficio": 4, "nb": "000.000.000-0" }
  }'::jsonb,
  false,
  true,
  1,
  'A VALIDAR PELO FERNANDO — exemplo estrutural; conferir teses/base legal/números.'
),
(
  'REG-SM-002',
  'SM rural — insuficiência de prova material (exemplo)',
  'salario-maternidade-rural',
  '{
    "nome": "Ana Teste Anonimizada",
    "cpf": "111.111.111-11",
    "data_nascimento": "22/08/1998",
    "data_parto": "15/06/2023",
    "municipio": "Codó",
    "uf": "MA",
    "nb": "111.111.111-1",
    "motivo_inss": "Insuficiência de prova material de atividade rural",
    "data_requerimento": "01/07/2023",
    "data_indeferimento": "20/07/2023",
    "profissao": "trabalhadora rural",
    "provas": ["CadÚnico com endereço rural", "Declaração de sindicato rural"]
  }'::jsonb,
  '{
    "teses": ["prova_material_testemunhal", "segurada_especial"],
    "base_legal": ["STJ, Tema 533", "art. 71 da Lei nº 8.213/1991"],
    "pedidos": ["concessão do salário-maternidade", "produção de prova testemunhal"],
    "numeros": { "meses_beneficio": 4, "nb": "111.111.111-1" }
  }'::jsonb,
  false,
  true,
  2,
  'A VALIDAR PELO FERNANDO — exemplo estrutural; NÃO inventar respostas jurídicas.'
),
(
  'REG-SM-003',
  'SM rural — qualidade de segurado especial (exemplo)',
  'salario-maternidade-rural',
  '{
    "nome": "Francisca Teste Anonimizada",
    "cpf": "222.222.222-22",
    "data_nascimento": "05/11/1992",
    "data_parto": "01/03/2024",
    "municipio": "Bacabal",
    "uf": "MA",
    "nb": "222.222.222-2",
    "motivo_inss": "Ausência de qualidade de segurado especial",
    "data_requerimento": "15/03/2024",
    "data_indeferimento": "10/04/2024",
    "profissao": "agricultora",
    "provas": ["Fotos de atividade agrícola", "Testemunhas disponíveis"]
  }'::jsonb,
  '{
    "teses": ["segurada_especial", "economia_familiar"],
    "base_legal": ["art. 39, parágrafo único, da Lei nº 8.213/1991", "art. 38-B, § 2º, da Lei nº 8.213/1991"],
    "pedidos": ["concessão do salário-maternidade", "averbação de atividade rural"],
    "numeros": { "meses_beneficio": 4, "nb": "222.222.222-2" }
  }'::jsonb,
  false,
  true,
  3,
  'A VALIDAR PELO FERNANDO — exemplo estrutural; preencher/ajustar esperado após revisão.'
)
on conflict (codigo) do nothing;

-- Slots 004–030 (entrada/esperado vazios — Fernando preenche)
insert into public.peticao_regressao_casos (codigo, titulo, entrada, esperado, validado_por_fernando, ativo, ordem, notas)
select
  'REG-SM-' || lpad(n::text, 3, '0'),
  'SM rural — caso padrão ' || lpad(n::text, 3, '0') || ' (slot)',
  '{}'::jsonb,
  '{"teses":[],"base_legal":[],"pedidos":[],"numeros":{}}'::jsonb,
  false,
  false,
  n,
  'Slot vazio — preencher entrada + esperado e marcar validado_por_fernando após revisão do Fernando.'
from generate_series(4, 30) as n
on conflict (codigo) do nothing;

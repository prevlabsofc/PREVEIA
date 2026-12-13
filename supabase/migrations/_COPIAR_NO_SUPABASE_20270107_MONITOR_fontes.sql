-- ============================================================================
-- Marple — MONITOR DE FONTES OFICIAIS
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0) is_admin_conteudo(): papel real + fallback super admin
-- Aprovação de normas/jurisprudência/correções: SOMENTE admin_conteudo.
-- Super admin só aprova se NÃO houver nenhum admin_conteudo ativo.
-- ---------------------------------------------------------------------------

create or replace function public.is_admin_conteudo()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.lawyers l
    where l.id = auth.uid()
      and lower(coalesce(l.role, '')) = 'admin_conteudo'
      and coalesce(l.status, 'ativo') not in ('inativo', 'bloqueado', 'excluido')
  );
$$;

comment on function public.is_admin_conteudo() is
  'True se o usuário autenticado tem role=admin_conteudo ativo.';

create or replace function public.existe_admin_conteudo_ativo()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.lawyers l
    where lower(coalesce(l.role, '')) = 'admin_conteudo'
      and coalesce(l.status, 'ativo') not in ('inativo', 'bloqueado', 'excluido')
  );
$$;

comment on function public.existe_admin_conteudo_ativo() is
  'True se há ao menos um lawyer com role admin_conteudo ativo (fallback de aprovação).';

create or replace function public.pode_aprovar_monitor()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select
    public.is_admin_conteudo()
    or (
      public.is_super_admin()
      and not public.existe_admin_conteudo_ativo()
    );
$$;

comment on function public.pode_aprovar_monitor() is
  'admin_conteudo sempre; super admin só se não houver admin_conteudo ativo.';

-- ---------------------------------------------------------------------------
-- 1) base_juridica_itens: status 'pendente' (entrada pelo monitor)
-- ---------------------------------------------------------------------------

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
    check (status in ('rascunho', 'pendente', 'vigente', 'revogado'));
exception
  when undefined_table then null;
  when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- 2) fontes_monitoradas
-- ---------------------------------------------------------------------------

create table if not exists public.fontes_monitoradas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  tipo text not null,
  url text not null,
  categoria text not null,
  frequencia text not null default 'diaria',
  ativo boolean not null default true,
  ultimo_hash text,
  ultima_checagem timestamptz,
  ultimo_erro text,
  erros_seguidos int not null default 0,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fontes_monitoradas_tipo_check check (tipo in ('api', 'pagina', 'rss')),
  constraint fontes_monitoradas_categoria_check check (
    categoria in ('valor', 'norma', 'jurisprudencia')
  ),
  constraint fontes_monitoradas_frequencia_check check (
    frequencia in ('diaria', 'semanal')
  )
);

create unique index if not exists fontes_monitoradas_nome_uidx
  on public.fontes_monitoradas (nome);

create index if not exists fontes_monitoradas_ativo_idx
  on public.fontes_monitoradas (ativo, categoria);

comment on table public.fontes_monitoradas is
  'Fontes oficiais monitoradas (IBGE/BCB, DOU, INSS, STJ/STF/TNU).';

-- ---------------------------------------------------------------------------
-- 3) valores_oficiais
-- ---------------------------------------------------------------------------

create table if not exists public.valores_oficiais (
  id uuid primary key default gen_random_uuid(),
  chave text not null,
  valor numeric not null,
  vigencia_inicio date not null,
  fonte_url text not null,
  trecho text not null,
  status text not null default 'vigente',
  aplicado_em timestamptz,
  aplicado_por text not null,
  versao_anterior jsonb,
  monitor_item_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valores_oficiais_status_check check (
    status in ('vigente', 'agendado', 'desfeito', 'pendente_aprovacao')
  )
);

create index if not exists valores_oficiais_chave_vigencia_idx
  on public.valores_oficiais (chave, vigencia_inicio desc);

create unique index if not exists valores_oficiais_chave_vigente_uidx
  on public.valores_oficiais (chave)
  where status = 'vigente';

comment on table public.valores_oficiais is
  'Valores oficiais (SM, teto RGPS, RPV, INPC, IPCA). aplicado_por = ia | uuid do lawyer.';
comment on column public.valores_oficiais.versao_anterior is
  'Snapshot do valor anterior para Desfazer.';

-- ---------------------------------------------------------------------------
-- 4) monitor_itens (fila de aprovação + auditoria)
-- ---------------------------------------------------------------------------

create table if not exists public.monitor_itens (
  id uuid primary key default gen_random_uuid(),
  fonte_id uuid references public.fontes_monitoradas(id) on delete set null,
  categoria text not null,
  nivel text not null default 'informativo',
  titulo text not null,
  resumo text,
  o_que_mudou text,
  vigencia_inicio date,
  normas_afetadas text[] not null default '{}',
  fonte_url text not null,
  trecho text not null,
  status text not null default 'pendente',
  valor_chave text,
  valor_numero numeric,
  base_juridica_item_id uuid references public.base_juridica_itens(id) on delete set null,
  valores_oficiais_id uuid references public.valores_oficiais(id) on delete set null,
  aprovado_por uuid references public.lawyers(id) on delete set null,
  aprovado_em timestamptz,
  comentario text,
  rejeitado_por uuid references public.lawyers(id) on delete set null,
  rejeitado_em timestamptz,
  meta jsonb not null default '{}'::jsonb,
  lembrete_3d_em timestamptz,
  lembrete_7d_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint monitor_itens_categoria_check check (
    categoria in ('valor', 'norma', 'jurisprudencia')
  ),
  constraint monitor_itens_nivel_check check (
    nivel in ('urgente', 'importante', 'informativo')
  ),
  constraint monitor_itens_status_check check (
    status in (
      'pendente',
      'aprovado',
      'rejeitado',
      'aplicado_ia',
      'agendado',
      'desfeito'
    )
  )
);

do $$
begin
  alter table public.valores_oficiais
    add constraint valores_oficiais_monitor_item_fk
    foreign key (monitor_item_id) references public.monitor_itens(id) on delete set null;
exception
  when duplicate_object then null;
  when undefined_table then null;
end $$;

create index if not exists monitor_itens_status_idx
  on public.monitor_itens (status, created_at desc);

create index if not exists monitor_itens_nivel_idx
  on public.monitor_itens (nivel, categoria, status);

create index if not exists monitor_itens_pendente_idx
  on public.monitor_itens (created_at)
  where status = 'pendente';

comment on table public.monitor_itens is
  'Itens detectados pelo monitor. Normas/jurisprudência: aprovação só admin_conteudo (auditoria obrigatória).';
comment on column public.monitor_itens.aprovado_por is
  'Lawyer que aprovou (admin_conteudo ou super admin no fallback).';
comment on column public.monitor_itens.comentario is
  'Comentário opcional na aprovação/rejeição.';

-- ---------------------------------------------------------------------------
-- 5) monitor_gasto_diario (limite de custo IA do monitor)
-- ---------------------------------------------------------------------------

create table if not exists public.monitor_gasto_diario (
  dia date primary key,
  custo_brl numeric not null default 0,
  custo_usd numeric not null default 0,
  chamadas int not null default 0,
  updated_at timestamptz not null default now()
);

comment on table public.monitor_gasto_diario is
  'Acumulado diário de custo IA do monitor_fontes.';

-- ---------------------------------------------------------------------------
-- 6) RLS
-- ---------------------------------------------------------------------------

alter table public.fontes_monitoradas enable row level security;
alter table public.valores_oficiais enable row level security;
alter table public.monitor_itens enable row level security;
alter table public.monitor_gasto_diario enable row level security;

grant select on public.fontes_monitoradas to authenticated;
grant select on public.valores_oficiais to authenticated;
grant select on public.monitor_itens to authenticated;
grant select on public.monitor_gasto_diario to authenticated;

grant select, insert, update, delete on public.fontes_monitoradas to service_role;
grant select, insert, update, delete on public.valores_oficiais to service_role;
grant select, insert, update, delete on public.monitor_itens to service_role;
grant select, insert, update, delete on public.monitor_gasto_diario to service_role;

drop policy if exists fontes_monitoradas_select_auth on public.fontes_monitoradas;
create policy fontes_monitoradas_select_auth on public.fontes_monitoradas
  for select to authenticated using (true);

drop policy if exists fontes_monitoradas_write_admin on public.fontes_monitoradas;
create policy fontes_monitoradas_write_admin on public.fontes_monitoradas
  for all to authenticated
  using (public.is_admin_conteudo() or public.is_super_admin())
  with check (public.is_admin_conteudo() or public.is_super_admin());

drop policy if exists valores_oficiais_select_auth on public.valores_oficiais;
create policy valores_oficiais_select_auth on public.valores_oficiais
  for select to authenticated using (true);

drop policy if exists valores_oficiais_write_admin on public.valores_oficiais;
create policy valores_oficiais_write_admin on public.valores_oficiais
  for all to authenticated
  using (public.is_admin_conteudo() or public.is_super_admin())
  with check (public.is_admin_conteudo() or public.is_super_admin());

drop policy if exists monitor_itens_select_admin on public.monitor_itens;
create policy monitor_itens_select_admin on public.monitor_itens
  for select to authenticated
  using (public.is_admin_conteudo() or public.is_super_admin());

drop policy if exists monitor_itens_write_aprovador on public.monitor_itens;
create policy monitor_itens_write_aprovador on public.monitor_itens
  for update to authenticated
  using (public.pode_aprovar_monitor())
  with check (public.pode_aprovar_monitor());

drop policy if exists monitor_gasto_select_admin on public.monitor_gasto_diario;
create policy monitor_gasto_select_admin on public.monitor_gasto_diario
  for select to authenticated
  using (public.is_admin_conteudo() or public.is_super_admin());

-- ---------------------------------------------------------------------------
-- 7) Seeds — URLs oficiais (TODO-INTEGRACAO onde não há API estável)
-- ---------------------------------------------------------------------------

insert into public.fontes_monitoradas (nome, tipo, url, categoria, frequencia, ativo, meta)
values
  (
    'IPCA — IBGE SIDRA',
    'api',
    'https://apisidra.ibge.gov.br/values/t/1737/n1/all/v/63/p/last%201',
    'valor',
    'diaria',
    true,
    '{"chave":"ipca_mes","serie":"1737","orgao":"IBGE"}'::jsonb
  ),
  (
    'INPC — IBGE SIDRA',
    'api',
    'https://apisidra.ibge.gov.br/values/t/1736/n1/all/v/44/p/last%201',
    'valor',
    'diaria',
    true,
    '{"chave":"inpc_mes","serie":"1736","orgao":"IBGE"}'::jsonb
  ),
  (
    'Salário mínimo — BCB SGS',
    'api',
    'https://api.bcb.gov.br/dados/serie/bcdata.sgs.1619/dados/ultimos/1?formato=json',
    'valor',
    'diaria',
    true,
    '{"chave":"salario_minimo","serie_sgs":1619,"orgao":"BCB"}'::jsonb
  ),
  (
    'Teto RGPS / Portarias interministeriais',
    'pagina',
    'https://www.gov.br/previdencia/pt-br/assuntos/previdencia-social/valores-limites',
    'valor',
    'diaria',
    true,
    '{"chave":"teto_rgps","chave_rpv":"limite_rpv","orgao":"MPS","todo":"confirmar URL vigente no portal"}'::jsonb
  ),
  (
    'DOU — Seção 1 (Previdência / MPS)',
    'pagina',
    'https://www.in.gov.br/servicos/diario-oficial-da-uniao',
    'norma',
    'diaria',
    true,
    '{"orgao":"IMPRENSA_NACIONAL","filtro":"INSS|Previdência|MPS|Portaria Interministerial"}'::jsonb
  ),
  (
    'INSS — Portarias / INs / Ofícios-circulares',
    'pagina',
    'https://www.gov.br/inss/pt-br/acesso-a-informacao/legislacao',
    'norma',
    'diaria',
    true,
    '{"orgao":"INSS"}'::jsonb
  ),
  (
    'STJ — Temas repetitivos previdenciários',
    'pagina',
    'https://processo.stj.jus.br/repetitivos/temas_repetitivos/',
    'jurisprudencia',
    'semanal',
    true,
    '{"orgao":"STJ","filtro":"previdenci"}'::jsonb
  ),
  (
    'STF — Repercussão geral',
    'pagina',
    'https://portal.stf.jus.br/jurisprudenciaRepercussao/',
    'jurisprudencia',
    'semanal',
    true,
    '{"orgao":"STF"}'::jsonb
  ),
  (
    'TNU — Súmulas e temas',
    'pagina',
    'https://www.cjf.jus.br/cjf/corregedoria-da-justica-federal/turma-nacional-de-uniformizacao',
    'jurisprudencia',
    'semanal',
    true,
    '{"orgao":"TNU"}'::jsonb
  ),
  (
    'TRFs — jurisprudência previdenciária (opcional)',
    'pagina',
    'https://www.cjf.jus.br/',
    'jurisprudencia',
    'semanal',
    false,
    '{"orgao":"TRF","todo":"TODO-INTEGRACAO: habilitar por região se houver feed estável"}'::jsonb
  )
on conflict (nome) do nothing;

-- Seeds adicionais com TODO-INTEGRACAO explícito (API não estável)
insert into public.fontes_monitoradas (nome, tipo, url, categoria, frequencia, ativo, meta)
values
  (
    'Limite RPV (60 SM) — cálculo derivado',
    'api',
    'https://api.bcb.gov.br/dados/serie/bcdata.sgs.1619/dados/ultimos/1?formato=json',
    'valor',
    'diaria',
    true,
    '{"chave":"limite_rpv","derivado_de":"salario_minimo","fator":60,"orgao":"BCB"}'::jsonb
  ),
  (
    'DOU API / XML oficial',
    'api',
    'https://www.in.gov.br/consulta',
    'norma',
    'diaria',
    false,
    '{"todo":"TODO-INTEGRACAO: sem API pública estável do DOU; usar varredura de página"}'::jsonb
  )
on conflict (nome) do nothing;

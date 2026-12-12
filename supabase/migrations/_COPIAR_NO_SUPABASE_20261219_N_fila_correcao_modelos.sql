-- ============================================================================
-- Marple — Fila de correção de modelos prontos + versões (F3-06 / Prompt N)
-- Sugestões geradas por revisão/petição/varredura NUNCA alteram o modelo sozinhas.
-- Idempotente. NÃO aplica sozinho: use _COPIAR_NO_SUPABASE_20261219_N_fila_correcao_modelos.sql
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Colunas de auditoria nos modelos existentes
-- ---------------------------------------------------------------------------

alter table public.modelos_pessoais
  add column if not exists revisado_em timestamptz;

do $$
begin
  if to_regclass('public.lawyer_templates') is not null then
    alter table public.lawyer_templates
      add column if not exists revisado_em timestamptz;
    alter table public.lawyer_templates
      add column if not exists versao integer not null default 1;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2) Conteúdo vigente dos modelos Marple (padrões de sistema) após aprovação
-- ---------------------------------------------------------------------------

create table if not exists public.modelos_sistema_versoes (
  id              uuid primary key default gen_random_uuid(),
  padrao_id       text not null,
  versao          integer not null default 1,
  conteudo        text not null default '',
  mudanca_resumo  text not null default '',
  sugestao_id     uuid,
  revisado_em     timestamptz not null default now(),
  revisado_por    uuid references public.lawyers(id) on delete set null,
  created_at      timestamptz not null default now(),
  constraint modelos_sistema_versoes_padrao_versao_unique unique (padrao_id, versao)
);

create index if not exists modelos_sistema_versoes_padrao_idx
  on public.modelos_sistema_versoes (padrao_id, versao desc);

comment on table public.modelos_sistema_versoes is
  'Versões aprovadas dos modelos padrão Marple (código + overrides pós-fila).';

-- ---------------------------------------------------------------------------
-- 3) Fila de sugestões de correção
-- ---------------------------------------------------------------------------

create table if not exists public.modelos_correcao_fila (
  id                  uuid primary key default gen_random_uuid(),
  -- Escopo: modelo Marple (sistema) ou do escritório
  escopo              text not null,
  -- Tipo concreto do modelo
  modelo_tipo         text not null,
  -- Identificador legível (padrao_id ou uuid do modelo)
  modelo_ref          text not null,
  modelo_nome         text not null default '',
  -- FKs opcionais (conforme modelo_tipo)
  modelo_pessoal_id   uuid references public.modelos_pessoais(id) on delete cascade,
  lawyer_template_id  uuid,
  padrao_id           text,
  office_id           uuid references public.offices(id) on delete cascade,
  -- Conteúdo da sugestão
  trecho_atual        text not null default '',
  trecho_sugerido     text not null default '',
  motivo              text not null default '',
  -- Fonte = item da base jurídica vigente
  fonte_id            text,
  fonte_citacao       text,
  fonte_descricao     text,
  -- Origem da sugestão
  origem              text not null default 'revisao',
  origem_ref          text,
  -- Status / decisão
  status              text not null default 'pendente',
  decidido_por        uuid references public.lawyers(id) on delete set null,
  decidido_em         timestamptz,
  motivo_rejeicao     text,
  -- Após aprovação
  versao_aplicada     integer,
  mudanca_resumo      text,
  revisado_em         timestamptz,
  created_by          uuid references public.lawyers(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'modelos_correcao_fila_escopo_check'
  ) then
    alter table public.modelos_correcao_fila
      add constraint modelos_correcao_fila_escopo_check
      check (escopo in ('marple', 'escritorio'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'modelos_correcao_fila_modelo_tipo_check'
  ) then
    alter table public.modelos_correcao_fila
      add constraint modelos_correcao_fila_modelo_tipo_check
      check (modelo_tipo in ('padrao', 'lawyer_template', 'modelo_pessoal'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'modelos_correcao_fila_origem_check'
  ) then
    alter table public.modelos_correcao_fila
      add constraint modelos_correcao_fila_origem_check
      check (origem in ('peticao', 'revisao', 'varredura'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'modelos_correcao_fila_status_check'
  ) then
    alter table public.modelos_correcao_fila
      add constraint modelos_correcao_fila_status_check
      check (status in ('pendente', 'aprovada', 'rejeitada'));
  end if;

  -- FK tardia para lawyer_templates (pode não existir em todos os ambientes)
  if to_regclass('public.lawyer_templates') is not null
     and not exists (
       select 1 from pg_constraint where conname = 'modelos_correcao_fila_lawyer_template_fk'
     ) then
    alter table public.modelos_correcao_fila
      add constraint modelos_correcao_fila_lawyer_template_fk
      foreign key (lawyer_template_id)
      references public.lawyer_templates(id) on delete cascade;
  end if;

  -- Ligação opcional da versão do sistema com a sugestão
  if not exists (
    select 1 from pg_constraint where conname = 'modelos_sistema_versoes_sugestao_fk'
  ) then
    alter table public.modelos_sistema_versoes
      add constraint modelos_sistema_versoes_sugestao_fk
      foreign key (sugestao_id)
      references public.modelos_correcao_fila(id) on delete set null;
  end if;
end $$;

create index if not exists modelos_correcao_fila_status_idx
  on public.modelos_correcao_fila (status, created_at desc);

create index if not exists modelos_correcao_fila_escopo_idx
  on public.modelos_correcao_fila (escopo, status, created_at desc);

create index if not exists modelos_correcao_fila_office_idx
  on public.modelos_correcao_fila (office_id, status, created_at desc)
  where office_id is not null;

create index if not exists modelos_correcao_fila_modelo_ref_idx
  on public.modelos_correcao_fila (modelo_tipo, modelo_ref, status);

-- Evita duplicar a mesma sugestão pendente para o mesmo trecho/modelo
create unique index if not exists modelos_correcao_fila_pendente_uidx
  on public.modelos_correcao_fila (
    modelo_tipo,
    modelo_ref,
    md5(trecho_atual),
    coalesce(fonte_id, '')
  )
  where status = 'pendente';

comment on table public.modelos_correcao_fila is
  'Fila de aprovação de correções em modelos prontos (Marple ou escritório). F3-06.';

comment on column public.modelos_correcao_fila.fonte_id is
  'ID do item da base jurídica vigente (docs/base-juridica / lib/legal).';

comment on column public.modelos_correcao_fila.origem is
  'peticao = achado em revisão de peça; revisao = revisão do modelo; varredura = cron mensal.';

-- ---------------------------------------------------------------------------
-- 4) RLS
-- ---------------------------------------------------------------------------

alter table public.modelos_correcao_fila enable row level security;
alter table public.modelos_sistema_versoes enable row level security;

revoke all on table public.modelos_correcao_fila from anon, authenticated;
revoke all on table public.modelos_sistema_versoes from anon, authenticated;

grant select, insert, update on public.modelos_correcao_fila to authenticated;
grant select on public.modelos_sistema_versoes to authenticated;
grant insert, update on public.modelos_sistema_versoes to authenticated;

-- Fila: super admin vê tudo; dono do escritório vê as do próprio office;
-- membro pode inserir (enfileirar) no próprio office; autor do modelo pessoal lê as suas.
drop policy if exists modelos_correcao_fila_select on public.modelos_correcao_fila;
create policy modelos_correcao_fila_select on public.modelos_correcao_fila
  for select to authenticated
  using (
    public.is_super_admin()
    or (
      escopo = 'escritorio'
      and office_id is not null
      and public.is_office_dono(office_id)
    )
    or (
      escopo = 'escritorio'
      and office_id is not null
      and public.is_office_member(office_id)
      and created_by = (select auth.uid())
    )
    or (
      modelo_pessoal_id is not null
      and exists (
        select 1 from public.modelos_pessoais mp
         where mp.id = modelo_pessoal_id
           and coalesce(mp.autor_id, mp.lawyer_id) = (select auth.uid())
      )
    )
  );

drop policy if exists modelos_correcao_fila_insert on public.modelos_correcao_fila;
create policy modelos_correcao_fila_insert on public.modelos_correcao_fila
  for insert to authenticated
  with check (
    public.is_super_admin()
    or created_by = (select auth.uid())
  );

drop policy if exists modelos_correcao_fila_update on public.modelos_correcao_fila;
create policy modelos_correcao_fila_update on public.modelos_correcao_fila
  for update to authenticated
  using (
    public.is_super_admin()
    or (
      escopo = 'escritorio'
      and office_id is not null
      and public.is_office_dono(office_id)
    )
  )
  with check (
    public.is_super_admin()
    or (
      escopo = 'escritorio'
      and office_id is not null
      and public.is_office_dono(office_id)
    )
  );

-- Versões Marple: leitura autenticada; escrita só super admin
drop policy if exists modelos_sistema_versoes_select on public.modelos_sistema_versoes;
create policy modelos_sistema_versoes_select on public.modelos_sistema_versoes
  for select to authenticated
  using (true);

drop policy if exists modelos_sistema_versoes_insert on public.modelos_sistema_versoes;
create policy modelos_sistema_versoes_insert on public.modelos_sistema_versoes
  for insert to authenticated
  with check (public.is_super_admin());

drop policy if exists modelos_sistema_versoes_update on public.modelos_sistema_versoes;
create policy modelos_sistema_versoes_update on public.modelos_sistema_versoes
  for update to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- ============================================================================
-- Marple — TAREFA C: Personalização + Admin de conteúdo + Relatórios + Revisão
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0) lawyers.papel_plataforma (admin_conteudo etc.)
-- ---------------------------------------------------------------------------

alter table public.lawyers
  add column if not exists papel_plataforma text;

comment on column public.lawyers.papel_plataforma is
  'Papel de plataforma Marple (ex.: admin_conteudo). Distinto de role/office_role. Só super admin atribui.';

-- Migra legado: role=admin_conteudo → papel_plataforma
update public.lawyers
   set papel_plataforma = 'admin_conteudo'
 where lower(coalesce(role, '')) = 'admin_conteudo'
   and coalesce(papel_plataforma, '') = '';

create index if not exists lawyers_papel_plataforma_idx
  on public.lawyers (papel_plataforma)
  where papel_plataforma is not null;

-- ---------------------------------------------------------------------------
-- 1) is_admin_conteudo() = super admin OU papel admin_conteudo
-- SECURITY DEFINER, search_path fixo, sem EXECUTE para anon
-- ---------------------------------------------------------------------------

create or replace function public.is_admin_conteudo()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.lawyers l
    where l.id = auth.uid()
      and coalesce(l.status, 'ativo') not in ('inativo', 'bloqueado', 'excluido')
      and (
        l.is_super_admin is true
        or lower(coalesce(l.papel_plataforma, '')) = 'admin_conteudo'
        or lower(coalesce(l.role, '')) = 'admin_conteudo'
      )
  );
$$;

comment on function public.is_admin_conteudo() is
  'True se super admin OU papel_plataforma/role = admin_conteudo (ativo).';

create or replace function public.existe_admin_conteudo_ativo()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.lawyers l
    where coalesce(l.status, 'ativo') not in ('inativo', 'bloqueado', 'excluido')
      and (
        lower(coalesce(l.papel_plataforma, '')) = 'admin_conteudo'
        or lower(coalesce(l.role, '')) = 'admin_conteudo'
      )
  );
$$;

comment on function public.existe_admin_conteudo_ativo() is
  'True se há ao menos um lawyer com papel admin_conteudo ativo (fallback monitor).';

-- Mantém pode_aprovar_monitor: admin_conteudo (sem super via is_admin_conteudo puro
-- para aprovação) — super só no fallback.
create or replace function public.pode_aprovar_monitor()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    exists (
      select 1
      from public.lawyers l
      where l.id = auth.uid()
        and coalesce(l.status, 'ativo') not in ('inativo', 'bloqueado', 'excluido')
        and (
          lower(coalesce(l.papel_plataforma, '')) = 'admin_conteudo'
          or lower(coalesce(l.role, '')) = 'admin_conteudo'
        )
    )
    or (
      public.is_super_admin()
      and not public.existe_admin_conteudo_ativo()
    );
$$;

revoke all on function public.is_admin_conteudo() from public;
revoke all on function public.is_admin_conteudo() from anon;
grant execute on function public.is_admin_conteudo() to authenticated;

revoke all on function public.existe_admin_conteudo_ativo() from public;
revoke all on function public.existe_admin_conteudo_ativo() from anon;
grant execute on function public.existe_admin_conteudo_ativo() to authenticated;

revoke all on function public.pode_aprovar_monitor() from public;
revoke all on function public.pode_aprovar_monitor() from anon;
grant execute on function public.pode_aprovar_monitor() to authenticated;

-- ---------------------------------------------------------------------------
-- 2) personalizacao (escopo office | user)
-- ---------------------------------------------------------------------------

create table if not exists public.personalizacao (
  id uuid primary key default gen_random_uuid(),
  escopo text not null check (escopo in ('office', 'user')),
  office_id uuid references public.offices(id) on delete cascade,
  user_id uuid references public.lawyers(id) on delete cascade,
  chave text not null,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint personalizacao_escopo_ck check (
    (escopo = 'office' and office_id is not null and user_id is null)
    or (escopo = 'user' and user_id is not null)
  )
);

create unique index if not exists personalizacao_office_chave_uidx
  on public.personalizacao (office_id, chave)
  where escopo = 'office';

create unique index if not exists personalizacao_user_chave_uidx
  on public.personalizacao (user_id, chave)
  where escopo = 'user';

create index if not exists personalizacao_office_idx
  on public.personalizacao (office_id)
  where office_id is not null;

create index if not exists personalizacao_user_idx
  on public.personalizacao (user_id)
  where user_id is not null;

comment on table public.personalizacao is
  'Funções/documentos ligados/desligados por escritório ou por advogado. Sem PII de cliente.';

alter table public.personalizacao enable row level security;

drop policy if exists personalizacao_select on public.personalizacao;
create policy personalizacao_select on public.personalizacao
  for select to authenticated
  using (
    public.is_super_admin()
    or (escopo = 'office' and office_id is not null and public.is_office_member(office_id))
    or (escopo = 'user' and user_id = auth.uid())
  );

drop policy if exists personalizacao_insert on public.personalizacao;
create policy personalizacao_insert on public.personalizacao
  for insert to authenticated
  with check (
    public.is_super_admin()
    or (escopo = 'office' and office_id is not null and public.is_office_dono(office_id))
    or (escopo = 'user' and user_id = auth.uid())
  );

drop policy if exists personalizacao_update on public.personalizacao;
create policy personalizacao_update on public.personalizacao
  for update to authenticated
  using (
    public.is_super_admin()
    or (escopo = 'office' and office_id is not null and public.is_office_dono(office_id))
    or (escopo = 'user' and user_id = auth.uid())
  )
  with check (
    public.is_super_admin()
    or (escopo = 'office' and office_id is not null and public.is_office_dono(office_id))
    or (escopo = 'user' and user_id = auth.uid())
  );

drop policy if exists personalizacao_delete on public.personalizacao;
create policy personalizacao_delete on public.personalizacao
  for delete to authenticated
  using (
    public.is_super_admin()
    or (escopo = 'office' and office_id is not null and public.is_office_dono(office_id))
    or (escopo = 'user' and user_id = auth.uid())
  );

grant select, insert, update, delete on public.personalizacao to authenticated;

-- ---------------------------------------------------------------------------
-- 3) conteudo_versoes — histórico de uploads (não apaga anterior)
-- ---------------------------------------------------------------------------

create table if not exists public.conteudo_versoes (
  id uuid primary key default gen_random_uuid(),
  alvo_tipo text not null
    check (alvo_tipo in ('modelo_pronto', 'institucional', 'modelo_proprio', 'curso')),
  alvo_id uuid not null,
  versao integer not null default 1,
  arquivo_path text not null,
  arquivo_nome text,
  arquivo_bytes integer,
  mime text,
  status text not null default 'rascunho'
    check (status in ('rascunho', 'em_revisao', 'publicado', 'arquivado')),
  publicado_em timestamptz,
  publicado_por uuid references public.lawyers(id) on delete set null,
  publicado_forcado boolean not null default false,
  criado_por uuid references public.lawyers(id) on delete set null,
  created_at timestamptz not null default now(),
  meta jsonb not null default '{}'::jsonb
);

create unique index if not exists conteudo_versoes_alvo_versao_uidx
  on public.conteudo_versoes (alvo_tipo, alvo_id, versao);

create index if not exists conteudo_versoes_alvo_idx
  on public.conteudo_versoes (alvo_tipo, alvo_id, created_at desc);

comment on table public.conteudo_versoes is
  'Histórico de arquivos enviados. Nova versão NÃO apaga a anterior; restaurar = republicar versão antiga.';

alter table public.conteudo_versoes enable row level security;

drop policy if exists conteudo_versoes_select on public.conteudo_versoes;
create policy conteudo_versoes_select on public.conteudo_versoes
  for select to authenticated
  using (public.is_admin_conteudo() or criado_por = auth.uid());

drop policy if exists conteudo_versoes_write on public.conteudo_versoes;
create policy conteudo_versoes_write on public.conteudo_versoes
  for all to authenticated
  using (public.is_admin_conteudo() or criado_por = auth.uid())
  with check (public.is_admin_conteudo() or criado_por = auth.uid());

grant select, insert, update, delete on public.conteudo_versoes to authenticated;

-- ---------------------------------------------------------------------------
-- 4) revisao_conteudo — relatório antes de publicar
-- ---------------------------------------------------------------------------

create table if not exists public.revisao_conteudo (
  id uuid primary key default gen_random_uuid(),
  versao_id uuid not null references public.conteudo_versoes(id) on delete cascade,
  status text not null default 'pendente'
    check (status in ('pendente', 'pronta', 'erro')),
  hash_texto text,
  pontos jsonb not null default '[]'::jsonb,
  resumo jsonb not null default '{}'::jsonb,
  ia_cache jsonb,
  erros_abertos integer not null default 0,
  atencoes integer not null default 0,
  sugestoes integer not null default 0,
  bloqueio_lgpd boolean not null default false,
  criado_por uuid references public.lawyers(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists revisao_conteudo_versao_idx
  on public.revisao_conteudo (versao_id, created_at desc);

create table if not exists public.revisao_conteudo_ignorados (
  id uuid primary key default gen_random_uuid(),
  revisao_id uuid not null references public.revisao_conteudo(id) on delete cascade,
  ponto_id text not null,
  justificativa text not null,
  ignorado_por uuid references public.lawyers(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists revisao_conteudo_ignorados_uidx
  on public.revisao_conteudo_ignorados (revisao_id, ponto_id);

alter table public.revisao_conteudo enable row level security;
alter table public.revisao_conteudo_ignorados enable row level security;

drop policy if exists revisao_conteudo_all on public.revisao_conteudo;
create policy revisao_conteudo_all on public.revisao_conteudo
  for all to authenticated
  using (public.is_admin_conteudo() or criado_por = auth.uid())
  with check (public.is_admin_conteudo() or criado_por = auth.uid());

drop policy if exists revisao_conteudo_ignorados_all on public.revisao_conteudo_ignorados;
create policy revisao_conteudo_ignorados_all on public.revisao_conteudo_ignorados
  for all to authenticated
  using (
    public.is_admin_conteudo()
    or exists (
      select 1 from public.revisao_conteudo r
      where r.id = revisao_id and r.criado_por = auth.uid()
    )
  )
  with check (
    public.is_admin_conteudo()
    or exists (
      select 1 from public.revisao_conteudo r
      where r.id = revisao_id and r.criado_por = auth.uid()
    )
  );

grant select, insert, update, delete on public.revisao_conteudo to authenticated;
grant select, insert, update, delete on public.revisao_conteudo_ignorados to authenticated;

comment on table public.revisao_conteudo is
  'Relatório de revisão automática (código + IA) antes de publicar upload. IA só aponta.';

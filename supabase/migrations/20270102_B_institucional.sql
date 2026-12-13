-- ============================================================================
-- Marple — TAREFA B: Institucional (orientações, cartilhas, seções, uso_eventos)
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0) Helper: is_admin_conteudo()
-- TODO-INTEGRACAO: quando existir papel/admin_conteudo no produto, trocar o
-- fallback abaixo pela checagem real do papel (hoje = is_super_admin).
-- ---------------------------------------------------------------------------

create or replace function public.is_admin_conteudo()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  -- TODO-INTEGRACAO: papel 'admin_conteudo' ainda não modelado → fallback
  select public.is_super_admin();
$$;

comment on function public.is_admin_conteudo() is
  'Escrita em conteúdo origem marple. TODO-INTEGRACAO: papel admin_conteudo; hoje = is_super_admin().';

-- ---------------------------------------------------------------------------
-- 1) secoes_institucionais (seções custom da aba "+")
-- ---------------------------------------------------------------------------

create table if not exists public.secoes_institucionais (
  id uuid primary key default gen_random_uuid(),
  office_id uuid not null references public.offices(id) on delete cascade,
  nome text not null,
  icone text not null default 'folder',
  ordem integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists secoes_institucionais_office_idx
  on public.secoes_institucionais (office_id, ordem);

comment on table public.secoes_institucionais is
  'Seções próprias do escritório na aba + do Institucional (máx. 10 por office — enforced na app).';

alter table public.secoes_institucionais enable row level security;

drop policy if exists secoes_inst_select on public.secoes_institucionais;
create policy secoes_inst_select on public.secoes_institucionais
  for select to authenticated
  using (public.is_office_member(office_id) or public.is_super_admin());

drop policy if exists secoes_inst_insert on public.secoes_institucionais;
create policy secoes_inst_insert on public.secoes_institucionais
  for insert to authenticated
  with check (
    public.is_office_dono(office_id)
    or public.is_super_admin()
  );

drop policy if exists secoes_inst_update on public.secoes_institucionais;
create policy secoes_inst_update on public.secoes_institucionais
  for update to authenticated
  using (
    public.is_office_dono(office_id)
    or public.is_super_admin()
  )
  with check (
    public.is_office_dono(office_id)
    or public.is_super_admin()
  );

drop policy if exists secoes_inst_delete on public.secoes_institucionais;
create policy secoes_inst_delete on public.secoes_institucionais
  for delete to authenticated
  using (
    public.is_office_dono(office_id)
    or public.is_super_admin()
  );

-- ---------------------------------------------------------------------------
-- 2) conteudo_institucional
-- ---------------------------------------------------------------------------

create table if not exists public.conteudo_institucional (
  id uuid primary key default gen_random_uuid(),
  tipo text not null
    check (tipo in ('orientacao', 'cartilha', 'secao_item')),
  secao_id uuid references public.secoes_institucionais(id) on delete cascade,
  titulo text not null,
  corpo text not null default 'Conteúdo em preparação',
  arquivo_path text,
  origem text not null
    check (origem in ('marple', 'escritorio', 'pessoal')),
  office_id uuid references public.offices(id) on delete cascade,
  owner_id uuid references public.lawyers(id) on delete set null,
  visibilidade text not null default 'escritorio'
    check (visibilidade in ('publico', 'escritorio', 'privado')),
  ativo boolean not null default true,
  ordem integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conteudo_institucional_secao_ck check (
    (tipo = 'secao_item' and secao_id is not null)
    or (tipo <> 'secao_item' and secao_id is null)
  )
);

create index if not exists conteudo_institucional_tipo_idx
  on public.conteudo_institucional (tipo, ativo, ordem);

create index if not exists conteudo_institucional_office_idx
  on public.conteudo_institucional (office_id)
  where office_id is not null;

create index if not exists conteudo_institucional_secao_idx
  on public.conteudo_institucional (secao_id)
  where secao_id is not null;

create index if not exists conteudo_institucional_origem_idx
  on public.conteudo_institucional (origem);

comment on table public.conteudo_institucional is
  'Orientações, cartilhas e itens de seções custom do Institucional.';

alter table public.conteudo_institucional enable row level security;

-- Leitura
drop policy if exists conteudo_inst_select on public.conteudo_institucional;
create policy conteudo_inst_select on public.conteudo_institucional
  for select to authenticated
  using (
    ativo = true
    and (
      public.is_super_admin()
      or origem = 'marple'
      or (
        origem = 'escritorio'
        and office_id is not null
        and public.is_office_member(office_id)
      )
      or (
        origem = 'pessoal'
        and owner_id = auth.uid()
      )
      or (
        visibilidade = 'privado'
        and owner_id = auth.uid()
      )
    )
  );

-- Insert
drop policy if exists conteudo_inst_insert on public.conteudo_institucional;
create policy conteudo_inst_insert on public.conteudo_institucional
  for insert to authenticated
  with check (
    public.is_super_admin()
    or public.is_admin_conteudo()
    or (
      origem = 'escritorio'
      and office_id is not null
      and (
        public.is_office_dono(office_id)
        -- TODO-INTEGRACAO: permissão granular "editar conteúdo" do cargo
        or public.is_office_member(office_id)
      )
    )
    or (
      origem = 'pessoal'
      and owner_id = auth.uid()
      and visibilidade = 'privado'
    )
  );

-- Update
drop policy if exists conteudo_inst_update on public.conteudo_institucional;
create policy conteudo_inst_update on public.conteudo_institucional
  for update to authenticated
  using (
    public.is_super_admin()
    or public.is_admin_conteudo()
    or (
      origem = 'escritorio'
      and office_id is not null
      and (
        public.is_office_dono(office_id)
        or public.is_office_member(office_id)
      )
    )
    or (
      origem = 'pessoal'
      and owner_id = auth.uid()
    )
  )
  with check (
    public.is_super_admin()
    or public.is_admin_conteudo()
    or (
      origem = 'escritorio'
      and office_id is not null
      and (
        public.is_office_dono(office_id)
        or public.is_office_member(office_id)
      )
    )
    or (
      origem = 'pessoal'
      and owner_id = auth.uid()
    )
  );

-- Delete (soft via ativo preferível; hard delete permitido a dono/admin)
drop policy if exists conteudo_inst_delete on public.conteudo_institucional;
create policy conteudo_inst_delete on public.conteudo_institucional
  for delete to authenticated
  using (
    public.is_super_admin()
    or public.is_admin_conteudo()
    or (
      origem = 'escritorio'
      and office_id is not null
      and public.is_office_dono(office_id)
    )
    or (
      origem = 'pessoal'
      and owner_id = auth.uid()
    )
  );

-- Conteúdo marple: escritórios NÃO podem alterar (origem marple + não admin)
-- A política de update acima permite is_admin_conteudo/super_admin.
-- Bloqueio extra: impedir update de origem marple por membros comuns.
drop policy if exists conteudo_inst_update_marple_block on public.conteudo_institucional;
-- (não criar política negativa — RLS é allow-list; membros comuns falham no using)

-- ---------------------------------------------------------------------------
-- 3) Seed mínimo Marple (orientações + cartilhas)
-- ---------------------------------------------------------------------------

insert into public.conteudo_institucional (
  tipo, titulo, corpo, origem, visibilidade, ativo, ordem
)
select v.tipo, v.titulo, 'Conteúdo em preparação', 'marple', 'publico', true, v.ordem
from (values
  ('orientacao'::text, 'Instrução concentrada'::text, 10),
  ('orientacao', 'Seguro defeso', 20),
  ('cartilha', 'Instrução concentrada', 10),
  ('cartilha', 'Seguro defeso', 20)
) as v(tipo, titulo, ordem)
where not exists (
  select 1
    from public.conteudo_institucional c
   where c.origem = 'marple'
     and c.tipo = v.tipo
     and c.titulo = v.titulo
);

-- ---------------------------------------------------------------------------
-- 4) cartilha_links_publicos (token 30 dias, sem dados pessoais)
-- ---------------------------------------------------------------------------

create table if not exists public.cartilha_links_publicos (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  conteudo_id uuid not null references public.conteudo_institucional(id) on delete cascade,
  expira_em timestamptz not null,
  created_by uuid references public.lawyers(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists cartilha_links_token_idx
  on public.cartilha_links_publicos (token);

create index if not exists cartilha_links_expira_idx
  on public.cartilha_links_publicos (expira_em);

comment on table public.cartilha_links_publicos is
  'Links públicos temporários de cartilhas (expiram em 30 dias; sem PII).';

alter table public.cartilha_links_publicos enable row level security;

-- Leitura autenticada: criador ou membro do office do conteúdo
drop policy if exists cartilha_links_select on public.cartilha_links_publicos;
create policy cartilha_links_select on public.cartilha_links_publicos
  for select to authenticated
  using (
    created_by = auth.uid()
    or public.is_super_admin()
    or exists (
      select 1 from public.conteudo_institucional c
       where c.id = conteudo_id
         and (
           c.origem = 'marple'
           or (c.office_id is not null and public.is_office_member(c.office_id))
           or c.owner_id = auth.uid()
         )
    )
  );

drop policy if exists cartilha_links_insert on public.cartilha_links_publicos;
create policy cartilha_links_insert on public.cartilha_links_publicos
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and exists (
      select 1 from public.conteudo_institucional c
       where c.id = conteudo_id
         and c.tipo = 'cartilha'
         and (
           c.origem = 'marple'
           or (c.office_id is not null and public.is_office_member(c.office_id))
           or c.owner_id = auth.uid()
         )
    )
  );

drop policy if exists cartilha_links_delete on public.cartilha_links_publicos;
create policy cartilha_links_delete on public.cartilha_links_publicos
  for delete to authenticated
  using (created_by = auth.uid() or public.is_super_admin());

-- Leitura anônima do link válido (rota pública usa service role OU esta policy)
drop policy if exists cartilha_links_anon_select on public.cartilha_links_publicos;
create policy cartilha_links_anon_select on public.cartilha_links_publicos
  for select to anon
  using (expira_em > now());

-- ---------------------------------------------------------------------------
-- 5) uso_eventos (relatórios — agente C)
-- ---------------------------------------------------------------------------

create table if not exists public.uso_eventos (
  id uuid primary key default gen_random_uuid(),
  office_id uuid references public.offices(id) on delete set null,
  user_id uuid references public.lawyers(id) on delete set null,
  recurso text not null
    check (recurso in ('doc_rapido', 'orientacao', 'cartilha', 'secao')),
  acao text not null
    check (acao in ('ver', 'baixar', 'preencher', 'compartilhar', 'criar')),
  item_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists uso_eventos_office_idx
  on public.uso_eventos (office_id, created_at desc);

create index if not exists uso_eventos_recurso_idx
  on public.uso_eventos (recurso, acao, created_at desc);

comment on table public.uso_eventos is
  'Eventos de uso do Institucional (sem PII de cliente). Agente C / relatórios.';

alter table public.uso_eventos enable row level security;

drop policy if exists uso_eventos_insert on public.uso_eventos;
create policy uso_eventos_insert on public.uso_eventos
  for insert to authenticated
  with check (user_id = auth.uid() or user_id is null);

drop policy if exists uso_eventos_select on public.uso_eventos;
create policy uso_eventos_select on public.uso_eventos
  for select to authenticated
  using (
    public.is_super_admin()
    or user_id = auth.uid()
    or (office_id is not null and public.is_office_dono(office_id))
  );

-- ---------------------------------------------------------------------------
-- 6) Bucket privado institucional
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'institucional',
  'institucional',
  false,
  52428800,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.template',
    'application/msword',
    'application/octet-stream',
    'image/png',
    'image/jpeg',
    'image/webp'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists institucional_storage_select on storage.objects;
create policy institucional_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'institucional'
    and (
      public.is_super_admin()
      or name like ('escritorio/' || coalesce(
        (select l.office_id::text from public.lawyers l where l.id = auth.uid()),
        ''
      ) || '/%')
      or name like ('pessoal/' || auth.uid()::text || '/%')
      or name like 'marple/%'
    )
  );

drop policy if exists institucional_storage_write on storage.objects;
create policy institucional_storage_write on storage.objects
  for all to authenticated
  using (
    bucket_id = 'institucional'
    and (
      public.is_super_admin()
      or public.is_admin_conteudo()
      or name like ('escritorio/' || coalesce(
        (select l.office_id::text from public.lawyers l where l.id = auth.uid()),
        ''
      ) || '/%')
      or name like ('pessoal/' || auth.uid()::text || '/%')
    )
  )
  with check (
    bucket_id = 'institucional'
    and (
      public.is_super_admin()
      or public.is_admin_conteudo()
      or name like ('escritorio/' || coalesce(
        (select l.office_id::text from public.lawyers l where l.id = auth.uid()),
        ''
      ) || '/%')
      or name like ('pessoal/' || auth.uid()::text || '/%')
    )
  );

-- ---------------------------------------------------------------------------
-- 7) Categoria declaracao em modelos prontos (sem CHECK rígido existente)
--    Apenas documentação; categoria é text livre em conteudo_modelos_prontos.
-- ---------------------------------------------------------------------------

comment on column public.conteudo_modelos_prontos.categoria is
  'contrato | peticao | procuracao | requerimento | declaracao | outro | …';

-- Permitir PDF no bucket modelos-base (upload próprio em Docs rápidos)
update storage.buckets
   set allowed_mime_types = array[
     'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
     'application/vnd.openxmlformats-officedocument.wordprocessingml.template',
     'application/msword',
     'application/octet-stream',
     'application/pdf'
   ]
 where id = 'modelos-base';

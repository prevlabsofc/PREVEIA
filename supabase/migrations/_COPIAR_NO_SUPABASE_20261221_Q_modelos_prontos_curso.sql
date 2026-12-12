-- =====================================================================
-- COPIAR E COLAR NO SUPABASE SQL EDITOR
-- Espelho de: 20261221_Q_modelos_prontos_curso.sql
-- NÃO rode via CLI neste fluxo — cole manualmente no Dashboard.
-- =====================================================================
-- ============================================================================
-- Marple — FASE 4 / Prompt Q: Modelos Prontos + Curso + Visibilidade (F4-01..03)
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Modelos prontos (DOCX em branco, Storage)
-- ---------------------------------------------------------------------------

create table if not exists public.conteudo_modelos_prontos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  categoria text not null default 'geral',
  beneficio text not null default '',
  descricao text not null default '',
  revisado_em timestamptz,
  arquivo_path text,
  arquivo_nome text,
  arquivo_bytes bigint,
  publicado boolean not null default false,
  -- Visibilidade (combinações OR entre modos ativos)
  vis_publico boolean not null default false,
  vis_liberado boolean not null default false,
  vis_pessoas boolean not null default false,
  planos_liberados text[] not null default '{}',
  ordem integer not null default 0,
  created_by uuid references public.lawyers(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conteudo_modelos_prontos_categoria_check check (char_length(trim(categoria)) > 0),
  constraint conteudo_modelos_prontos_titulo_check check (char_length(trim(titulo)) > 0)
);

comment on table public.conteudo_modelos_prontos is
  'Modelos prontos Marple (FASE 4 / Q): DOCX em branco para download/editor. F4-01.';
comment on column public.conteudo_modelos_prontos.vis_publico is
  'Todos autenticados.';
comment on column public.conteudo_modelos_prontos.vis_liberado is
  'Planos em planos_liberados e/ou quem comprou (conteudo_compras).';
comment on column public.conteudo_modelos_prontos.vis_pessoas is
  'Contas/escritórios em conteudo_acessos.';

create index if not exists conteudo_modelos_prontos_publicado_ordem_idx
  on public.conteudo_modelos_prontos (publicado, ordem, titulo);
create index if not exists conteudo_modelos_prontos_categoria_idx
  on public.conteudo_modelos_prontos (categoria);
create index if not exists conteudo_modelos_prontos_beneficio_idx
  on public.conteudo_modelos_prontos (beneficio);

create table if not exists public.conteudo_acessos (
  id uuid primary key default gen_random_uuid(),
  recurso_tipo text not null,
  recurso_id uuid not null,
  lawyer_id uuid references public.lawyers(id) on delete cascade,
  office_id uuid references public.offices(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint conteudo_acessos_tipo_check check (
    recurso_tipo in ('modelo', 'modulo', 'aula')
  ),
  constraint conteudo_acessos_alvo_check check (
    lawyer_id is not null or office_id is not null
  )
);

comment on table public.conteudo_acessos is
  'ACL de pessoas/escritórios para conteúdo (modelos, módulos, aulas). F4-03.';

create unique index if not exists conteudo_acessos_uniq_lawyer
  on public.conteudo_acessos (recurso_tipo, recurso_id, lawyer_id)
  where lawyer_id is not null;

create unique index if not exists conteudo_acessos_uniq_office
  on public.conteudo_acessos (recurso_tipo, recurso_id, office_id)
  where office_id is not null;

create index if not exists conteudo_acessos_recurso_idx
  on public.conteudo_acessos (recurso_tipo, recurso_id);

create table if not exists public.conteudo_compras (
  id uuid primary key default gen_random_uuid(),
  recurso_tipo text not null,
  recurso_id uuid not null,
  lawyer_id uuid references public.lawyers(id) on delete cascade,
  office_id uuid references public.offices(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint conteudo_compras_tipo_check check (
    recurso_tipo in ('modelo', 'modulo', 'aula')
  ),
  constraint conteudo_compras_alvo_check check (
    lawyer_id is not null or office_id is not null
  )
);

comment on table public.conteudo_compras is
  'Compras/liberação avulsa de conteúdo (modo Liberado). F4-03.';

create unique index if not exists conteudo_compras_uniq_lawyer
  on public.conteudo_compras (recurso_tipo, recurso_id, lawyer_id)
  where lawyer_id is not null;

create unique index if not exists conteudo_compras_uniq_office
  on public.conteudo_compras (recurso_tipo, recurso_id, office_id)
  where office_id is not null;

create index if not exists conteudo_compras_recurso_idx
  on public.conteudo_compras (recurso_tipo, recurso_id);

-- ---------------------------------------------------------------------------
-- 2) Curso (módulos + aulas + materiais + progresso)
-- ---------------------------------------------------------------------------

create table if not exists public.conteudo_curso_modulos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  descricao text not null default '',
  ordem integer not null default 0,
  publicado boolean not null default false,
  vis_publico boolean not null default false,
  vis_liberado boolean not null default false,
  vis_pessoas boolean not null default false,
  planos_liberados text[] not null default '{}',
  created_by uuid references public.lawyers(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conteudo_curso_modulos_titulo_check check (char_length(trim(titulo)) > 0)
);

comment on table public.conteudo_curso_modulos is
  'Módulos do curso Marple (FASE 4 / Q). F4-02.';

create index if not exists conteudo_curso_modulos_publicado_ordem_idx
  on public.conteudo_curso_modulos (publicado, ordem, titulo);

create table if not exists public.conteudo_curso_aulas (
  id uuid primary key default gen_random_uuid(),
  modulo_id uuid not null references public.conteudo_curso_modulos(id) on delete cascade,
  titulo text not null,
  descricao text not null default '',
  ordem integer not null default 0,
  publicado boolean not null default false,
  video_url text,
  video_path text,
  -- Visibilidade própria; se todos false, herda do módulo na função.
  vis_publico boolean not null default false,
  vis_liberado boolean not null default false,
  vis_pessoas boolean not null default false,
  planos_liberados text[] not null default '{}',
  herdar_visibilidade boolean not null default true,
  created_by uuid references public.lawyers(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conteudo_curso_aulas_titulo_check check (char_length(trim(titulo)) > 0)
);

comment on table public.conteudo_curso_aulas is
  'Aulas do curso (vídeo link/upload, ordem, progresso). F4-02.';

create index if not exists conteudo_curso_aulas_modulo_ordem_idx
  on public.conteudo_curso_aulas (modulo_id, ordem);

create table if not exists public.conteudo_curso_materiais (
  id uuid primary key default gen_random_uuid(),
  aula_id uuid not null references public.conteudo_curso_aulas(id) on delete cascade,
  tipo text not null,
  titulo text not null default '',
  arquivo_path text not null,
  arquivo_nome text,
  ordem integer not null default 0,
  created_at timestamptz not null default now(),
  constraint conteudo_curso_materiais_tipo_check check (tipo in ('imagem', 'pdf', 'outro'))
);

create index if not exists conteudo_curso_materiais_aula_idx
  on public.conteudo_curso_materiais (aula_id, ordem);

create table if not exists public.conteudo_aula_progresso (
  id uuid primary key default gen_random_uuid(),
  aula_id uuid not null references public.conteudo_curso_aulas(id) on delete cascade,
  lawyer_id uuid not null references public.lawyers(id) on delete cascade,
  concluido_em timestamptz not null default now(),
  unique (aula_id, lawyer_id)
);

create index if not exists conteudo_aula_progresso_lawyer_idx
  on public.conteudo_aula_progresso (lawyer_id);

-- ---------------------------------------------------------------------------
-- 3) updated_at triggers
-- ---------------------------------------------------------------------------

create or replace function public.trg_conteudo_updated_at()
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

drop trigger if exists conteudo_modelos_prontos_updated_at on public.conteudo_modelos_prontos;
create trigger conteudo_modelos_prontos_updated_at
  before update on public.conteudo_modelos_prontos
  for each row execute function public.trg_conteudo_updated_at();

drop trigger if exists conteudo_curso_modulos_updated_at on public.conteudo_curso_modulos;
create trigger conteudo_curso_modulos_updated_at
  before update on public.conteudo_curso_modulos
  for each row execute function public.trg_conteudo_updated_at();

drop trigger if exists conteudo_curso_aulas_updated_at on public.conteudo_curso_aulas;
create trigger conteudo_curso_aulas_updated_at
  before update on public.conteudo_curso_aulas
  for each row execute function public.trg_conteudo_updated_at();

-- ---------------------------------------------------------------------------
-- 4) Helpers de visibilidade (RLS / server)
-- ---------------------------------------------------------------------------

create or replace function public.conteudo_plano_efetivo(p_uid uuid default auth.uid())
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_office uuid;
  v_plano text;
begin
  if p_uid is null then
    return null;
  end if;

  select office_id into v_office from public.lawyers where id = p_uid;

  if v_office is not null then
    select a.plano into v_plano
      from public.assinaturas a
     where a.status = 'ativa'
       and a.office_id = v_office
     order by a.updated_at desc nulls last
     limit 1;
  end if;

  if v_plano is null then
    select a.plano into v_plano
      from public.assinaturas a
     where a.status = 'ativa'
       and a.lawyer_id = p_uid
     order by a.updated_at desc nulls last
     limit 1;
  end if;

  if v_plano is null then
    select plan into v_plano from public.lawyers where id = p_uid;
  end if;

  return lower(coalesce(nullif(trim(v_plano), ''), 'trial'));
end;
$$;

create or replace function public.conteudo_tem_compra(
  p_tipo text,
  p_id uuid,
  p_uid uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.conteudo_compras c
      left join public.lawyers l on l.id = p_uid
     where c.recurso_tipo = p_tipo
       and c.recurso_id = p_id
       and (
         c.lawyer_id = p_uid
         or (c.office_id is not null and c.office_id = l.office_id)
       )
  );
$$;

create or replace function public.conteudo_tem_acesso_pessoa(
  p_tipo text,
  p_id uuid,
  p_uid uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.conteudo_acessos a
      left join public.lawyers l on l.id = p_uid
     where a.recurso_tipo = p_tipo
       and a.recurso_id = p_id
       and (
         a.lawyer_id = p_uid
         or (a.office_id is not null and a.office_id = l.office_id)
         or (a.office_id is not null and public.is_office_member(a.office_id))
       )
  );
$$;

create or replace function public.conteudo_pode_ver(
  p_publicado boolean,
  p_vis_publico boolean,
  p_vis_liberado boolean,
  p_vis_pessoas boolean,
  p_planos text[],
  p_tipo text,
  p_id uuid,
  p_uid uuid default auth.uid()
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_plano text;
begin
  if p_uid is null then
    return false;
  end if;

  if public.is_super_admin() then
    return true;
  end if;

  if not coalesce(p_publicado, false) then
    return false;
  end if;

  -- Nenhum modo → inacessível a usuários comuns
  if not (coalesce(p_vis_publico, false) or coalesce(p_vis_liberado, false) or coalesce(p_vis_pessoas, false)) then
    return false;
  end if;

  if coalesce(p_vis_publico, false) then
    return true;
  end if;

  if coalesce(p_vis_liberado, false) then
    v_plano := public.conteudo_plano_efetivo(p_uid);
    if v_plano is not null
       and p_planos is not null
       and exists (
         select 1 from unnest(p_planos) pl
          where lower(trim(pl)) = v_plano
       )
    then
      return true;
    end if;
    if public.conteudo_tem_compra(p_tipo, p_id, p_uid) then
      return true;
    end if;
  end if;

  if coalesce(p_vis_pessoas, false)
     and public.conteudo_tem_acesso_pessoa(p_tipo, p_id, p_uid)
  then
    return true;
  end if;

  return false;
end;
$$;

create or replace function public.conteudo_pode_ver_modelo(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((
    select public.conteudo_pode_ver(
      m.publicado, m.vis_publico, m.vis_liberado, m.vis_pessoas,
      m.planos_liberados, 'modelo', m.id, auth.uid()
    )
    from public.conteudo_modelos_prontos m
    where m.id = p_id
  ), false);
$$;

create or replace function public.conteudo_pode_ver_modulo(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((
    select public.conteudo_pode_ver(
      m.publicado, m.vis_publico, m.vis_liberado, m.vis_pessoas,
      m.planos_liberados, 'modulo', m.id, auth.uid()
    )
    from public.conteudo_curso_modulos m
    where m.id = p_id
  ), false);
$$;

create or replace function public.conteudo_pode_ver_aula(p_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  a record;
  m record;
begin
  if public.is_super_admin() then
    return true;
  end if;

  select * into a from public.conteudo_curso_aulas where id = p_id;
  if not found then
    return false;
  end if;

  select * into m from public.conteudo_curso_modulos where id = a.modulo_id;
  if not found then
    return false;
  end if;

  -- Módulo precisa ser visível
  if not public.conteudo_pode_ver(
    m.publicado, m.vis_publico, m.vis_liberado, m.vis_pessoas,
    m.planos_liberados, 'modulo', m.id, auth.uid()
  ) then
    return false;
  end if;

  if a.herdar_visibilidade then
    return a.publicado;
  end if;

  return public.conteudo_pode_ver(
    a.publicado, a.vis_publico, a.vis_liberado, a.vis_pessoas,
    a.planos_liberados, 'aula', a.id, auth.uid()
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 5) RLS
-- ---------------------------------------------------------------------------

alter table public.conteudo_modelos_prontos enable row level security;
alter table public.conteudo_acessos enable row level security;
alter table public.conteudo_compras enable row level security;
alter table public.conteudo_curso_modulos enable row level security;
alter table public.conteudo_curso_aulas enable row level security;
alter table public.conteudo_curso_materiais enable row level security;
alter table public.conteudo_aula_progresso enable row level security;

revoke all on table public.conteudo_modelos_prontos from anon, authenticated;
revoke all on table public.conteudo_acessos from anon, authenticated;
revoke all on table public.conteudo_compras from anon, authenticated;
revoke all on table public.conteudo_curso_modulos from anon, authenticated;
revoke all on table public.conteudo_curso_aulas from anon, authenticated;
revoke all on table public.conteudo_curso_materiais from anon, authenticated;
revoke all on table public.conteudo_aula_progresso from anon, authenticated;

grant select on public.conteudo_modelos_prontos to authenticated;
grant select, insert, update, delete on public.conteudo_modelos_prontos to authenticated;

grant select on public.conteudo_acessos to authenticated;
grant select, insert, update, delete on public.conteudo_acessos to authenticated;

grant select on public.conteudo_compras to authenticated;
grant select, insert, update, delete on public.conteudo_compras to authenticated;

grant select on public.conteudo_curso_modulos to authenticated;
grant select, insert, update, delete on public.conteudo_curso_modulos to authenticated;

grant select on public.conteudo_curso_aulas to authenticated;
grant select, insert, update, delete on public.conteudo_curso_aulas to authenticated;

grant select on public.conteudo_curso_materiais to authenticated;
grant select, insert, update, delete on public.conteudo_curso_materiais to authenticated;

grant select, insert, update, delete on public.conteudo_aula_progresso to authenticated;

-- Modelos
drop policy if exists conteudo_modelos_prontos_select on public.conteudo_modelos_prontos;
create policy conteudo_modelos_prontos_select on public.conteudo_modelos_prontos
  for select to authenticated
  using (
    public.is_super_admin()
    or public.conteudo_pode_ver(
      publicado, vis_publico, vis_liberado, vis_pessoas,
      planos_liberados, 'modelo', id, (select auth.uid())
    )
  );

drop policy if exists conteudo_modelos_prontos_write on public.conteudo_modelos_prontos;
create policy conteudo_modelos_prontos_write on public.conteudo_modelos_prontos
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Acessos / compras: leitura se super admin ou alvo; escrita só super admin
drop policy if exists conteudo_acessos_select on public.conteudo_acessos;
create policy conteudo_acessos_select on public.conteudo_acessos
  for select to authenticated
  using (
    public.is_super_admin()
    or lawyer_id = (select auth.uid())
    or (office_id is not null and public.is_office_member(office_id))
  );

drop policy if exists conteudo_acessos_write on public.conteudo_acessos;
create policy conteudo_acessos_write on public.conteudo_acessos
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists conteudo_compras_select on public.conteudo_compras;
create policy conteudo_compras_select on public.conteudo_compras
  for select to authenticated
  using (
    public.is_super_admin()
    or lawyer_id = (select auth.uid())
    or (office_id is not null and public.is_office_member(office_id))
  );

drop policy if exists conteudo_compras_write on public.conteudo_compras;
create policy conteudo_compras_write on public.conteudo_compras
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Módulos / aulas / materiais
drop policy if exists conteudo_curso_modulos_select on public.conteudo_curso_modulos;
create policy conteudo_curso_modulos_select on public.conteudo_curso_modulos
  for select to authenticated
  using (
    public.is_super_admin()
    or public.conteudo_pode_ver(
      publicado, vis_publico, vis_liberado, vis_pessoas,
      planos_liberados, 'modulo', id, (select auth.uid())
    )
  );

drop policy if exists conteudo_curso_modulos_write on public.conteudo_curso_modulos;
create policy conteudo_curso_modulos_write on public.conteudo_curso_modulos
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists conteudo_curso_aulas_select on public.conteudo_curso_aulas;
create policy conteudo_curso_aulas_select on public.conteudo_curso_aulas
  for select to authenticated
  using (public.conteudo_pode_ver_aula(id));

drop policy if exists conteudo_curso_aulas_write on public.conteudo_curso_aulas;
create policy conteudo_curso_aulas_write on public.conteudo_curso_aulas
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists conteudo_curso_materiais_select on public.conteudo_curso_materiais;
create policy conteudo_curso_materiais_select on public.conteudo_curso_materiais
  for select to authenticated
  using (public.conteudo_pode_ver_aula(aula_id));

drop policy if exists conteudo_curso_materiais_write on public.conteudo_curso_materiais;
create policy conteudo_curso_materiais_write on public.conteudo_curso_materiais
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Progresso: só o próprio usuário
drop policy if exists conteudo_aula_progresso_select on public.conteudo_aula_progresso;
create policy conteudo_aula_progresso_select on public.conteudo_aula_progresso
  for select to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  );

drop policy if exists conteudo_aula_progresso_insert on public.conteudo_aula_progresso;
create policy conteudo_aula_progresso_insert on public.conteudo_aula_progresso
  for insert to authenticated
  with check (
    lawyer_id = (select auth.uid())
    and public.conteudo_pode_ver_aula(aula_id)
  );

drop policy if exists conteudo_aula_progresso_update on public.conteudo_aula_progresso;
create policy conteudo_aula_progresso_update on public.conteudo_aula_progresso
  for update to authenticated
  using (lawyer_id = (select auth.uid()))
  with check (lawyer_id = (select auth.uid()));

drop policy if exists conteudo_aula_progresso_delete on public.conteudo_aula_progresso;
create policy conteudo_aula_progresso_delete on public.conteudo_aula_progresso
  for delete to authenticated
  using (lawyer_id = (select auth.uid()) or public.is_super_admin());

grant execute on function public.conteudo_plano_efetivo(uuid) to authenticated;
grant execute on function public.conteudo_tem_compra(text, uuid, uuid) to authenticated;
grant execute on function public.conteudo_tem_acesso_pessoa(text, uuid, uuid) to authenticated;
grant execute on function public.conteudo_pode_ver(boolean, boolean, boolean, boolean, text[], text, uuid, uuid) to authenticated;
grant execute on function public.conteudo_pode_ver_modelo(uuid) to authenticated;
grant execute on function public.conteudo_pode_ver_modulo(uuid) to authenticated;
grant execute on function public.conteudo_pode_ver_aula(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Storage buckets (privados)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'conteudo-modelos',
  'conteudo-modelos',
  false,
  52428800,
  array[
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'application/octet-stream'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'conteudo-curso',
  'conteudo-curso',
  false,
  524288000,
  array[
    'video/mp4', 'video/webm', 'video/quicktime',
    'application/pdf',
    'image/png', 'image/jpeg', 'image/webp', 'image/gif',
    'application/octet-stream'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Storage policies: leitura se pode ver o recurso; escrita só super admin
drop policy if exists conteudo_modelos_storage_select on storage.objects;
create policy conteudo_modelos_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'conteudo-modelos'
    and (
      public.is_super_admin()
      or exists (
        select 1 from public.conteudo_modelos_prontos m
         where m.arquivo_path = name
           and public.conteudo_pode_ver_modelo(m.id)
      )
    )
  );

drop policy if exists conteudo_modelos_storage_write on storage.objects;
create policy conteudo_modelos_storage_write on storage.objects
  for all to authenticated
  using (bucket_id = 'conteudo-modelos' and public.is_super_admin())
  with check (bucket_id = 'conteudo-modelos' and public.is_super_admin());

drop policy if exists conteudo_curso_storage_select on storage.objects;
create policy conteudo_curso_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'conteudo-curso'
    and (
      public.is_super_admin()
      or exists (
        select 1 from public.conteudo_curso_aulas a
         where (a.video_path = name)
           and public.conteudo_pode_ver_aula(a.id)
      )
      or exists (
        select 1 from public.conteudo_curso_materiais mat
         where mat.arquivo_path = name
           and public.conteudo_pode_ver_aula(mat.aula_id)
      )
    )
  );

drop policy if exists conteudo_curso_storage_write on storage.objects;
create policy conteudo_curso_storage_write on storage.objects
  for all to authenticated
  using (bucket_id = 'conteudo-curso' and public.is_super_admin())
  with check (bucket_id = 'conteudo-curso' and public.is_super_admin());


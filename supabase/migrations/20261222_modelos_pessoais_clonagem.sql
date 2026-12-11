-- Marple — Modelos pessoais com clonagem exata (DOCX/PDF)
-- Idempotente e defensivo: não assume colunas (office_id, compartilhado, etc.)
-- nem funções is_office_* já existentes no schema de produção.
--
-- Ordem: create mínima → ADD COLUMN (todas) → helpers RLS → backfills
--         → constraints → indexes → RLS → storage.

-- ============================================================================
-- 1) Tabela base mínima
--    CREATE IF NOT EXISTS NÃO altera tabela já existente — por isso
--    office_id e demais colunas vêm SEMPRE via ADD COLUMN abaixo.
-- ============================================================================

create table if not exists public.modelos_pessoais (
  id uuid primary key default gen_random_uuid(),
  lawyer_id uuid not null references public.lawyers(id) on delete cascade,
  conteudo text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 2) TODAS as colunas com ADD COLUMN IF NOT EXISTS (antes de indexes/RLS)
-- ============================================================================

alter table public.modelos_pessoais add column if not exists office_id uuid;
alter table public.modelos_pessoais add column if not exists autor_id uuid references public.lawyers(id) on delete set null;
alter table public.modelos_pessoais add column if not exists nome text;
alter table public.modelos_pessoais add column if not exists titulo text;
alter table public.modelos_pessoais add column if not exists tipo text;
alter table public.modelos_pessoais add column if not exists categoria text;
alter table public.modelos_pessoais add column if not exists compartilhado boolean default false;
alter table public.modelos_pessoais add column if not exists visibilidade text;
alter table public.modelos_pessoais add column if not exists arquivo_original_path text;
alter table public.modelos_pessoais add column if not exists arquivo_original_nome text;
alter table public.modelos_pessoais add column if not exists arquivo_mime text;
alter table public.modelos_pessoais add column if not exists arquivo_template_path text;
alter table public.modelos_pessoais add column if not exists preview_original text;
alter table public.modelos_pessoais add column if not exists preview_clone text;
alter table public.modelos_pessoais add column if not exists variaveis jsonb not null default '[]'::jsonb;
alter table public.modelos_pessoais add column if not exists versao integer not null default 1;
alter table public.modelos_pessoais add column if not exists status text not null default 'rascunho';
alter table public.modelos_pessoais add column if not exists aviso_pdf boolean not null default false;
alter table public.modelos_pessoais add column if not exists conteudo text;
alter table public.modelos_pessoais add column if not exists created_at timestamptz default now();
alter table public.modelos_pessoais add column if not exists updated_at timestamptz default now();

-- ============================================================================
-- 3) Stubs seguros de is_office_member / is_office_dono
--    Só cria se a função (uuid) ainda não existir. Fallback: lawyers.office_id
--    (+ office_members se a tabela existir).
-- ============================================================================

do $$
begin
  if not exists (
    select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = 'is_office_member'
       and pg_get_function_identity_arguments(p.oid) in ('p_office_id uuid', 'uuid')
  ) then
    create function public.is_office_member(p_office_id uuid)
    returns boolean
    language plpgsql
    stable
    security definer
    set search_path = public, pg_temp
    as $fn$
    begin
      if p_office_id is null or auth.uid() is null then
        return false;
      end if;
      if to_regclass('public.office_members') is not null then
        return exists (
          select 1 from public.office_members om
           where om.office_id = p_office_id
             and om.lawyer_id = auth.uid()
        );
      end if;
      return exists (
        select 1 from public.lawyers l
         where l.id = auth.uid()
           and l.office_id = p_office_id
      );
    end;
    $fn$;
    grant execute on function public.is_office_member(uuid) to authenticated;
  end if;

  if not exists (
    select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = 'is_office_dono'
       and pg_get_function_identity_arguments(p.oid) in ('p_office_id uuid', 'uuid')
  ) then
    create function public.is_office_dono(p_office_id uuid)
    returns boolean
    language plpgsql
    stable
    security definer
    set search_path = public, pg_temp
    as $fn$
    begin
      if p_office_id is null or auth.uid() is null then
        return false;
      end if;
      if to_regclass('public.office_members') is not null then
        return exists (
          select 1 from public.office_members om
           where om.office_id = p_office_id
             and om.lawyer_id = auth.uid()
             and om.role in ('dono', 'gestor', 'owner')
        );
      end if;
      return exists (
        select 1 from public.lawyers l
         where l.id = auth.uid()
           and l.office_id = p_office_id
           and coalesce(l.office_role, '') in ('owner', 'dono')
      );
    end;
    $fn$;
    grant execute on function public.is_office_dono(uuid) to authenticated;
  end if;
end $$;

-- ============================================================================
-- 4) Normalizações e backfills
-- ============================================================================

do $$
begin
  -- nome ↔ titulo
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'modelos_pessoais' and column_name = 'nome'
  ) and exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'modelos_pessoais' and column_name = 'titulo'
  ) then
    update public.modelos_pessoais set titulo = coalesce(titulo, nome) where titulo is null and nome is not null;
    update public.modelos_pessoais set nome = coalesce(nome, titulo) where nome is null and titulo is not null;
  end if;

  -- tipo ↔ categoria
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'modelos_pessoais' and column_name = 'tipo'
  ) and exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'modelos_pessoais' and column_name = 'categoria'
  ) then
    update public.modelos_pessoais set categoria = coalesce(categoria, tipo) where categoria is null and tipo is not null;
    update public.modelos_pessoais set tipo = coalesce(tipo, categoria) where tipo is null and categoria is not null;
  end if;
end $$;

-- autor_id ← lawyer_id
update public.modelos_pessoais
   set autor_id = coalesce(autor_id, lawyer_id)
 where autor_id is null;

-- office_id ← lawyers.office_id do autor (quando ainda null)
update public.modelos_pessoais mp
   set office_id = l.office_id
  from public.lawyers l
 where mp.office_id is null
   and l.id = coalesce(mp.autor_id, mp.lawyer_id)
   and l.office_id is not null;

-- visibilidade: usa compartilhado só se a coluna existir
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'modelos_pessoais'
      and column_name = 'compartilhado'
  ) then
    execute $sql$
      update public.modelos_pessoais
         set visibilidade = case
           when coalesce(compartilhado, false) then 'escritorio'
           else 'privado'
         end
       where visibilidade is null
    $sql$;
  else
    update public.modelos_pessoais
       set visibilidade = 'privado'
     where visibilidade is null;
  end if;
end $$;

alter table public.modelos_pessoais
  alter column visibilidade set default 'privado';

update public.modelos_pessoais set visibilidade = 'privado' where visibilidade is null;

-- ============================================================================
-- 5) Constraints
-- ============================================================================

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'modelos_pessoais_visibilidade_check'
  ) then
    alter table public.modelos_pessoais
      add constraint modelos_pessoais_visibilidade_check
      check (visibilidade in ('privado', 'escritorio'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'modelos_pessoais_status_check'
  ) then
    alter table public.modelos_pessoais
      add constraint modelos_pessoais_status_check
      check (status in ('rascunho', 'aprovado', 'arquivado'));
  end if;
end $$;

-- ============================================================================
-- 6) Indexes (somente depois das colunas existirem)
-- ============================================================================

create index if not exists modelos_pessoais_lawyer_idx
  on public.modelos_pessoais (lawyer_id, updated_at desc);

create index if not exists modelos_pessoais_autor_idx
  on public.modelos_pessoais (autor_id, updated_at desc);

create index if not exists modelos_pessoais_office_vis_idx
  on public.modelos_pessoais (office_id, visibilidade)
  where visibilidade = 'escritorio';

comment on table public.modelos_pessoais is
  'Modelos pessoais do advogado. Privados por padrão; opcionalmente liberados ao escritório. Clonagem DOCX preserva formatação via template com {{variáveis}}.';

comment on column public.modelos_pessoais.visibilidade is
  'privado = só o autor; escritorio = membros do mesmo office_id (leitura + uso).';

comment on column public.modelos_pessoais.variaveis is
  'JSON array: [{ chave, rotulo, valor_exemplo, origem }] confirmado pelo advogado.';

comment on column public.modelos_pessoais.arquivo_template_path is
  'DOCX clonado com marcadores {{chave}} — base para docxtemplater.';

-- ============================================================================
-- 7) Histórico de versões
-- ============================================================================

create table if not exists public.modelos_pessoais_versoes (
  id uuid primary key default gen_random_uuid(),
  modelo_id uuid not null references public.modelos_pessoais(id) on delete cascade,
  versao integer not null,
  autor_id uuid not null references public.lawyers(id) on delete cascade,
  arquivo_template_path text,
  preview_clone text,
  variaveis jsonb not null default '[]'::jsonb,
  conteudo text,
  nota text,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'modelos_pessoais_versoes_uidx'
  ) then
    alter table public.modelos_pessoais_versoes
      add constraint modelos_pessoais_versoes_uidx unique (modelo_id, versao);
  end if;
end $$;

create index if not exists modelos_pessoais_versoes_modelo_idx
  on public.modelos_pessoais_versoes (modelo_id, versao desc);

comment on table public.modelos_pessoais_versoes is
  'Histórico de versões de modelos pessoais. Só o autor cria novas versões.';

-- ============================================================================
-- 8) updated_at automático
-- ============================================================================

create or replace function public.trg_modelos_pessoais_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists modelos_pessoais_updated_at on public.modelos_pessoais;
create trigger modelos_pessoais_updated_at
  before update on public.modelos_pessoais
  for each row
  execute function public.trg_modelos_pessoais_updated_at();

-- ============================================================================
-- 9) RLS (depois de office_id + helpers)
-- ============================================================================

alter table public.modelos_pessoais enable row level security;
alter table public.modelos_pessoais_versoes enable row level security;

grant select, insert, update, delete on public.modelos_pessoais to authenticated;
grant select, insert, update, delete on public.modelos_pessoais_versoes to authenticated;

drop policy if exists modelos_pessoais_select on public.modelos_pessoais;
create policy modelos_pessoais_select on public.modelos_pessoais
  for select to authenticated
  using (
    coalesce(autor_id, lawyer_id) = auth.uid()
    or (
      visibilidade = 'escritorio'
      and office_id is not null
      and public.is_office_member(office_id)
    )
  );

drop policy if exists modelos_pessoais_insert on public.modelos_pessoais;
create policy modelos_pessoais_insert on public.modelos_pessoais
  for insert to authenticated
  with check (
    coalesce(autor_id, lawyer_id) = auth.uid()
    and lawyer_id = auth.uid()
  );

drop policy if exists modelos_pessoais_update on public.modelos_pessoais;
create policy modelos_pessoais_update on public.modelos_pessoais
  for update to authenticated
  using (
    coalesce(autor_id, lawyer_id) = auth.uid()
    or (office_id is not null and public.is_office_dono(office_id))
  )
  with check (
    coalesce(autor_id, lawyer_id) = auth.uid()
    or (office_id is not null and public.is_office_dono(office_id))
  );

drop policy if exists modelos_pessoais_delete on public.modelos_pessoais;
create policy modelos_pessoais_delete on public.modelos_pessoais
  for delete to authenticated
  using (
    coalesce(autor_id, lawyer_id) = auth.uid()
    or (office_id is not null and public.is_office_dono(office_id))
  );

drop policy if exists modelos_pessoais_versoes_select on public.modelos_pessoais_versoes;
create policy modelos_pessoais_versoes_select on public.modelos_pessoais_versoes
  for select to authenticated
  using (
    exists (
      select 1 from public.modelos_pessoais m
      where m.id = modelo_id
        and (
          coalesce(m.autor_id, m.lawyer_id) = auth.uid()
          or (
            m.visibilidade = 'escritorio'
            and m.office_id is not null
            and public.is_office_member(m.office_id)
          )
        )
    )
  );

drop policy if exists modelos_pessoais_versoes_insert on public.modelos_pessoais_versoes;
create policy modelos_pessoais_versoes_insert on public.modelos_pessoais_versoes
  for insert to authenticated
  with check (
    autor_id = auth.uid()
    and exists (
      select 1 from public.modelos_pessoais m
      where m.id = modelo_id
        and coalesce(m.autor_id, m.lawyer_id) = auth.uid()
    )
  );

drop policy if exists modelos_pessoais_versoes_update on public.modelos_pessoais_versoes;
create policy modelos_pessoais_versoes_update on public.modelos_pessoais_versoes
  for update to authenticated
  using (autor_id = auth.uid())
  with check (autor_id = auth.uid());

drop policy if exists modelos_pessoais_versoes_delete on public.modelos_pessoais_versoes;
create policy modelos_pessoais_versoes_delete on public.modelos_pessoais_versoes
  for delete to authenticated
  using (autor_id = auth.uid());

-- ============================================================================
-- 10) Storage bucket privado
-- Path: <lawyer_id>/<modelo_id>/<arquivo>
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'modelos-pessoais',
  'modelos-pessoais',
  false,
  15728640, -- 15 MB
  array[
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'application/pdf',
    'application/octet-stream'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists modelos_pessoais_storage_select on storage.objects;
create policy modelos_pessoais_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'modelos-pessoais'
    and (
      auth.uid()::text = split_part(name, '/', 1)
      or exists (
        select 1
          from public.modelos_pessoais m
         where (
           m.arquivo_original_path = name
           or m.arquivo_template_path = name
         )
           and m.visibilidade = 'escritorio'
           and m.office_id is not null
           and public.is_office_member(m.office_id)
      )
    )
  );

drop policy if exists modelos_pessoais_storage_insert on storage.objects;
create policy modelos_pessoais_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'modelos-pessoais'
    and auth.uid()::text = split_part(name, '/', 1)
  );

drop policy if exists modelos_pessoais_storage_update on storage.objects;
create policy modelos_pessoais_storage_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'modelos-pessoais'
    and auth.uid()::text = split_part(name, '/', 1)
  )
  with check (
    bucket_id = 'modelos-pessoais'
    and auth.uid()::text = split_part(name, '/', 1)
  );

drop policy if exists modelos_pessoais_storage_delete on storage.objects;
create policy modelos_pessoais_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'modelos-pessoais'
    and auth.uid()::text = split_part(name, '/', 1)
  );

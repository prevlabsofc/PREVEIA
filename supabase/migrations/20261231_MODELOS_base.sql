-- ============================================================================
-- Marple — MODELOS-PRONTOS: Custódio + genéricos + campos documentos
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Extensão de conteudo_modelos_prontos (2 arquivos + família)
-- ---------------------------------------------------------------------------

alter table public.conteudo_modelos_prontos
  add column if not exists slug text;

alter table public.conteudo_modelos_prontos
  add column if not exists familia text;

alter table public.conteudo_modelos_prontos
  add column if not exists chave_modelo text;

alter table public.conteudo_modelos_prontos
  add column if not exists arquivo_imprimir_path text;

alter table public.conteudo_modelos_prontos
  add column if not exists arquivo_imprimir_nome text;

alter table public.conteudo_modelos_prontos
  add column if not exists arquivo_imprimir_bytes bigint;

alter table public.conteudo_modelos_prontos
  add column if not exists arquivo_template_path text;

alter table public.conteudo_modelos_prontos
  add column if not exists arquivo_template_nome text;

alter table public.conteudo_modelos_prontos
  add column if not exists arquivo_template_bytes bigint;

alter table public.conteudo_modelos_prontos
  add column if not exists office_id uuid references public.offices(id) on delete set null;

alter table public.conteudo_modelos_prontos
  add column if not exists modo_preenchimento text not null default 'campos';

alter table public.conteudo_modelos_prontos
  add column if not exists meta jsonb not null default '{}'::jsonb;

comment on column public.conteudo_modelos_prontos.slug is
  'Identificador estável (ex.: custodio-contrato-honorarios).';
comment on column public.conteudo_modelos_prontos.familia is
  'custodio | generico | proprio';
comment on column public.conteudo_modelos_prontos.chave_modelo is
  'contrato-honorarios | procuracao-adulto | procuracao-a-rogo | procuracao-menor-incapaz';
comment on column public.conteudo_modelos_prontos.arquivo_imprimir_path is
  'Path no bucket modelos-base (pasta originais/) — baixar em branco.';
comment on column public.conteudo_modelos_prontos.arquivo_template_path is
  'Path no bucket modelos-base (custodio/ ou generico/) com {{campos}}.';
comment on column public.conteudo_modelos_prontos.modo_preenchimento is
  'campos = preenche {{}}; so_imprimir = modelo próprio sem marcadores.';

-- Compat: arquivo_path continua apontando para o template (ou imprimir se só um).
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'conteudo_modelos_prontos_familia_check'
  ) then
    alter table public.conteudo_modelos_prontos
      add constraint conteudo_modelos_prontos_familia_check
      check (familia is null or familia in ('custodio', 'generico', 'proprio'));
  end if;
exception when others then null;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'conteudo_modelos_prontos_modo_check'
  ) then
    alter table public.conteudo_modelos_prontos
      add constraint conteudo_modelos_prontos_modo_check
      check (modo_preenchimento in ('campos', 'so_imprimir'));
  end if;
exception when others then null;
end $$;

create unique index if not exists conteudo_modelos_prontos_slug_uidx
  on public.conteudo_modelos_prontos (slug)
  where slug is not null;

create index if not exists conteudo_modelos_prontos_familia_idx
  on public.conteudo_modelos_prontos (familia);

create index if not exists conteudo_modelos_prontos_office_idx
  on public.conteudo_modelos_prontos (office_id);

-- ---------------------------------------------------------------------------
-- 2) Bucket privado modelos-base
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'modelos-base',
  'modelos-base',
  false,
  52428800,
  array[
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.template',
    'application/msword',
    'application/octet-stream'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Leitura: super admin OU quem pode ver o modelo cujo path bate
drop policy if exists modelos_base_storage_select on storage.objects;
create policy modelos_base_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'modelos-base'
    and (
      public.is_super_admin()
      or exists (
        select 1 from public.conteudo_modelos_prontos m
         where (
           m.arquivo_imprimir_path = name
           or m.arquivo_template_path = name
           or m.arquivo_path = name
         )
           and public.conteudo_pode_ver_modelo(m.id)
      )
    )
  );

-- Escrita: super admin (seed/service_role bypassa RLS) + dono do escritório em proprio/
drop policy if exists modelos_base_storage_write on storage.objects;
create policy modelos_base_storage_write on storage.objects
  for all to authenticated
  using (
    bucket_id = 'modelos-base'
    and (
      public.is_super_admin()
      or (
        name like 'proprio/%'
        and exists (
          select 1 from public.offices o
          where o.owner_id = auth.uid()
            and name like ('proprio/' || o.id::text || '/%')
        )
      )
    )
  )
  with check (
    bucket_id = 'modelos-base'
    and (
      public.is_super_admin()
      or (
        name like 'proprio/%'
        and exists (
          select 1 from public.offices o
          where o.owner_id = auth.uid()
            and name like ('proprio/' || o.id::text || '/%')
        )
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 3) Offices — dados para documentos (Institucional)
-- ---------------------------------------------------------------------------

alter table public.offices
  add column if not exists dados_documentos jsonb not null default '{}'::jsonb;

comment on column public.offices.dados_documentos is
  'Razão social, sócios, sedes, foro, rodapé, honorários min_*, testemunhas padrão, etc. (MODELOS-PRONTOS).';

-- ---------------------------------------------------------------------------
-- 4) Clients — campos de qualificação para modelos
-- ---------------------------------------------------------------------------

alter table public.clients
  add column if not exists data_nascimento date;

alter table public.clients
  add column if not exists estado_civil text;

alter table public.clients
  add column if not exists nacionalidade text;

alter table public.clients
  add column if not exists rg_orgao_emissor text;

alter table public.clients
  add column if not exists rg_uf text;

alter table public.clients
  add column if not exists complemento text;

alter table public.clients
  add column if not exists sabe_assinar boolean;

alter table public.clients
  add column if not exists rogado_nome text;

alter table public.clients
  add column if not exists rogado_cpf text;

alter table public.clients
  add column if not exists rogado_rg text;

alter table public.clients
  add column if not exists representante_nome text;

alter table public.clients
  add column if not exists representante_cpf text;

alter table public.clients
  add column if not exists representante_rg text;

alter table public.clients
  add column if not exists representante_estado_civil text;

alter table public.clients
  add column if not exists representante_profissao text;

alter table public.clients
  add column if not exists representante_qualidade text;

alter table public.clients
  add column if not exists curatela boolean;

comment on column public.clients.sabe_assinar is
  'false = analfabeto/não assina → procuração a rogo.';
comment on column public.clients.curatela is
  'true = sob curatela/interdição → menor/incapaz.';
comment on column public.clients.representante_qualidade is
  'pai | mae | tutor | curador';

-- Backfill data_nascimento a partir de birth_date (best-effort)
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clients' and column_name = 'birth_date'
  ) then
    update public.clients
       set data_nascimento = birth_date::date
     where data_nascimento is null
       and birth_date is not null
       and trim(birth_date::text) <> ''
       and birth_date::text ~ '^\d{4}-\d{2}-\d{2}';
  end if;
exception when others then null;
end $$;

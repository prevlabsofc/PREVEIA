-- =====================================================================
-- COPIAR E COLAR NO SUPABASE SQL EDITOR
-- Espelho de: 20261214_B_armazenamento.sql
-- NÃO rode via CLI neste fluxo — cole manualmente no Dashboard.
-- =====================================================================
-- ============================================================================
-- Marple — Armazenamento geral (F1-03 / F1-04 / T-05)
-- Contagem de espaço, lixeira 30 dias, cotas mensais por tipo de anexo.
-- Idempotente. NÃO aplica sozinho: use _COPIAR_NO_SUPABASE_20261214_B_armazenamento.sql
-- Fonte de números: lib/planos/limites.ts
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Registro de arquivos (espaço libera na lixeira; hard-delete após 30 dias)
-- ---------------------------------------------------------------------------

create table if not exists public.armazenamento_arquivos (
  id              uuid primary key default gen_random_uuid(),
  lawyer_id       uuid not null references public.lawyers(id) on delete cascade,
  office_id       uuid references public.offices(id) on delete set null,
  client_id       uuid references public.clients(id) on delete set null,
  bucket          text not null default 'conversation-attachments',
  path            text not null,
  nome            text not null,
  mime            text not null default 'application/octet-stream',
  size_bytes      bigint not null check (size_bytes >= 0),
  tipo            text not null default 'outro'
                  check (tipo in ('pdf', 'imagem', 'documento_gerado', 'outro')),
  contexto        text not null default 'ia'
                  check (contexto in (
                    'ia', 'chat', 'peticao', 'cliente', 'modelo', 'prova', 'outro'
                  )),
  deleted_at      timestamptz,
  deleted_by      uuid references public.lawyers(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (bucket, path)
);

create index if not exists armazenamento_arquivos_lawyer_idx
  on public.armazenamento_arquivos (lawyer_id, created_at desc)
  where deleted_at is null;

create index if not exists armazenamento_arquivos_office_idx
  on public.armazenamento_arquivos (office_id, created_at desc)
  where deleted_at is null and office_id is not null;

create index if not exists armazenamento_arquivos_client_idx
  on public.armazenamento_arquivos (client_id)
  where client_id is not null and deleted_at is null;

create index if not exists armazenamento_arquivos_lixeira_idx
  on public.armazenamento_arquivos (deleted_at)
  where deleted_at is not null;

create index if not exists armazenamento_arquivos_tipo_idx
  on public.armazenamento_arquivos (tipo)
  where deleted_at is null;

comment on table public.armazenamento_arquivos is
  'Arquivos da conta/escritório. deleted_at = lixeira (espaço já liberado). Cron apaga definitivo após 30 dias.';

-- updated_at
create or replace function public.trg_armazenamento_arquivos_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists armazenamento_arquivos_updated_at on public.armazenamento_arquivos;
create trigger armazenamento_arquivos_updated_at
  before update on public.armazenamento_arquivos
  for each row
  execute function public.trg_armazenamento_arquivos_updated_at();

-- ---------------------------------------------------------------------------
-- 2) Cache de uso de espaço (escopo igual à cota: user | office)
-- ---------------------------------------------------------------------------

create table if not exists public.armazenamento_uso (
  id              uuid primary key default gen_random_uuid(),
  escopo          text not null check (escopo in ('user', 'office')),
  user_id         uuid references public.lawyers(id) on delete cascade,
  office_id       uuid references public.offices(id) on delete cascade,
  bytes_usados    bigint not null default 0 check (bytes_usados >= 0),
  bytes_pdf       bigint not null default 0 check (bytes_pdf >= 0),
  bytes_imagem    bigint not null default 0 check (bytes_imagem >= 0),
  bytes_documento bigint not null default 0 check (bytes_documento >= 0),
  bytes_outro     bigint not null default 0 check (bytes_outro >= 0),
  updated_at      timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  constraint armazenamento_uso_escopo_keys_check check (
    (escopo = 'user' and user_id is not null and office_id is null)
    or (escopo = 'office' and office_id is not null and user_id is null)
  )
);

create unique index if not exists armazenamento_uso_user_unique
  on public.armazenamento_uso (user_id)
  where escopo = 'user';

create unique index if not exists armazenamento_uso_office_unique
  on public.armazenamento_uso (office_id)
  where escopo = 'office';

comment on table public.armazenamento_uso is
  'Cache de bytes usados. Espaço compartilhido só quando escopo=office (planos com equipe).';

-- ---------------------------------------------------------------------------
-- 3) Contadores mensais por tipo (PDF / imagem / páginas de leitura)
-- ---------------------------------------------------------------------------

create table if not exists public.armazenamento_cota_mensal (
  id                uuid primary key default gen_random_uuid(),
  escopo            text not null check (escopo in ('user', 'office')),
  user_id           uuid references public.lawyers(id) on delete cascade,
  office_id         uuid references public.offices(id) on delete cascade,
  periodo           text not null, -- 'YYYY-MM' UTC
  pdf_count         int not null default 0 check (pdf_count >= 0),
  imagem_count      int not null default 0 check (imagem_count >= 0),
  paginas_leitura   int not null default 0 check (paginas_leitura >= 0),
  updated_at        timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  constraint armazenamento_cota_mensal_escopo_keys_check check (
    (escopo = 'user' and user_id is not null)
    or (escopo = 'office' and office_id is not null and user_id is null)
  )
);

create unique index if not exists armazenamento_cota_mensal_user_periodo
  on public.armazenamento_cota_mensal (user_id, periodo)
  where escopo = 'user';

create unique index if not exists armazenamento_cota_mensal_office_periodo
  on public.armazenamento_cota_mensal (office_id, periodo)
  where escopo = 'office';

comment on table public.armazenamento_cota_mensal is
  'Contadores mensais: PDFs, imagens e páginas de leitura processadas.';

-- ---------------------------------------------------------------------------
-- 4) RLS
-- ---------------------------------------------------------------------------

alter table public.armazenamento_arquivos enable row level security;
alter table public.armazenamento_uso enable row level security;
alter table public.armazenamento_cota_mensal enable row level security;

grant select, insert, update, delete on public.armazenamento_arquivos to authenticated;
grant select on public.armazenamento_uso to authenticated;
grant select on public.armazenamento_cota_mensal to authenticated;

drop policy if exists armazenamento_arquivos_select on public.armazenamento_arquivos;
create policy armazenamento_arquivos_select on public.armazenamento_arquivos
  for select to authenticated
  using (
    lawyer_id = (select auth.uid())
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or public.is_super_admin()
  );

drop policy if exists armazenamento_arquivos_insert on public.armazenamento_arquivos;
create policy armazenamento_arquivos_insert on public.armazenamento_arquivos
  for insert to authenticated
  with check (
    lawyer_id = (select auth.uid())
    and (
      office_id is null
      or public.is_office_member(office_id)
    )
  );

drop policy if exists armazenamento_arquivos_update on public.armazenamento_arquivos;
create policy armazenamento_arquivos_update on public.armazenamento_arquivos
  for update to authenticated
  using (
    lawyer_id = (select auth.uid())
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or public.is_super_admin()
  )
  with check (
    lawyer_id = (select auth.uid())
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or public.is_super_admin()
  );

drop policy if exists armazenamento_arquivos_delete on public.armazenamento_arquivos;
create policy armazenamento_arquivos_delete on public.armazenamento_arquivos
  for delete to authenticated
  using (
    lawyer_id = (select auth.uid())
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or public.is_super_admin()
  );

drop policy if exists armazenamento_uso_select on public.armazenamento_uso;
create policy armazenamento_uso_select on public.armazenamento_uso
  for select to authenticated
  using (
    (escopo = 'user' and user_id = (select auth.uid()))
    or (
      escopo = 'office'
      and office_id is not null
      and public.is_office_member(office_id)
    )
    or public.is_super_admin()
  );

drop policy if exists armazenamento_cota_mensal_select on public.armazenamento_cota_mensal;
create policy armazenamento_cota_mensal_select on public.armazenamento_cota_mensal
  for select to authenticated
  using (
    (escopo = 'user' and user_id = (select auth.uid()))
    or (
      escopo = 'office'
      and office_id is not null
      and public.is_office_member(office_id)
    )
    or public.is_super_admin()
  );

-- ---------------------------------------------------------------------------
-- 5) RPC: somar bytes ativos (fonte de verdade; uso cache é derivado)
-- ---------------------------------------------------------------------------

create or replace function public.armazenamento_somar_bytes(
  p_escopo text,
  p_user_id uuid default null,
  p_office_id uuid default null
)
returns bigint
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  total bigint;
begin
  if p_escopo = 'office' and p_office_id is not null then
    select coalesce(sum(size_bytes), 0) into total
      from public.armazenamento_arquivos
     where office_id = p_office_id
       and deleted_at is null;
  elsif p_escopo = 'user' and p_user_id is not null then
    select coalesce(sum(size_bytes), 0) into total
      from public.armazenamento_arquivos
     where lawyer_id = p_user_id
       and deleted_at is null
       and (office_id is null or office_id = (
         select office_id from public.lawyers where id = p_user_id
       ));
  else
    total := 0;
  end if;
  return total;
end;
$$;

revoke all on function public.armazenamento_somar_bytes(text, uuid, uuid) from public;
grant execute on function public.armazenamento_somar_bytes(text, uuid, uuid) to authenticated;
grant execute on function public.armazenamento_somar_bytes(text, uuid, uuid) to service_role;

comment on function public.armazenamento_somar_bytes is
  'Soma size_bytes dos arquivos ativos (fora da lixeira) no escopo user|office.';

-- ---------------------------------------------------------------------------
-- 6) RPC: limpar lixeira expirada (> 30 dias) — chamada pelo cron (service role)
-- ---------------------------------------------------------------------------

create or replace function public.armazenamento_lixeira_expirada(p_limite int default 200)
returns table (
  id uuid,
  bucket text,
  path text,
  size_bytes bigint
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  return query
    select a.id, a.bucket, a.path, a.size_bytes
      from public.armazenamento_arquivos a
     where a.deleted_at is not null
       and a.deleted_at < (now() - interval '30 days')
     order by a.deleted_at asc
     limit greatest(1, least(coalesce(p_limite, 200), 1000));
end;
$$;

revoke all on function public.armazenamento_lixeira_expirada(int) from public;
grant execute on function public.armazenamento_lixeira_expirada(int) to service_role;

comment on function public.armazenamento_lixeira_expirada is
  'Lista arquivos na lixeira há mais de 30 dias para exclusão definitiva (Storage + row).';


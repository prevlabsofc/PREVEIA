-- Marple — Histórico de uso de modelos pessoais + flags de revisão visual (PDF)
-- Idempotente. NÃO aplica sozinho: use o arquivo _COPIAR_NO_SUPABASE_ correspondente.

-- ============================================================================
-- 1) Colunas extras em modelos_pessoais
-- ============================================================================

alter table public.modelos_pessoais
  add column if not exists origem_arquivo text;

alter table public.modelos_pessoais
  add column if not exists revisao_visual_confirmada boolean not null default false;

alter table public.modelos_pessoais
  add column if not exists usos_count integer not null default 0;

alter table public.modelos_pessoais
  add column if not exists pdf_escaneado boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'modelos_pessoais_origem_arquivo_check'
  ) then
    alter table public.modelos_pessoais
      add constraint modelos_pessoais_origem_arquivo_check
      check (origem_arquivo is null or origem_arquivo in ('docx', 'pdf', 'pdf_escaneado', 'outro'));
  end if;
end $$;

-- Backfill a partir de aviso_pdf / mime
update public.modelos_pessoais
   set origem_arquivo = case
     when coalesce(aviso_pdf, false) then 'pdf'
     when lower(coalesce(arquivo_mime, '')) like '%pdf%' then 'pdf'
     when lower(coalesce(arquivo_original_nome, '')) like '%.pdf' then 'pdf'
     when lower(coalesce(arquivo_original_nome, '')) like '%.docx' then 'docx'
     when lower(coalesce(arquivo_mime, '')) like '%wordprocessingml%' then 'docx'
     else coalesce(origem_arquivo, 'docx')
   end
 where origem_arquivo is null;

-- PDF ainda não confirmado visualmente
update public.modelos_pessoais
   set revisao_visual_confirmada = false
 where coalesce(aviso_pdf, false)
   and revisao_visual_confirmada is distinct from true;

comment on column public.modelos_pessoais.origem_arquivo is
  'Fonte do clone: docx (cópia fiel), pdf / pdf_escaneado (modelo novo aproximado).';

comment on column public.modelos_pessoais.revisao_visual_confirmada is
  'Para origem PDF: false até o advogado confirmar o visual. UI: “criado a partir de PDF — revise o visual”.';

comment on column public.modelos_pessoais.usos_count is
  'Contador denormalizado de gerações (espelha modelos_pessoais_usos).';

-- ============================================================================
-- 2) Histórico de uso
-- ============================================================================

create table if not exists public.modelos_pessoais_usos (
  id uuid primary key default gen_random_uuid(),
  modelo_id uuid not null references public.modelos_pessoais(id) on delete cascade,
  lawyer_id uuid not null references public.lawyers(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  document_id uuid,
  task_id uuid,
  titulo text,
  formato text not null default 'docx',
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'modelos_pessoais_usos_formato_check'
  ) then
    alter table public.modelos_pessoais_usos
      add constraint modelos_pessoais_usos_formato_check
      check (formato in ('docx', 'pdf', 'zip'));
  end if;
end $$;

create index if not exists modelos_pessoais_usos_modelo_idx
  on public.modelos_pessoais_usos (modelo_id, created_at desc);

create index if not exists modelos_pessoais_usos_lawyer_idx
  on public.modelos_pessoais_usos (lawyer_id, created_at desc);

create index if not exists modelos_pessoais_usos_client_idx
  on public.modelos_pessoais_usos (client_id)
  where client_id is not null;

comment on table public.modelos_pessoais_usos is
  'Histórico de gerações a partir de modelos pessoais (cliente, documento, tarefa).';

-- ============================================================================
-- 3) RLS
-- ============================================================================

alter table public.modelos_pessoais_usos enable row level security;

grant select, insert, update, delete on public.modelos_pessoais_usos to authenticated;

drop policy if exists modelos_pessoais_usos_select on public.modelos_pessoais_usos;
create policy modelos_pessoais_usos_select on public.modelos_pessoais_usos
  for select to authenticated
  using (
    lawyer_id = (select auth.uid())
    or exists (
      select 1 from public.modelos_pessoais m
      where m.id = modelo_id
        and (
          coalesce(m.autor_id, m.lawyer_id) = (select auth.uid())
          or (
            m.visibilidade = 'escritorio'
            and m.office_id is not null
            and public.is_office_member(m.office_id)
          )
        )
    )
  );

drop policy if exists modelos_pessoais_usos_insert on public.modelos_pessoais_usos;
create policy modelos_pessoais_usos_insert on public.modelos_pessoais_usos
  for insert to authenticated
  with check (
    lawyer_id = (select auth.uid())
    and exists (
      select 1 from public.modelos_pessoais m
      where m.id = modelo_id
        and (
          coalesce(m.autor_id, m.lawyer_id) = (select auth.uid())
          or (
            m.visibilidade = 'escritorio'
            and m.office_id is not null
            and public.is_office_member(m.office_id)
          )
        )
    )
  );

drop policy if exists modelos_pessoais_usos_delete on public.modelos_pessoais_usos;
create policy modelos_pessoais_usos_delete on public.modelos_pessoais_usos
  for delete to authenticated
  using (
    lawyer_id = (select auth.uid())
    or exists (
      select 1 from public.modelos_pessoais m
      where m.id = modelo_id
        and coalesce(m.autor_id, m.lawyer_id) = (select auth.uid())
    )
  );

-- ============================================================================
-- 4) Trigger: incrementa usos_count
-- ============================================================================

create or replace function public.trg_modelos_pessoais_usos_count()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  update public.modelos_pessoais
     set usos_count = coalesce(usos_count, 0) + 1,
         updated_at = now()
   where id = new.modelo_id;
  return new;
end;
$$;

drop trigger if exists modelos_pessoais_usos_count on public.modelos_pessoais_usos;
create trigger modelos_pessoais_usos_count
  after insert on public.modelos_pessoais_usos
  for each row
  execute function public.trg_modelos_pessoais_usos_count();

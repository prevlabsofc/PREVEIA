-- =====================================================================
-- COPIAR E COLAR NO SUPABASE SQL EDITOR
-- Espelho de: 20261221_S_faq.sql
-- NÃO rode via CLI neste fluxo — cole manualmente no Dashboard.
-- =====================================================================
-- ============================================================================
-- Marple — F4-07 / PROMPT S: FAQ do chat (respostas revisadas) + contagem de usos
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
--
-- ESCOLHA DE ÍNDICE (embedding vs textual):
-- O projeto NÃO tem extensão pgvector habilitada (sem colunas vector / sem matches
-- em migrations anteriores). Já existe padrão com pg_trgm na base jurídica.
-- Portanto: busca TEXTUAL com ranking (similarity / trigram), limiar alto no app.
-- Se no futuro o vector for habilitado, pode-se adicionar coluna embedding sem
-- quebrar esta tabela.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Tabela ia_faq
-- ---------------------------------------------------------------------------

create table if not exists public.ia_faq (
  id uuid primary key default gen_random_uuid(),
  -- Pergunta canônica (forma oficial revisada).
  pergunta_canonica text not null,
  -- Variações de enunciado que devem bater na mesma resposta.
  variacoes text[] not null default '{}',
  -- Resposta revisada por humano (Super Admin).
  resposta_revisada text not null,
  -- Fonte opcional: item da base jurídica (lei/artigo/valor etc.).
  fonte_item_id uuid references public.base_juridica_itens(id) on delete set null,
  -- Texto concatenado (canônica + variações) para ranking textual.
  texto_busca text not null default '',
  status text not null default 'rascunho',
  -- Validade explícita (além do status). Null = sem prazo.
  validade_ate date,
  revisado_em timestamptz,
  revisado_por uuid references public.lawyers(id) on delete set null,
  usos_count integer not null default 0,
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ia_faq_status_check check (
    status in ('rascunho', 'vigente', 'vencida', 'revogada')
  ),
  constraint ia_faq_usos_count_check check (usos_count >= 0)
);

comment on table public.ia_faq is
  'FAQ do chat IA (F4-07). Respostas revisadas; matching textual (pg_trgm) — sem pgvector.';
comment on column public.ia_faq.pergunta_canonica is
  'Forma oficial da pergunta.';
comment on column public.ia_faq.variacoes is
  'Enunciados alternativos que mapeiam para a mesma resposta.';
comment on column public.ia_faq.fonte_item_id is
  'Item da base jurídica que fundamenta a resposta (opcional).';
comment on column public.ia_faq.status is
  'rascunho | vigente | vencida | revogada. Só vigente entra no matching do chat.';
comment on column public.ia_faq.validade_ate is
  'Se preenchida e passada, a FAQ não é usada (mesmo com status vigente).';
comment on column public.ia_faq.texto_busca is
  'Concatenação normalizada de canônica + variações para ranking textual.';

create index if not exists ia_faq_status_idx
  on public.ia_faq (status);

create index if not exists ia_faq_revisado_em_idx
  on public.ia_faq (revisado_em);

create index if not exists ia_faq_fonte_item_idx
  on public.ia_faq (fonte_item_id);

create index if not exists ia_faq_usos_count_idx
  on public.ia_faq (usos_count desc);

-- Extensão trigram (mesmo padrão da base jurídica) para ranking textual.
do $$
begin
  create extension if not exists pg_trgm with schema extensions;
exception
  when others then
    begin
      create extension if not exists pg_trgm;
    exception
      when others then null;
    end;
end $$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_trgm') then
    execute $sql$
      create index if not exists ia_faq_texto_busca_trgm_idx
        on public.ia_faq using gin (texto_busca gin_trgm_ops)
    $sql$;
  end if;
exception
  when others then null;
end $$;

create or replace function public.trg_ia_faq_updated_at()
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

drop trigger if exists ia_faq_updated_at on public.ia_faq;
create trigger ia_faq_updated_at
  before update on public.ia_faq
  for each row
  execute function public.trg_ia_faq_updated_at();

-- Mantém texto_busca sincronizado (canônica + variações).
create or replace function public.trg_ia_faq_texto_busca()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  partes text[];
begin
  partes := array[coalesce(new.pergunta_canonica, '')];
  if new.variacoes is not null then
    partes := partes || new.variacoes;
  end if;
  new.texto_busca := lower(trim(both from regexp_replace(
    array_to_string(partes, ' '),
    '\s+',
    ' ',
    'g'
  )));
  return new;
end;
$$;

drop trigger if exists ia_faq_texto_busca on public.ia_faq;
create trigger ia_faq_texto_busca
  before insert or update of pergunta_canonica, variacoes on public.ia_faq
  for each row
  execute function public.trg_ia_faq_texto_busca();

-- ---------------------------------------------------------------------------
-- 2) RPC de busca por similaridade textual
-- ---------------------------------------------------------------------------

create or replace function public.ia_faq_buscar_similares(
  p_query text,
  p_limiar double precision default 0.55,
  p_limite integer default 5
)
returns table (
  id uuid,
  pergunta_canonica text,
  resposta_revisada text,
  fonte_item_id uuid,
  status text,
  validade_ate date,
  revisado_em timestamptz,
  usos_count integer,
  similaridade double precision
)
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
declare
  q text;
  tem_trgm boolean;
begin
  q := lower(trim(both from coalesce(p_query, '')));
  if q = '' then
    return;
  end if;

  select exists (select 1 from pg_extension where extname = 'pg_trgm') into tem_trgm;

  if tem_trgm then
    return query
    select
      f.id,
      f.pergunta_canonica,
      f.resposta_revisada,
      f.fonte_item_id,
      f.status,
      f.validade_ate,
      f.revisado_em,
      f.usos_count,
      greatest(
        similarity(f.texto_busca, q),
        similarity(lower(f.pergunta_canonica), q)
      )::double precision as similaridade
    from public.ia_faq f
    where f.status = 'vigente'
      and (f.validade_ate is null or f.validade_ate >= current_date)
      and f.revisado_em is not null
      and greatest(
        similarity(f.texto_busca, q),
        similarity(lower(f.pergunta_canonica), q)
      ) >= p_limiar
    order by similaridade desc
    limit greatest(1, least(coalesce(p_limite, 5), 20));
  else
    -- Fallback sem pg_trgm: ILIKE parcial (score binário baixo; o app aplica limiar alto).
    return query
    select
      f.id,
      f.pergunta_canonica,
      f.resposta_revisada,
      f.fonte_item_id,
      f.status,
      f.validade_ate,
      f.revisado_em,
      f.usos_count,
      0.5::double precision as similaridade
    from public.ia_faq f
    where f.status = 'vigente'
      and (f.validade_ate is null or f.validade_ate >= current_date)
      and f.revisado_em is not null
      and (
        f.texto_busca ilike '%' || q || '%'
        or lower(f.pergunta_canonica) ilike '%' || q || '%'
      )
    order by f.usos_count desc, f.updated_at desc
    limit greatest(1, least(coalesce(p_limite, 5), 20));
  end if;
end;
$$;

comment on function public.ia_faq_buscar_similares is
  'Busca FAQ vigente por similaridade textual (pg_trgm). Sem pgvector no projeto.';

grant execute on function public.ia_faq_buscar_similares(text, double precision, integer)
  to authenticated, service_role;

-- Incrementa contador de usos (economia / métricas).
create or replace function public.ia_faq_registrar_uso(p_faq_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.ia_faq
  set usos_count = usos_count + 1
  where id = p_faq_id;
end;
$$;

grant execute on function public.ia_faq_registrar_uso(uuid)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3) RLS
-- ---------------------------------------------------------------------------

alter table public.ia_faq enable row level security;

grant select on public.ia_faq to authenticated;
grant insert, update, delete on public.ia_faq to authenticated;

drop policy if exists ia_faq_select on public.ia_faq;
create policy ia_faq_select on public.ia_faq
  for select to authenticated
  using (true);

drop policy if exists ia_faq_insert on public.ia_faq;
create policy ia_faq_insert on public.ia_faq
  for insert to authenticated
  with check (public.is_super_admin());

drop policy if exists ia_faq_update on public.ia_faq;
create policy ia_faq_update on public.ia_faq
  for update to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists ia_faq_delete on public.ia_faq;
create policy ia_faq_delete on public.ia_faq
  for delete to authenticated
  using (public.is_super_admin());

-- Marple / PrevEIA — OABs múltiplas do advogado + regiões de atuação (TRFs).
-- Idempotente. Rodar no SQL Editor ou via supabase db push.

-- 1) Tabela de OABs (principal + suplementares)
create table if not exists public.lawyer_oabs (
  id uuid primary key default gen_random_uuid(),
  lawyer_id uuid not null references public.lawyers(id) on delete cascade,
  numero text not null,
  uf text not null,
  tipo text not null default 'suplementar'
    check (tipo in ('principal', 'suplementar')),
  is_principal boolean not null default false,
  created_at timestamptz not null default now()
);

comment on table public.lawyer_oabs is
  'Inscrições OAB do advogado. Apenas uma pode ser principal por lawyer_id.';

comment on column public.lawyer_oabs.tipo is
  'principal | suplementar — espelha is_principal para legibilidade.';

comment on column public.lawyer_oabs.is_principal is
  'true = OAB principal (única por advogado; sincronizada em lawyers.oab_number/oab_uf).';

create index if not exists lawyer_oabs_lawyer_id_idx
  on public.lawyer_oabs (lawyer_id);

create index if not exists lawyer_oabs_lawyer_uf_idx
  on public.lawyer_oabs (lawyer_id, uf);

-- Constraint: no máximo uma OAB principal por advogado
create unique index if not exists lawyer_oabs_one_principal_per_lawyer
  on public.lawyer_oabs (lawyer_id)
  where is_principal = true;

-- Evita duplicar o mesmo número/UF para o mesmo advogado
create unique index if not exists lawyer_oabs_lawyer_numero_uf_uidx
  on public.lawyer_oabs (lawyer_id, numero, uf);

alter table public.lawyer_oabs enable row level security;

grant select, insert, update, delete on public.lawyer_oabs to authenticated;

drop policy if exists lawyer_oabs_select on public.lawyer_oabs;
create policy lawyer_oabs_select on public.lawyer_oabs
  for select to authenticated
  using (lawyer_id = (select auth.uid()));

drop policy if exists lawyer_oabs_insert on public.lawyer_oabs;
create policy lawyer_oabs_insert on public.lawyer_oabs
  for insert to authenticated
  with check (lawyer_id = (select auth.uid()));

drop policy if exists lawyer_oabs_update on public.lawyer_oabs;
create policy lawyer_oabs_update on public.lawyer_oabs
  for update to authenticated
  using (lawyer_id = (select auth.uid()))
  with check (lawyer_id = (select auth.uid()));

drop policy if exists lawyer_oabs_delete on public.lawyer_oabs;
create policy lawyer_oabs_delete on public.lawyer_oabs
  for delete to authenticated
  using (lawyer_id = (select auth.uid()));

-- 2) Migrar OAB atual de cada advogado como principal (só se ainda não houver linha)
insert into public.lawyer_oabs (lawyer_id, numero, uf, tipo, is_principal)
select
  l.id,
  trim(l.oab_number),
  upper(trim(l.oab_uf)),
  'principal',
  true
from public.lawyers l
where coalesce(trim(l.oab_number), '') <> ''
  and coalesce(trim(l.oab_uf), '') <> ''
  and not exists (
    select 1 from public.lawyer_oabs o where o.lawyer_id = l.id
  );

-- 3) Regiões de atuação (TRFs) — opcional, não bloqueia nada
alter table public.lawyers
  add column if not exists trfs_atuacao text[] not null default '{}';

comment on column public.lawyers.trfs_atuacao is
  'TRFs onde o advogado atua (ex.: {TRF1,TRF3}). Opcional; não bloqueia geração.';

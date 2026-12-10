-- ============================================================================
-- CONSOLIDADO_20261210.sql — Marple / PrevEIA
-- SQL ÚNICO para colar no Supabase SQL Editor (idempotente).
-- NÃO substitui o histórico em supabase/migrations/; é atalho manual.
--
-- Ordem de dependência aplicada:
--   1) lawyers / cadastro (perfil pessoal + selfie bucket)
--   2) offices / office_members (institucional + remap legado)
--   3) lawyer_oabs + lawyers.trfs_atuacao
--   4) contract_fees (honorários por cliente)
--   5) (contratos/procuração) — sem migration de schema; usam public.documents
--   6) lawyers.tutorial_concluido
--
-- Fontes mescladas (nada removido de conteúdo; só união ordenada):
--   - 20261211_lawyers_perfil_pessoal.sql
--   - 20261210_offices_institucional.sql
--   - 20260310_lawyer_oabs_e_trfs_atuacao.sql
--   - 20261210_contract_fees.sql
--   - 20261210_lawyers_tutorial_concluido.sql
-- Duplicatas: nenhuma tabela/coluna repetida entre os 5 arquivos.
-- ============================================================================
-- >>> SEÇÃO 1: lawyers perfil pessoal (20261211_lawyers_perfil_pessoal.sql)

-- Perfil pessoal do advogado: endereço próprio, selfie e flag de endereço do escritório.
-- Não remove colunas legadas (trf_padrao, vara_padrao, honorarios_pct, etc.).

alter table public.lawyers
  add column if not exists whatsapp text;

alter table public.lawyers
  add column if not exists selfie_url text;

alter table public.lawyers
  add column if not exists endereco_mesmo_escritorio boolean default true;

alter table public.lawyers
  add column if not exists endereco_cep text;

alter table public.lawyers
  add column if not exists endereco_logradouro text;

alter table public.lawyers
  add column if not exists endereco_numero text;

alter table public.lawyers
  add column if not exists endereco_complemento text;

alter table public.lawyers
  add column if not exists endereco_bairro text;

alter table public.lawyers
  add column if not exists endereco_cidade text;

alter table public.lawyers
  add column if not exists endereco_uf text;

comment on column public.lawyers.selfie_url is
  'URL pública da selfie/foto de perfil do advogado (bucket selfies).';

comment on column public.lawyers.endereco_mesmo_escritorio is
  'Se true, o endereço pessoal é o do escritório (offices / cidade-estado do perfil).';

-- Bucket público para selfies (preview no perfil).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'selfies',
  'selfies',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
)
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists selfies_select on storage.objects;
create policy selfies_select on storage.objects
  for select to public using (bucket_id = 'selfies');

drop policy if exists selfies_insert on storage.objects;
create policy selfies_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'selfies'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists selfies_update on storage.objects;
create policy selfies_update on storage.objects
  for update to authenticated using (
    bucket_id = 'selfies'
    and auth.uid()::text = (storage.foldername(name))[1]
  ) with check (
    bucket_id = 'selfies'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists selfies_delete on storage.objects;
create policy selfies_delete on storage.objects
  for delete to authenticated using (
    bucket_id = 'selfies'
    and auth.uid()::text = (storage.foldername(name))[1]
  );




-- >>> SEÇÃO 2: offices / office_members (20261210_offices_institucional.sql)

-- Marple — Escritório institucional (offices + office_members)
-- Migra o modelo legado (office_id = id do dono em lawyers) para tabela própria.

-- ---------------------------------------------------------------------------
-- 1) Tabelas
-- ---------------------------------------------------------------------------
create table if not exists public.offices (
  id uuid primary key default gen_random_uuid(),
  nome text not null default '',
  cnpj text,
  oab_sociedade text,
  logo_url text,
  cep text,
  logradouro text,
  numero text,
  complemento text,
  bairro text,
  cidade text,
  uf text,
  email_intimacao text,
  email_comercial text,
  telefone text,
  created_at timestamptz not null default now(),
  owner_id uuid not null references public.lawyers(id) on delete restrict
);

create index if not exists offices_owner_id_idx on public.offices (owner_id);
create index if not exists offices_cnpj_idx on public.offices (cnpj) where cnpj is not null;

create table if not exists public.office_members (
  office_id uuid not null references public.offices(id) on delete cascade,
  lawyer_id uuid not null references public.lawyers(id) on delete cascade,
  role text not null check (role = any (array['dono'::text, 'advogado'::text])),
  created_at timestamptz not null default now(),
  primary key (office_id, lawyer_id)
);

create index if not exists office_members_lawyer_id_idx on public.office_members (lawyer_id);
create unique index if not exists office_members_one_dono_per_office_idx
  on public.office_members (office_id)
  where role = 'dono';

-- Coluna office_id em lawyers (já existe na maioria das bases).
alter table public.lawyers
  add column if not exists office_id uuid;

-- ---------------------------------------------------------------------------
-- 2) Migração de dados
--    Legado: office_id apontava para o UUID do advogado dono.
--    Novo: office_id aponta para public.offices.id.
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
  v_new_office uuid;
  v_old_owner uuid;
  v_nome text;
begin
  -- Mapa temporário: office_id legado (id do dono) → novo offices.id
  create temporary table if not exists _office_map (
    old_owner_id uuid primary key,
    new_office_id uuid not null
  ) on commit drop;

  -- Cria um escritório para cada dono / solo (office_role = owner OU office_id = id OU sem office).
  for r in
    select l.*
      from public.lawyers l
     where coalesce(l.office_role, 'owner') = 'owner'
        or l.office_id is null
        or l.office_id = l.id
     order by l.created_at nulls last, l.id
  loop
    -- Evita duplicar se o "dono" já foi coberto como owner de um grupo
    -- cujo office_id legado é outro (membro promovido). Só cria se ainda
    -- não há mapeamento para o office_id legado deste registro.
    v_old_owner := coalesce(
      case when r.office_id is not null and r.office_id <> r.id then null else r.id end,
      r.id
    );

    -- Dono real do grupo legado: se office_id = próprio id (ou null), ele é o âncora.
    if r.office_id is not null and r.office_id <> r.id and coalesce(r.office_role, '') <> 'owner' then
      continue;
    end if;

    -- Se já existe office mapeado para este dono, pula.
    if exists (select 1 from _office_map m where m.old_owner_id = r.id) then
      continue;
    end if;

    -- Se já é membro de um office novo (reexecução), pula.
    if exists (select 1 from public.office_members om where om.lawyer_id = r.id) then
      continue;
    end if;

    v_nome := nullif(trim(coalesce(r.office_name, '')), '');
    if v_nome is null then
      v_nome := nullif(trim(coalesce(r.name, '')), '');
    end if;
    if v_nome is null then
      v_nome := 'Escritório';
    end if;

    insert into public.offices (
      nome, logo_url, cep, cidade, uf,
      email_intimacao, email_comercial, telefone,
      logradouro, owner_id
    ) values (
      v_nome,
      r.logo_url,
      r.cep,
      coalesce(r.cidade, r.city),
      coalesce(r.estado, r.oab_uf),
      r.email,
      r.email,
      coalesce(r.phone, r.whatsapp),
      r.endereco,
      r.id
    )
    returning id into v_new_office;

    insert into _office_map (old_owner_id, new_office_id)
    values (r.id, v_new_office)
    on conflict (old_owner_id) do nothing;

    insert into public.office_members (office_id, lawyer_id, role)
    values (v_new_office, r.id, 'dono')
    on conflict do nothing;

    update public.lawyers
       set office_id = v_new_office,
           office_role = 'owner'
     where id = r.id;
  end loop;

  -- Membros: remapeia office_id legado → novo e cria membership.
  for r in
    select l.*
      from public.lawyers l
     where coalesce(l.office_role, '') = 'member'
        or (
          l.office_id is not null
          and l.office_id <> l.id
          and not exists (select 1 from public.office_members om where om.lawyer_id = l.id)
        )
  loop
    select m.new_office_id into v_new_office
      from _office_map m
     where m.old_owner_id = r.office_id;

    -- Fallback: se o office_id legado já for um offices.id (reexecução parcial)
    if v_new_office is null then
      select o.id into v_new_office from public.offices o where o.id = r.office_id;
    end if;

    -- Fallback: escritório do dono referenciado
    if v_new_office is null then
      select om.office_id into v_new_office
        from public.office_members om
       where om.lawyer_id = r.office_id and om.role = 'dono'
       limit 1;
    end if;

    if v_new_office is null then
      -- Cria escritório órfão a partir do membro (não deveria acontecer)
      v_nome := nullif(trim(coalesce(r.office_name, r.name, '')), '');
      if v_nome is null then v_nome := 'Escritório'; end if;
      insert into public.offices (nome, logo_url, email_intimacao, email_comercial, telefone, owner_id)
      values (v_nome, r.logo_url, r.email, r.email, coalesce(r.phone, r.whatsapp), r.id)
      returning id into v_new_office;
      insert into public.office_members (office_id, lawyer_id, role)
      values (v_new_office, r.id, 'dono')
      on conflict do nothing;
      update public.lawyers set office_id = v_new_office, office_role = 'owner' where id = r.id;
      continue;
    end if;

    insert into public.office_members (office_id, lawyer_id, role)
    values (v_new_office, r.id, 'advogado')
    on conflict do nothing;

    update public.lawyers
       set office_id = v_new_office,
           office_role = 'member'
     where id = r.id;
  end loop;

  -- Advogados sem office_id após o loop (edge): cria escritório solo.
  for r in
    select l.* from public.lawyers l
     where l.office_id is null
        or not exists (select 1 from public.offices o where o.id = l.office_id)
  loop
    if exists (select 1 from public.office_members om where om.lawyer_id = r.id) then
      select om.office_id into v_new_office
        from public.office_members om where om.lawyer_id = r.id limit 1;
      update public.lawyers set office_id = v_new_office where id = r.id;
      continue;
    end if;

    v_nome := nullif(trim(coalesce(r.office_name, r.name, '')), '');
    if v_nome is null then v_nome := 'Escritório'; end if;

    insert into public.offices (nome, logo_url, cep, cidade, uf, email_intimacao, email_comercial, telefone, logradouro, owner_id)
    values (
      v_nome, r.logo_url, r.cep, coalesce(r.cidade, r.city), coalesce(r.estado, r.oab_uf),
      r.email, r.email, coalesce(r.phone, r.whatsapp), r.endereco, r.id
    )
    returning id into v_new_office;

    insert into public.office_members (office_id, lawyer_id, role)
    values (v_new_office, r.id, 'dono')
    on conflict do nothing;

    update public.lawyers
       set office_id = v_new_office, office_role = 'owner'
     where id = r.id;
  end loop;

  -- Remapeia convites: office_id legado (dono) → novo office.
  update public.office_invites oi
     set office_id = m.new_office_id
    from _office_map m
   where oi.office_id = m.old_owner_id;

  -- Chat interno (office_id era texto com UUID do dono).
  if to_regclass('public.chat_escritorio') is not null then
    begin
      update public.chat_escritorio c
         set office_id = m.new_office_id::text
        from _office_map m
       where c.office_id = m.old_owner_id::text;
    exception when others then
      raise notice 'chat_escritorio remap: %', SQLERRM;
    end;
  end if;
end $$;

-- FK lawyers.office_id → offices (após dados consistentes)
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'lawyers_office_id_fkey'
       and conrelid = 'public.lawyers'::regclass
  ) then
    alter table public.lawyers
      add constraint lawyers_office_id_fkey
      foreign key (office_id) references public.offices(id) on delete set null;
  end if;
end $$;

-- FK office_invites → offices (se ainda não houver)
do $$
begin
  if to_regclass('public.office_invites') is not null
     and not exists (
       select 1 from pg_constraint
        where conname = 'office_invites_office_id_fkey'
          and conrelid = 'public.office_invites'::regclass
     ) then
    -- Remove convites órfãos que não apontam para offices válidos
    delete from public.office_invites oi
     where not exists (select 1 from public.offices o where o.id = oi.office_id);

    alter table public.office_invites
      add constraint office_invites_office_id_fkey
      foreign key (office_id) references public.offices(id) on delete cascade;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3) Funções SECURITY DEFINER (evitam recursão RLS em office_members)
-- ---------------------------------------------------------------------------
create or replace function public.is_office_member(p_office_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.office_members om
     where om.office_id = p_office_id
       and om.lawyer_id = auth.uid()
  );
$$;

create or replace function public.is_office_dono(p_office_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.office_members om
     where om.office_id = p_office_id
       and om.lawyer_id = auth.uid()
       and om.role = 'dono'
  );
$$;

create or replace function public.meu_office_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select om.role
    from public.office_members om
    join public.lawyers l on l.id = auth.uid() and l.office_id = om.office_id
   where om.lawyer_id = auth.uid()
   limit 1;
$$;

-- current_office_id continua lendo lawyers.office_id (agora UUID de offices)
create or replace function public.current_office_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select office_id from public.lawyers where id = auth.uid()
$$;

revoke all on function public.is_office_member(uuid) from public, anon;
revoke all on function public.is_office_dono(uuid) from public, anon;
revoke all on function public.meu_office_role() from public, anon;
revoke all on function public.current_office_id() from public, anon;

grant execute on function public.is_office_member(uuid) to authenticated;
grant execute on function public.is_office_dono(uuid) to authenticated;
grant execute on function public.meu_office_role() to authenticated;
grant execute on function public.current_office_id() to authenticated;

-- ---------------------------------------------------------------------------
-- 4) RLS
-- ---------------------------------------------------------------------------
alter table public.offices enable row level security;
alter table public.office_members enable row level security;

drop policy if exists offices_select on public.offices;
create policy offices_select on public.offices
  for select to authenticated
  using (public.is_office_member(id));

drop policy if exists offices_insert on public.offices;
create policy offices_insert on public.offices
  for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists offices_update on public.offices;
create policy offices_update on public.offices
  for update to authenticated
  using (public.is_office_dono(id))
  with check (public.is_office_dono(id));

drop policy if exists offices_delete on public.offices;
create policy offices_delete on public.offices
  for delete to authenticated
  using (public.is_office_dono(id));

-- office_members: NÃO consultar office_members diretamente na policy
-- (usar só as funções SECURITY DEFINER acima).
drop policy if exists office_members_select on public.office_members;
create policy office_members_select on public.office_members
  for select to authenticated
  using (public.is_office_member(office_id));

drop policy if exists office_members_insert on public.office_members;
create policy office_members_insert on public.office_members
  for insert to authenticated
  with check (
    lawyer_id = auth.uid()
    or public.is_office_dono(office_id)
  );

drop policy if exists office_members_update on public.office_members;
create policy office_members_update on public.office_members
  for update to authenticated
  using (public.is_office_dono(office_id))
  with check (public.is_office_dono(office_id));

drop policy if exists office_members_delete on public.office_members;
create policy office_members_delete on public.office_members
  for delete to authenticated
  using (
    public.is_office_dono(office_id)
    or lawyer_id = auth.uid()
  );

grant select, insert, update, delete on public.offices to authenticated;
grant select, insert, update, delete on public.office_members to authenticated;




-- >>> SEÇÃO 3: lawyer_oabs + trfs_atuacao (20260310_lawyer_oabs_e_trfs_atuacao.sql)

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




-- >>> SEÇÃO 4: contract_fees (20261210_contract_fees.sql)

-- Marple / PrevEIA — Honorários por cliente/contrato
-- Saem do cadastro do advogado (lawyers.honorarios_pct / fee_percent permanecem
-- como colunas legadas, sem escrita nova na UI) e passam a viver em contract_fees.

create table if not exists public.contract_fees (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  -- Opcional: vínculo a um documento/contrato gerado (próximas tarefas).
  contract_id uuid references public.documents(id) on delete set null,
  etapa text not null,
  tipo text,
  valor numeric,
  descricao text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contract_fees_etapa_check
    check (etapa in ('inicial', 'intermediario', 'final')),
  constraint contract_fees_tipo_check
    check (tipo is null or tipo in ('percentual', 'fixo'))
);

comment on table public.contract_fees is
  'Honorários iniciais/intermediários/finais por cliente (e opcionalmente por contrato gerado).';
comment on column public.contract_fees.etapa is
  'inicial | intermediario | final';
comment on column public.contract_fees.tipo is
  'percentual | fixo (nullable quando o bloco ainda não foi preenchido)';
comment on column public.contract_fees.valor is
  'Percentual (ex.: 30) ou valor fixo em reais (ex.: 1500.00), conforme tipo';
comment on column public.contract_fees.descricao is
  'Condição/descrição (ex.: sobre atrasados, na assinatura, êxito)';

-- Uma linha por etapa no nível do cliente (contract_id nulo).
-- Quando houver contrato gerado, permite uma linha por etapa por contrato.
create unique index if not exists contract_fees_client_etapa_sem_contrato_uidx
  on public.contract_fees (client_id, etapa)
  where contract_id is null;

create unique index if not exists contract_fees_contract_etapa_uidx
  on public.contract_fees (contract_id, etapa)
  where contract_id is not null;

create index if not exists contract_fees_client_id_idx
  on public.contract_fees (client_id);

create index if not exists contract_fees_contract_id_idx
  on public.contract_fees (contract_id)
  where contract_id is not null;

alter table public.contract_fees enable row level security;

grant select, insert, update, delete on public.contract_fees to authenticated;

-- SELECT: dono do cliente ou membro do mesmo escritório.
drop policy if exists contract_fees_select on public.contract_fees;
create policy contract_fees_select on public.contract_fees
  for select to authenticated
  using (
    exists (
      select 1
        from public.clients c
        join public.lawyers dono on dono.id = c.lawyer_id
        join public.lawyers eu on eu.id = auth.uid()
       where c.id = contract_fees.client_id
         and (
           c.lawyer_id = auth.uid()
           or (
             dono.office_id is not null
             and eu.office_id is not null
             and dono.office_id = eu.office_id
           )
         )
    )
  );

drop policy if exists contract_fees_insert on public.contract_fees;
create policy contract_fees_insert on public.contract_fees
  for insert to authenticated
  with check (
    exists (
      select 1
        from public.clients c
        join public.lawyers dono on dono.id = c.lawyer_id
        join public.lawyers eu on eu.id = auth.uid()
       where c.id = contract_fees.client_id
         and (
           c.lawyer_id = auth.uid()
           or (
             dono.office_id is not null
             and eu.office_id is not null
             and dono.office_id = eu.office_id
           )
         )
    )
  );

drop policy if exists contract_fees_update on public.contract_fees;
create policy contract_fees_update on public.contract_fees
  for update to authenticated
  using (
    exists (
      select 1
        from public.clients c
        join public.lawyers dono on dono.id = c.lawyer_id
        join public.lawyers eu on eu.id = auth.uid()
       where c.id = contract_fees.client_id
         and (
           c.lawyer_id = auth.uid()
           or (
             dono.office_id is not null
             and eu.office_id is not null
             and dono.office_id = eu.office_id
           )
         )
    )
  )
  with check (
    exists (
      select 1
        from public.clients c
        join public.lawyers dono on dono.id = c.lawyer_id
        join public.lawyers eu on eu.id = auth.uid()
       where c.id = contract_fees.client_id
         and (
           c.lawyer_id = auth.uid()
           or (
             dono.office_id is not null
             and eu.office_id is not null
             and dono.office_id = eu.office_id
           )
         )
    )
  );

drop policy if exists contract_fees_delete on public.contract_fees;
create policy contract_fees_delete on public.contract_fees
  for delete to authenticated
  using (
    exists (
      select 1
        from public.clients c
        join public.lawyers dono on dono.id = c.lawyer_id
        join public.lawyers eu on eu.id = auth.uid()
       where c.id = contract_fees.client_id
         and (
           c.lawyer_id = auth.uid()
           or (
             dono.office_id is not null
             and eu.office_id is not null
             and dono.office_id = eu.office_id
           )
         )
    )
  );




-- >>> SEÇÃO 5: tutorial_concluido (20261210_lawyers_tutorial_concluido.sql)

-- Tutorial guiado de primeiro acesso (Marple)
alter table public.lawyers
  add column if not exists tutorial_concluido boolean not null default false;

comment on column public.lawyers.tutorial_concluido is
  'True quando o usuário concluiu ou pulou o tour guiado do dashboard.';




-- FIM CONSOLIDADO_20261210.sql

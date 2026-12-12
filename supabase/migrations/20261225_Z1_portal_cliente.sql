-- ============================================================================
-- Marple — PROMPT Z1: Portal do Cliente (segurado)
-- Link seguro por token hasheado, checklist, etapas, recados, uploads,
-- aceite LGPD e log de acessos. Idempotente.
-- NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0) Pré-requisito: clients.assigned_lawyer_id
--    (20260727_clients_crm… pode não ter rodado em produção)
-- ---------------------------------------------------------------------------

alter table public.clients
  add column if not exists assigned_lawyer_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.clients'::regclass
      and conname = 'clients_assigned_lawyer_id_fkey'
  ) then
    alter table public.clients
      add constraint clients_assigned_lawyer_id_fkey
      foreign key (assigned_lawyer_id) references public.lawyers(id) on delete set null;
  end if;
end
$$;

create index if not exists clients_assigned_lawyer_idx
  on public.clients (assigned_lawyer_id);

-- ---------------------------------------------------------------------------
-- 1) Links públicos do portal (token só em hash)
-- ---------------------------------------------------------------------------

create table if not exists public.portal_cliente_links (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  office_id uuid references public.offices(id) on delete set null,
  token_hash text not null,
  status text not null default 'ativo'
    check (status in ('ativo', 'revogado', 'expirado')),
  expires_at timestamptz not null,
  created_by uuid references public.lawyers(id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  identity_confirmed_at timestamptz,
  identity_method text
    check (identity_method is null or identity_method in ('cpf4', 'birth_date')),
  lgpd_aceito_em timestamptz,
  lgpd_aceito_ip text,
  lgpd_versao text,
  snapshot jsonb not null default '{}'::jsonb
);

comment on table public.portal_cliente_links is
  'Links públicos do portal do cliente. Token plaintext nunca é persistido — só SHA-256 hex.';

comment on column public.portal_cliente_links.token_hash is
  'SHA-256 hex do token aleatório (32 bytes). Lookup público só via API + service role.';

comment on column public.portal_cliente_links.snapshot is
  'Dados públicos curados (nome, escritório, logo) no momento da geração.';

create unique index if not exists portal_cliente_links_token_hash_uidx
  on public.portal_cliente_links (token_hash);

create index if not exists portal_cliente_links_client_idx
  on public.portal_cliente_links (client_id, created_at desc);

create index if not exists portal_cliente_links_office_idx
  on public.portal_cliente_links (office_id, created_at desc)
  where office_id is not null;

create index if not exists portal_cliente_links_ativos_idx
  on public.portal_cliente_links (status, expires_at)
  where status = 'ativo';

alter table public.portal_cliente_links enable row level security;

grant select, insert, update on public.portal_cliente_links to authenticated;
grant select, insert, update, delete on public.portal_cliente_links to service_role;

drop policy if exists portal_cliente_links_select on public.portal_cliente_links;
create policy portal_cliente_links_select on public.portal_cliente_links
  for select to authenticated
  using (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or exists (
      select 1 from public.clients c
      where c.id = portal_cliente_links.client_id
        and (
          c.lawyer_id = (select auth.uid())
          or c.assigned_lawyer_id = (select auth.uid())
        )
    )
  );

drop policy if exists portal_cliente_links_insert on public.portal_cliente_links;
create policy portal_cliente_links_insert on public.portal_cliente_links
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (
      public.is_super_admin()
      or (
        office_id is not null
        and public.is_office_member(office_id)
      )
      or exists (
        select 1 from public.clients c
        where c.id = portal_cliente_links.client_id
          and (
            c.lawyer_id = (select auth.uid())
            or c.assigned_lawyer_id = (select auth.uid())
          )
      )
    )
  );

drop policy if exists portal_cliente_links_update on public.portal_cliente_links;
create policy portal_cliente_links_update on public.portal_cliente_links
  for update to authenticated
  using (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or exists (
      select 1 from public.clients c
      where c.id = portal_cliente_links.client_id
        and (
          c.lawyer_id = (select auth.uid())
          or c.assigned_lawyer_id = (select auth.uid())
        )
    )
  )
  with check (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or exists (
      select 1 from public.clients c
      where c.id = portal_cliente_links.client_id
        and (
          c.lawyer_id = (select auth.uid())
          or c.assigned_lawyer_id = (select auth.uid())
        )
    )
  );

-- Sem DELETE autenticado: revogação = status 'revogado'.

-- ---------------------------------------------------------------------------
-- 2) Log de acessos ao portal
-- ---------------------------------------------------------------------------

create table if not exists public.portal_cliente_acessos (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.portal_cliente_links(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  office_id uuid references public.offices(id) on delete set null,
  acao text not null default 'abrir'
    check (acao in (
      'abrir',
      'identidade_ok',
      'identidade_falha',
      'lgpd_aceite',
      'upload',
      'arquivo_url',
      'revogado'
    )),
  ip text,
  user_agent text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

comment on table public.portal_cliente_acessos is
  'Auditoria de acessos e ações no portal do cliente (LGPD).';

create index if not exists portal_cliente_acessos_link_idx
  on public.portal_cliente_acessos (link_id, created_at desc);

create index if not exists portal_cliente_acessos_client_idx
  on public.portal_cliente_acessos (client_id, created_at desc);

alter table public.portal_cliente_acessos enable row level security;

grant select, insert on public.portal_cliente_acessos to authenticated;
grant select, insert, update, delete on public.portal_cliente_acessos to service_role;

drop policy if exists portal_cliente_acessos_select on public.portal_cliente_acessos;
create policy portal_cliente_acessos_select on public.portal_cliente_acessos
  for select to authenticated
  using (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or exists (
      select 1 from public.clients c
      where c.id = portal_cliente_acessos.client_id
        and (
          c.lawyer_id = (select auth.uid())
          or c.assigned_lawyer_id = (select auth.uid())
        )
    )
  );

drop policy if exists portal_cliente_acessos_insert on public.portal_cliente_acessos;
create policy portal_cliente_acessos_insert on public.portal_cliente_acessos
  for insert to authenticated
  with check (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 3) Checklist de documentos (editável pelo escritório)
-- ---------------------------------------------------------------------------

create table if not exists public.portal_checklist_itens (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  office_id uuid references public.offices(id) on delete set null,
  titulo text not null,
  descricao text,
  ordem int not null default 0,
  obrigatorio boolean not null default true,
  status text not null default 'pendente'
    check (status in ('pendente', 'enviado', 'aprovado')),
  created_by uuid references public.lawyers(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.portal_checklist_itens is
  'Itens de documentos solicitados ao cliente no portal (editáveis pelo escritório).';

create index if not exists portal_checklist_itens_client_idx
  on public.portal_checklist_itens (client_id, ordem, created_at);

alter table public.portal_checklist_itens enable row level security;

grant select, insert, update, delete on public.portal_checklist_itens to authenticated;
grant select, insert, update, delete on public.portal_checklist_itens to service_role;

drop policy if exists portal_checklist_itens_select on public.portal_checklist_itens;
create policy portal_checklist_itens_select on public.portal_checklist_itens
  for select to authenticated
  using (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or exists (
      select 1 from public.clients c
      where c.id = portal_checklist_itens.client_id
        and (
          c.lawyer_id = (select auth.uid())
          or c.assigned_lawyer_id = (select auth.uid())
        )
    )
  );

drop policy if exists portal_checklist_itens_insert on public.portal_checklist_itens;
create policy portal_checklist_itens_insert on public.portal_checklist_itens
  for insert to authenticated
  with check (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or exists (
      select 1 from public.clients c
      where c.id = portal_checklist_itens.client_id
        and (
          c.lawyer_id = (select auth.uid())
          or c.assigned_lawyer_id = (select auth.uid())
        )
    )
  );

drop policy if exists portal_checklist_itens_update on public.portal_checklist_itens;
create policy portal_checklist_itens_update on public.portal_checklist_itens
  for update to authenticated
  using (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or exists (
      select 1 from public.clients c
      where c.id = portal_checklist_itens.client_id
        and (
          c.lawyer_id = (select auth.uid())
          or c.assigned_lawyer_id = (select auth.uid())
        )
    )
  )
  with check (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or exists (
      select 1 from public.clients c
      where c.id = portal_checklist_itens.client_id
        and (
          c.lawyer_id = (select auth.uid())
          or c.assigned_lawyer_id = (select auth.uid())
        )
    )
  );

drop policy if exists portal_checklist_itens_delete on public.portal_checklist_itens;
create policy portal_checklist_itens_delete on public.portal_checklist_itens
  for delete to authenticated
  using (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or exists (
      select 1 from public.clients c
      where c.id = portal_checklist_itens.client_id
        and (
          c.lawyer_id = (select auth.uid())
          or c.assigned_lawyer_id = (select auth.uid())
        )
    )
  );

-- ---------------------------------------------------------------------------
-- 4) Uploads do cliente via portal
-- ---------------------------------------------------------------------------

create table if not exists public.portal_uploads (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  office_id uuid references public.offices(id) on delete set null,
  link_id uuid references public.portal_cliente_links(id) on delete set null,
  checklist_item_id uuid references public.portal_checklist_itens(id) on delete set null,
  armazenamento_arquivo_id uuid,
  document_id uuid,
  bucket text not null default 'conversation-attachments',
  path text not null,
  nome text not null,
  mime text,
  size_bytes bigint not null default 0,
  created_at timestamptz not null default now()
);

comment on table public.portal_uploads is
  'Arquivos enviados pelo cliente no portal; contam no armazenamento do escritório.';

create index if not exists portal_uploads_client_idx
  on public.portal_uploads (client_id, created_at desc);

create index if not exists portal_uploads_checklist_idx
  on public.portal_uploads (checklist_item_id, created_at desc)
  where checklist_item_id is not null;

alter table public.portal_uploads enable row level security;

grant select, insert, update, delete on public.portal_uploads to authenticated;
grant select, insert, update, delete on public.portal_uploads to service_role;

drop policy if exists portal_uploads_select on public.portal_uploads;
create policy portal_uploads_select on public.portal_uploads
  for select to authenticated
  using (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or exists (
      select 1 from public.clients c
      where c.id = portal_uploads.client_id
        and (
          c.lawyer_id = (select auth.uid())
          or c.assigned_lawyer_id = (select auth.uid())
        )
    )
  );

-- Insert autenticado (escritório); uploads do cliente vão via service_role na API.
drop policy if exists portal_uploads_insert on public.portal_uploads;
create policy portal_uploads_insert on public.portal_uploads
  for insert to authenticated
  with check (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
  );

drop policy if exists portal_uploads_update on public.portal_uploads;
create policy portal_uploads_update on public.portal_uploads
  for update to authenticated
  using (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
  )
  with check (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
  );

drop policy if exists portal_uploads_delete on public.portal_uploads;
create policy portal_uploads_delete on public.portal_uploads
  for delete to authenticated
  using (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 5) Etapas do andamento do caso
-- ---------------------------------------------------------------------------

create table if not exists public.portal_etapas (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  office_id uuid references public.offices(id) on delete set null,
  chave text not null,
  titulo text not null,
  ordem int not null default 0,
  status text not null default 'pendente'
    check (status in ('pendente', 'atual', 'concluida')),
  updated_by uuid references public.lawyers(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, chave)
);

comment on table public.portal_etapas is
  'Andamento do caso em etapas simples visíveis no portal do cliente.';

create index if not exists portal_etapas_client_idx
  on public.portal_etapas (client_id, ordem);

alter table public.portal_etapas enable row level security;

grant select, insert, update, delete on public.portal_etapas to authenticated;
grant select, insert, update, delete on public.portal_etapas to service_role;

drop policy if exists portal_etapas_select on public.portal_etapas;
create policy portal_etapas_select on public.portal_etapas
  for select to authenticated
  using (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or exists (
      select 1 from public.clients c
      where c.id = portal_etapas.client_id
        and (
          c.lawyer_id = (select auth.uid())
          or c.assigned_lawyer_id = (select auth.uid())
        )
    )
  );

drop policy if exists portal_etapas_insert on public.portal_etapas;
create policy portal_etapas_insert on public.portal_etapas
  for insert to authenticated
  with check (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or exists (
      select 1 from public.clients c
      where c.id = portal_etapas.client_id
        and (
          c.lawyer_id = (select auth.uid())
          or c.assigned_lawyer_id = (select auth.uid())
        )
    )
  );

drop policy if exists portal_etapas_update on public.portal_etapas;
create policy portal_etapas_update on public.portal_etapas
  for update to authenticated
  using (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or exists (
      select 1 from public.clients c
      where c.id = portal_etapas.client_id
        and (
          c.lawyer_id = (select auth.uid())
          or c.assigned_lawyer_id = (select auth.uid())
        )
    )
  )
  with check (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or exists (
      select 1 from public.clients c
      where c.id = portal_etapas.client_id
        and (
          c.lawyer_id = (select auth.uid())
          or c.assigned_lawyer_id = (select auth.uid())
        )
    )
  );

drop policy if exists portal_etapas_delete on public.portal_etapas;
create policy portal_etapas_delete on public.portal_etapas
  for delete to authenticated
  using (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 6) Recados curtos do escritório para o cliente
-- ---------------------------------------------------------------------------

create table if not exists public.portal_recados (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  office_id uuid references public.offices(id) on delete set null,
  texto text not null,
  created_by uuid references public.lawyers(id) on delete set null,
  created_at timestamptz not null default now(),
  lido_em timestamptz
);

comment on table public.portal_recados is
  'Recados curtos do escritório exibidos no portal do cliente.';

create index if not exists portal_recados_client_idx
  on public.portal_recados (client_id, created_at desc);

alter table public.portal_recados enable row level security;

grant select, insert, update, delete on public.portal_recados to authenticated;
grant select, insert, update, delete on public.portal_recados to service_role;

drop policy if exists portal_recados_select on public.portal_recados;
create policy portal_recados_select on public.portal_recados
  for select to authenticated
  using (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or exists (
      select 1 from public.clients c
      where c.id = portal_recados.client_id
        and (
          c.lawyer_id = (select auth.uid())
          or c.assigned_lawyer_id = (select auth.uid())
        )
    )
  );

drop policy if exists portal_recados_insert on public.portal_recados;
create policy portal_recados_insert on public.portal_recados
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (
      public.is_super_admin()
      or (
        office_id is not null
        and public.is_office_member(office_id)
      )
      or exists (
        select 1 from public.clients c
        where c.id = portal_recados.client_id
          and (
            c.lawyer_id = (select auth.uid())
            or c.assigned_lawyer_id = (select auth.uid())
          )
      )
    )
  );

drop policy if exists portal_recados_update on public.portal_recados;
create policy portal_recados_update on public.portal_recados
  for update to authenticated
  using (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
  )
  with check (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
  );

drop policy if exists portal_recados_delete on public.portal_recados;
create policy portal_recados_delete on public.portal_recados
  for delete to authenticated
  using (
    public.is_super_admin()
    or (
      office_id is not null
      and public.is_office_member(office_id)
    )
    or created_by = (select auth.uid())
  );

-- Notificações de upload do portal usam type='info' (já na constraint existente),
-- para não conflitar com migrations paralelas de intimações/WhatsApp.

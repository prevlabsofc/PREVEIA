-- =============================================================================
-- Objetos REALMENTE faltantes (após limpar falsos positivos da verificação).
-- Idempotente: create/add if not exists; policies só se a tabela é nova e a
-- policy ainda não existe; função só se não existir (sem create or replace).
-- NÃO roda sozinho: use _COPIAR_NO_SUPABASE_20270362_objetos_faltantes_codigo.sql
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Helper local: criar policy apenas se ainda não existir (sem DROP).
-- ---------------------------------------------------------------------------
-- (usado inline via DO blocks abaixo)

-- ###########################################################################
-- TABELAS NOVAS
-- ###########################################################################

-- ---------------------------------------------------------------------------
-- Fonte: 20260727_aprovacoes_cliente.sql
-- Aceite formal do cliente (link público de revisão antes do protocolo).
-- ---------------------------------------------------------------------------
create table if not exists public.aprovacoes_cliente (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  token_hash text not null,
  status text not null default 'pendente'
    check (status in ('pendente', 'aceito', 'recusado', 'expirado', 'revogado')),
  snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  accepted_at timestamptz,
  accepted_ip text,
  accepted_ua text,
  declined_at timestamptz,
  revoked_at timestamptz,
  created_by uuid references public.lawyers(id) on delete set null
);

comment on table public.aprovacoes_cliente is
  'Links públicos de revisão/aceite do caso. Token só existe hasheado; leitura pública via API server-side.';

create unique index if not exists aprovacoes_cliente_token_hash_uidx
  on public.aprovacoes_cliente (token_hash);

create index if not exists aprovacoes_cliente_client_id_idx
  on public.aprovacoes_cliente (client_id, created_at desc);

create index if not exists aprovacoes_cliente_status_idx
  on public.aprovacoes_cliente (status)
  where status = 'pendente';

alter table public.aprovacoes_cliente enable row level security;

do $p$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'aprovacoes_cliente' and policyname = 'aprovacoes_cliente_select'
  ) then
    create policy aprovacoes_cliente_select on public.aprovacoes_cliente
      for select to authenticated
      using (
        exists (
          select 1 from public.clients c
          where c.id = aprovacoes_cliente.client_id
            and c.lawyer_id = auth.uid()
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'aprovacoes_cliente' and policyname = 'aprovacoes_cliente_insert'
  ) then
    create policy aprovacoes_cliente_insert on public.aprovacoes_cliente
      for insert to authenticated
      with check (
        created_by = auth.uid()
        and exists (
          select 1 from public.clients c
          where c.id = aprovacoes_cliente.client_id
            and c.lawyer_id = auth.uid()
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'aprovacoes_cliente' and policyname = 'aprovacoes_cliente_update'
  ) then
    create policy aprovacoes_cliente_update on public.aprovacoes_cliente
      for update to authenticated
      using (
        exists (
          select 1 from public.clients c
          where c.id = aprovacoes_cliente.client_id
            and c.lawyer_id = auth.uid()
        )
      )
      with check (
        exists (
          select 1 from public.clients c
          where c.id = aprovacoes_cliente.client_id
            and c.lawyer_id = auth.uid()
        )
      );
  end if;
end
$p$;

-- ---------------------------------------------------------------------------
-- Fonte: 20270349_base_juridica_carga_parametros.sql
-- Parâmetros numéricos da base jurídica (cálculos previdenciários).
-- ---------------------------------------------------------------------------
create table if not exists public.base_juridica_parametros (
  id uuid primary key default gen_random_uuid(),
  item_id uuid references public.base_juridica_itens(id) on delete set null,
  chave text not null,
  beneficio text,
  sexo text,
  valor_numerico numeric not null,
  unidade text,
  vigencia_inicio date,
  vigencia_fim date,
  filiado_de date,
  filiado_ate date,
  ano_requisitos int,
  vigencia_vazia_motivo text,
  status text not null default 'rascunho',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint base_juridica_parametros_sexo_check check (
    sexo is null or sexo in ('M', 'F')
  ),
  constraint base_juridica_parametros_unidade_check check (
    unidade is null or unidade in (
      'anos', 'meses', 'contribuicoes', 'dias', 'BRL', 'percentual'
    )
  )
);

comment on table public.base_juridica_parametros is
  'Parâmetros numéricos estruturados da base jurídica. Cálculos leem daqui — nunca extrair número de ementa.';

create unique index if not exists base_juridica_parametros_chave_sexo_vig_uidx
  on public.base_juridica_parametros (
    chave,
    (coalesce(sexo, '')),
    (coalesce(vigencia_inicio, '0001-01-01'::date))
  );

create index if not exists base_juridica_parametros_chave_idx
  on public.base_juridica_parametros (chave);

create index if not exists base_juridica_parametros_vigencia_idx
  on public.base_juridica_parametros (vigencia_inicio, vigencia_fim);

do $fn$
begin
  if not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'trg_base_juridica_parametros_updated_at'
  ) then
    execute $c$
      create function public.trg_base_juridica_parametros_updated_at()
      returns trigger
      language plpgsql
      security invoker
      set search_path = public, pg_temp
      as $body$
      begin
        new.updated_at := now();
        return new;
      end;
      $body$;
    $c$;
  end if;
end
$fn$;

do $trg$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'base_juridica_parametros_updated_at'
      and not tgisinternal
  ) then
    create trigger base_juridica_parametros_updated_at
      before update on public.base_juridica_parametros
      for each row
      execute function public.trg_base_juridica_parametros_updated_at();
  end if;
end
$trg$;

alter table public.base_juridica_parametros enable row level security;
grant select, insert, update, delete on public.base_juridica_parametros to authenticated;

do $p$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'base_juridica_parametros'
      and policyname = 'base_juridica_parametros_select'
  ) then
    create policy base_juridica_parametros_select on public.base_juridica_parametros
      for select to authenticated using (true);
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'base_juridica_parametros'
      and policyname = 'base_juridica_parametros_insert'
  ) then
    create policy base_juridica_parametros_insert on public.base_juridica_parametros
      for insert to authenticated with check (public.is_super_admin());
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'base_juridica_parametros'
      and policyname = 'base_juridica_parametros_update'
  ) then
    create policy base_juridica_parametros_update on public.base_juridica_parametros
      for update to authenticated
      using (public.is_super_admin())
      with check (public.is_super_admin());
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'base_juridica_parametros'
      and policyname = 'base_juridica_parametros_delete'
  ) then
    create policy base_juridica_parametros_delete on public.base_juridica_parametros
      for delete to authenticated using (public.is_super_admin());
  end if;
end
$p$;

-- ---------------------------------------------------------------------------
-- Fonte: 20270111_document_avaliacoes.sql
-- Histórico de avaliações de peça (Avaliar / Juiz / INSS).
-- ---------------------------------------------------------------------------
create table if not exists public.document_avaliacoes (
  id uuid primary key default gen_random_uuid(),
  document_id uuid references public.documents(id) on delete cascade,
  lawyer_id uuid not null references public.lawyers(id) on delete cascade,
  office_id uuid,
  modo text not null default 'avaliar'
    check (modo in ('avaliar', 'juiz', 'inss')),
  nota_geral numeric(3,1) not null default 0
    check (nota_geral >= 0 and nota_geral <= 10),
  forca_geral text not null default 'moderado'
    check (forca_geral in ('forte', 'moderado', 'fraco')),
  versao_hash text not null default '',
  agent_type text,
  payload jsonb not null default '{}'::jsonb,
  sugestoes_aplicadas text[] not null default '{}',
  sugestoes_ignoradas text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists document_avaliacoes_doc_idx
  on public.document_avaliacoes (document_id, created_at desc);

create index if not exists document_avaliacoes_lawyer_idx
  on public.document_avaliacoes (lawyer_id, created_at desc);

comment on table public.document_avaliacoes is
  'Avaliações sob demanda da peça (nota, riscos, sugestões). Histórico para comparar notas após correção.';

alter table public.document_avaliacoes enable row level security;
grant select, insert, update on public.document_avaliacoes to authenticated;

do $p$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'document_avaliacoes'
      and policyname = 'document_avaliacoes_select'
  ) then
    create policy document_avaliacoes_select on public.document_avaliacoes
      for select to authenticated
      using (
        lawyer_id = (select auth.uid())
        or public.is_super_admin()
        or (
          office_id is not null
          and public.is_office_member(office_id)
        )
      );
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'document_avaliacoes'
      and policyname = 'document_avaliacoes_insert'
  ) then
    create policy document_avaliacoes_insert on public.document_avaliacoes
      for insert to authenticated
      with check (
        lawyer_id = (select auth.uid())
        or public.is_super_admin()
      );
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'document_avaliacoes'
      and policyname = 'document_avaliacoes_update'
  ) then
    create policy document_avaliacoes_update on public.document_avaliacoes
      for update to authenticated
      using (
        lawyer_id = (select auth.uid())
        or public.is_super_admin()
      )
      with check (
        lawyer_id = (select auth.uid())
        or public.is_super_admin()
      );
  end if;
end
$p$;

-- ---------------------------------------------------------------------------
-- Fonte: 20270109_ia_memoria.sql
-- Memória jurídica do advogado/escritório (estilo, teses, preferências).
-- ---------------------------------------------------------------------------
create table if not exists public.ia_memoria (
  id uuid primary key default gen_random_uuid(),
  lawyer_id uuid not null references public.lawyers(id) on delete cascade,
  office_id uuid references public.offices(id) on delete set null,
  tipo text not null,
  tipo_peca text,
  beneficio text,
  conteudo text not null,
  fonte_modelo_id uuid references public.modelos_pessoais(id) on delete set null,
  compartilhado boolean not null default false,
  origem text not null default 'automatico',
  usos_count integer not null default 0,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ia_memoria_tipo_check') then
    alter table public.ia_memoria
      add constraint ia_memoria_tipo_check
      check (tipo in ('modelo', 'estilo', 'tese', 'preferencia', 'rejeicao'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'ia_memoria_origem_check') then
    alter table public.ia_memoria
      add constraint ia_memoria_origem_check
      check (origem in ('automatico', 'manual'));
  end if;
end $$;

create index if not exists ia_memoria_lawyer_idx
  on public.ia_memoria (lawyer_id, created_at desc);

create index if not exists ia_memoria_office_shared_idx
  on public.ia_memoria (office_id, compartilhado)
  where compartilhado = true;

create index if not exists ia_memoria_tipo_peca_idx
  on public.ia_memoria (lawyer_id, tipo_peca, beneficio);

create index if not exists ia_memoria_fonte_modelo_idx
  on public.ia_memoria (fonte_modelo_id)
  where fonte_modelo_id is not null;

comment on table public.ia_memoria is
  'Memória jurídica do advogado/escritório: estilo, teses, preferências e rejeições. Sem dados pessoais de clientes (LGPD).';

do $fn$
begin
  if not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'trg_ia_memoria_updated_at'
  ) then
    execute $c$
      create function public.trg_ia_memoria_updated_at()
      returns trigger
      language plpgsql
      security invoker
      set search_path = public, pg_temp
      as $body$
      begin
        new.updated_at = now();
        return new;
      end;
      $body$;
    $c$;
  end if;
end
$fn$;

do $trg$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'ia_memoria_updated_at' and not tgisinternal
  ) then
    create trigger ia_memoria_updated_at
      before update on public.ia_memoria
      for each row
      execute function public.trg_ia_memoria_updated_at();
  end if;
end
$trg$;

alter table public.ia_memoria enable row level security;
grant select, insert, update, delete on public.ia_memoria to authenticated;

do $p$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'ia_memoria' and policyname = 'ia_memoria_select'
  ) then
    create policy ia_memoria_select on public.ia_memoria
      for select to authenticated
      using (
        lawyer_id = (select auth.uid())
        or (
          compartilhado = true
          and office_id is not null
          and public.is_office_member(office_id)
        )
      );
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'ia_memoria' and policyname = 'ia_memoria_insert'
  ) then
    create policy ia_memoria_insert on public.ia_memoria
      for insert to authenticated
      with check (lawyer_id = (select auth.uid()));
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'ia_memoria' and policyname = 'ia_memoria_update'
  ) then
    create policy ia_memoria_update on public.ia_memoria
      for update to authenticated
      using (lawyer_id = (select auth.uid()))
      with check (lawyer_id = (select auth.uid()));
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'ia_memoria' and policyname = 'ia_memoria_delete'
  ) then
    create policy ia_memoria_delete on public.ia_memoria
      for delete to authenticated
      using (lawyer_id = (select auth.uid()));
  end if;
end
$p$;

-- ---------------------------------------------------------------------------
-- Fonte: 20260727_leva_a_jurisprudencia_newsletter.sql (A7)
-- Vínculo de jurisprudência a clientes/casos do escritório.
-- ---------------------------------------------------------------------------
create table if not exists public.jurisprudencia_uso (
  id uuid primary key default gen_random_uuid(),
  jurisprudencia_id uuid not null
    references public.jurisprudencias(id) on delete cascade,
  lawyer_id uuid not null
    references public.lawyers(id) on delete cascade,
  office_id uuid,
  client_id uuid references public.clients(id) on delete set null,
  processo_id uuid,
  nota text,
  created_at timestamptz not null default now()
);

create index if not exists jurisprudencia_uso_juris_idx
  on public.jurisprudencia_uso (jurisprudencia_id, created_at desc);

create index if not exists jurisprudencia_uso_lawyer_idx
  on public.jurisprudencia_uso (lawyer_id, created_at desc);

create index if not exists jurisprudencia_uso_office_idx
  on public.jurisprudencia_uso (office_id, created_at desc)
  where office_id is not null;

alter table public.jurisprudencia_uso enable row level security;
grant select, insert, update, delete on public.jurisprudencia_uso to authenticated;

do $p$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'jurisprudencia_uso'
      and policyname = 'jurisprudencia_uso_select'
  ) then
    create policy jurisprudencia_uso_select on public.jurisprudencia_uso
      for select to authenticated
      using (
        lawyer_id = auth.uid()
        or (
          office_id is not null
          and office_id = public.current_office_id()
        )
      );
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'jurisprudencia_uso'
      and policyname = 'jurisprudencia_uso_insert'
  ) then
    create policy jurisprudencia_uso_insert on public.jurisprudencia_uso
      for insert to authenticated
      with check (
        lawyer_id = auth.uid()
        and (
          office_id is null
          or office_id = public.current_office_id()
        )
      );
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'jurisprudencia_uso'
      and policyname = 'jurisprudencia_uso_update'
  ) then
    create policy jurisprudencia_uso_update on public.jurisprudencia_uso
      for update to authenticated
      using (lawyer_id = auth.uid())
      with check (lawyer_id = auth.uid());
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'jurisprudencia_uso'
      and policyname = 'jurisprudencia_uso_delete'
  ) then
    create policy jurisprudencia_uso_delete on public.jurisprudencia_uso
      for delete to authenticated
      using (lawyer_id = auth.uid());
  end if;
end
$p$;

-- ---------------------------------------------------------------------------
-- Fonte: 20260727_leva_a_jurisprudencia_newsletter.sql (A15)
-- Tracking open/click de newsletter (destinatários + eventos).
-- ---------------------------------------------------------------------------
create table if not exists public.newsletter_envios_destinatarios (
  id uuid primary key default gen_random_uuid(),
  envio_id uuid not null
    references public.newsletter_envios(id) on delete cascade,
  subscriber_id uuid
    references public.newsletter_subscribers(id) on delete set null,
  lawyer_id uuid not null
    references public.lawyers(id) on delete cascade,
  office_id uuid,
  email text not null,
  resend_email_id text,
  created_at timestamptz not null default now()
);

create unique index if not exists newsletter_destinatarios_resend_uidx
  on public.newsletter_envios_destinatarios (resend_email_id)
  where resend_email_id is not null;

create index if not exists newsletter_destinatarios_envio_idx
  on public.newsletter_envios_destinatarios (envio_id);

alter table public.newsletter_envios_destinatarios enable row level security;
grant select on public.newsletter_envios_destinatarios to authenticated;

do $p$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'newsletter_envios_destinatarios'
      and policyname = 'newsletter_destinatarios_select'
  ) then
    create policy newsletter_destinatarios_select on public.newsletter_envios_destinatarios
      for select to authenticated
      using (
        lawyer_id = auth.uid()
        or (office_id is not null and office_id = public.current_office_id())
      );
  end if;
end
$p$;

create table if not exists public.newsletter_eventos (
  id uuid primary key default gen_random_uuid(),
  envio_id uuid
    references public.newsletter_envios(id) on delete cascade,
  destinatario_id uuid
    references public.newsletter_envios_destinatarios(id) on delete cascade,
  subscriber_id uuid
    references public.newsletter_subscribers(id) on delete set null,
  lawyer_id uuid,
  office_id uuid,
  tipo text not null check (tipo in ('open', 'click')),
  url text,
  resend_event_id text,
  created_at timestamptz not null default now()
);

create unique index if not exists newsletter_eventos_resend_uidx
  on public.newsletter_eventos (resend_event_id)
  where resend_event_id is not null;

create index if not exists newsletter_eventos_subscriber_idx
  on public.newsletter_eventos (subscriber_id, created_at desc);

create index if not exists newsletter_eventos_envio_idx
  on public.newsletter_eventos (envio_id, tipo);

alter table public.newsletter_eventos enable row level security;
grant select on public.newsletter_eventos to authenticated;

do $p$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'newsletter_eventos'
      and policyname = 'newsletter_eventos_select'
  ) then
    create policy newsletter_eventos_select on public.newsletter_eventos
      for select to authenticated
      using (
        lawyer_id = auth.uid()
        or (office_id is not null and office_id = public.current_office_id())
      );
  end if;
end
$p$;

-- ---------------------------------------------------------------------------
-- Fonte: 20270359_rascunhos_peca.sql
-- Rascunhos de formulário de peças (/gerar-peca).
-- ---------------------------------------------------------------------------
create table if not exists public.rascunhos_peca (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.lawyers(id) on delete cascade,
  office_id uuid not null references public.offices(id) on delete cascade,
  tipo_peca text not null,
  titulo text not null,
  dados jsonb not null default '{}'::jsonb,
  campos_faltando int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rascunhos_peca_user_updated_idx
  on public.rascunhos_peca (user_id, updated_at desc);

create index if not exists rascunhos_peca_office_user_idx
  on public.rascunhos_peca (office_id, user_id);

alter table public.rascunhos_peca enable row level security;

do $p$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'rascunhos_peca'
      and policyname = 'rascunhos_peca_select'
  ) then
    create policy rascunhos_peca_select on public.rascunhos_peca
      for select using (user_id = auth.uid());
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'rascunhos_peca'
      and policyname = 'rascunhos_peca_insert'
  ) then
    create policy rascunhos_peca_insert on public.rascunhos_peca
      for insert with check (user_id = auth.uid());
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'rascunhos_peca'
      and policyname = 'rascunhos_peca_update'
  ) then
    create policy rascunhos_peca_update on public.rascunhos_peca
      for update using (user_id = auth.uid())
      with check (user_id = auth.uid());
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'rascunhos_peca'
      and policyname = 'rascunhos_peca_delete'
  ) then
    create policy rascunhos_peca_delete on public.rascunhos_peca
      for delete using (user_id = auth.uid());
  end if;
end
$p$;

comment on table public.rascunhos_peca is
  'Rascunhos manuais de formulários de peças (dados do caso). Privados do autor; distinto de modelos de preenchimento.';

grant select, insert, update, delete on public.rascunhos_peca to authenticated;

-- ###########################################################################
-- COLUNAS EM TABELAS JÁ EXISTENTES
-- ###########################################################################

-- ---------------------------------------------------------------------------
-- Fonte: 20260727_leva_a_jurisprudencia_newsletter.sql (A11)
-- Destino de publicação no blog do advogado.
-- ---------------------------------------------------------------------------
alter table public.artigos
  add column if not exists destino_publicacao text not null default 'portal_cliente';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'artigos_destino_check'
  ) then
    alter table public.artigos
      add constraint artigos_destino_check
      check (destino_publicacao in ('portal_cliente', 'site_escritorio', 'linkedin'));
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Fonte: 20260727_leva_a_jurisprudencia_newsletter.sql (A1/A6/A8)
-- Sync/importação de jurisprudências.
-- ---------------------------------------------------------------------------
alter table public.jurisprudencias
  add column if not exists origem text not null default 'manual';

alter table public.jurisprudencias
  add column if not exists url_original text;

alter table public.jurisprudencias
  add column if not exists importado_em timestamptz;

alter table public.jurisprudencias
  add column if not exists chave_externa text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'jurisprudencias_origem_check'
  ) then
    alter table public.jurisprudencias
      add constraint jurisprudencias_origem_check
      check (origem in ('manual', 'automatico'));
  end if;
end $$;

create unique index if not exists jurisprudencias_chave_externa_uidx
  on public.jurisprudencias (chave_externa)
  where chave_externa is not null;

create index if not exists jurisprudencias_importado_em_idx
  on public.jurisprudencias (importado_em desc nulls last);

create index if not exists jurisprudencias_origem_idx
  on public.jurisprudencias (origem);

-- ---------------------------------------------------------------------------
-- Fonte: 20260727_newsletter_tags.sql + 20260727_leva_a... (A12)
-- Tags, vínculo a cliente e segmento lead/cliente.
-- ---------------------------------------------------------------------------
alter table public.newsletter_subscribers
  add column if not exists tags text[] not null default '{}';

alter table public.newsletter_subscribers
  add column if not exists client_id uuid references public.clients(id) on delete set null;

alter table public.newsletter_subscribers
  add column if not exists segmento text not null default 'lead';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'newsletter_subscribers_segmento_check'
  ) then
    alter table public.newsletter_subscribers
      add constraint newsletter_subscribers_segmento_check
      check (segmento in ('cliente', 'lead'));
  end if;
end $$;

create index if not exists newsletter_subscribers_segmento_idx
  on public.newsletter_subscribers (lawyer_id, segmento, ativo);

-- ---------------------------------------------------------------------------
-- Fonte: 20261231_checkout_asaas_assinaturas.sql (tabela payments)
-- Provedor do pagamento legado (UI/histórico).
-- ---------------------------------------------------------------------------
alter table public.payments
  add column if not exists provider text;

-- ###########################################################################
-- FUNÇÃO (só se não existir)
-- ###########################################################################

-- ---------------------------------------------------------------------------
-- Fonte: 20260727_modulos_ativos_escritorio.sql
-- Salvar mapa de módulos ativos do menu do escritório.
-- ---------------------------------------------------------------------------
do $fn$
begin
  if not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'salvar_modulos_ativos'
  ) then
    execute $c$
      create function public.salvar_modulos_ativos(p_modulos jsonb)
      returns jsonb
      language plpgsql
      security definer
      set search_path = public, pg_temp
      as $body$
      declare
        v_me record;
        v_owner_id uuid;
      begin
        select id, office_id, office_role, cargo, role
          into v_me
          from public.lawyers
         where id = auth.uid();

        if v_me.id is null then
          raise exception 'nao_autenticado';
        end if;

        if not (
          v_me.role = 'super_admin'
          or v_me.office_role = 'owner'
          or v_me.cargo = 'socio'
          or v_me.office_id is null
        ) then
          raise exception 'sem_permissao';
        end if;

        if v_me.office_id is null then
          update public.lawyers
             set modulos_ativos = p_modulos
           where id = v_me.id;
          return p_modulos;
        end if;

        select id into v_owner_id
          from public.lawyers
         where office_id = v_me.office_id
           and office_role = 'owner'
         limit 1;

        update public.lawyers
           set modulos_ativos = p_modulos
         where id = coalesce(v_owner_id, v_me.id);

        return p_modulos;
      end;
      $body$;
    $c$;

    grant execute on function public.salvar_modulos_ativos(jsonb) to authenticated;
  end if;
end
$fn$;

-- ###########################################################################
-- BUCKET + POLICIES STORAGE (privado)
-- ###########################################################################

-- ---------------------------------------------------------------------------
-- Fonte: 20260727_documents_qualidade_pendente.sql (ajustado: privado + limites)
-- Bucket de scans/PDFs para extração de documentos.
-- Path: offices/<office_id>/… — acesso via can_access_office + is_super_admin.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'provas',
  'provas',
  false,
  20971520, -- 20 MB
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do nothing;

do $p$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'provas_select'
  ) then
    create policy provas_select on storage.objects
      for select to authenticated
      using (
        bucket_id = 'provas'
        and (
          public.is_super_admin()
          or (
            (storage.foldername(name))[1] = 'offices'
            and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            and public.can_access_office(((storage.foldername(name))[2])::uuid)
          )
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'provas_insert'
  ) then
    create policy provas_insert on storage.objects
      for insert to authenticated
      with check (
        bucket_id = 'provas'
        and (
          public.is_super_admin()
          or (
            (storage.foldername(name))[1] = 'offices'
            and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            and public.can_access_office(((storage.foldername(name))[2])::uuid)
          )
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'provas_update'
  ) then
    create policy provas_update on storage.objects
      for update to authenticated
      using (
        bucket_id = 'provas'
        and (
          public.is_super_admin()
          or (
            (storage.foldername(name))[1] = 'offices'
            and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            and public.can_access_office(((storage.foldername(name))[2])::uuid)
          )
        )
      )
      with check (
        bucket_id = 'provas'
        and (
          public.is_super_admin()
          or (
            (storage.foldername(name))[1] = 'offices'
            and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            and public.can_access_office(((storage.foldername(name))[2])::uuid)
          )
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'provas_delete'
  ) then
    create policy provas_delete on storage.objects
      for delete to authenticated
      using (
        bucket_id = 'provas'
        and (
          public.is_super_admin()
          or (
            (storage.foldername(name))[1] = 'offices'
            and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            and public.can_access_office(((storage.foldername(name))[2])::uuid)
          )
        )
      );
  end if;
end
$p$;

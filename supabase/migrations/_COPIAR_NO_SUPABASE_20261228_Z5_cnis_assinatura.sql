-- ============================================================================
-- Marple — PROMPT Z5: CNIS completo + stubs de assinatura digital
-- Tabelas para extratos CNIS revisáveis e envelopes de assinatura (integração futura).
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Extrações CNIS (vínculos + remunerações + indicadores) por cliente
-- ---------------------------------------------------------------------------

create table if not exists public.cnis_extracoes (
  id                uuid primary key default gen_random_uuid(),
  office_id         uuid not null references public.offices(id) on delete cascade,
  client_id         uuid references public.clients(id) on delete set null,
  lawyer_id         uuid not null references public.lawyers(id) on delete cascade,
  document_id       uuid,
  storage_path      text,
  nome_arquivo      text,
  nit               text,
  cpf_segurado      text,
  nome_segurado     text,
  -- JSON revisável pelo advogado antes de alimentar cálculos
  vinculos          jsonb not null default '[]'::jsonb,
  remuneracoes      jsonb not null default '[]'::jsonb,
  indicadores       jsonb not null default '[]'::jsonb,
  -- Snapshot dos cálculos derivados (tempo/carência) após revisão
  calculos_resumo   jsonb not null default '{}'::jsonb,
  texto_bruto_chars int,
  usou_haiku        boolean not null default false,
  status            text not null default 'rascunho'
                    check (status in ('rascunho', 'revisado', 'aplicado', 'arquivado')),
  revisado_em       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists cnis_extracoes_office_idx
  on public.cnis_extracoes (office_id, created_at desc);

create index if not exists cnis_extracoes_client_idx
  on public.cnis_extracoes (client_id, created_at desc)
  where client_id is not null;

create index if not exists cnis_extracoes_lawyer_idx
  on public.cnis_extracoes (lawyer_id, created_at desc);

comment on table public.cnis_extracoes is
  'Extrato CNIS parseado (código + Haiku opcional); tabela revisável antes dos cálculos.';

comment on column public.cnis_extracoes.vinculos is
  'Array JSON: {empregador, inicio, fim, tipo_filiado?, indicadores?[]}';
comment on column public.cnis_extracoes.remuneracoes is
  'Array JSON: {competencia (YYYY-MM), valor, vinculo_idx?, indicadores?[]}';
comment on column public.cnis_extracoes.indicadores is
  'Pendências/códigos CNIS (PEXT, PREC-MENOR-MIN, AVRC etc.) com contexto.';

alter table public.cnis_extracoes enable row level security;

grant select, insert, update, delete on public.cnis_extracoes to authenticated;
grant select, insert, update, delete on public.cnis_extracoes to service_role;

drop policy if exists cnis_extracoes_select on public.cnis_extracoes;
create policy cnis_extracoes_select on public.cnis_extracoes
  for select to authenticated
  using (public.is_office_member(office_id));

drop policy if exists cnis_extracoes_insert on public.cnis_extracoes;
create policy cnis_extracoes_insert on public.cnis_extracoes
  for insert to authenticated
  with check (
    lawyer_id = (select auth.uid())
    and public.is_office_member(office_id)
  );

drop policy if exists cnis_extracoes_update on public.cnis_extracoes;
create policy cnis_extracoes_update on public.cnis_extracoes
  for update to authenticated
  using (public.is_office_member(office_id))
  with check (public.is_office_member(office_id));

drop policy if exists cnis_extracoes_delete on public.cnis_extracoes;
create policy cnis_extracoes_delete on public.cnis_extracoes
  for delete to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_office_member(office_id)
  );

-- updated_at
create or replace function public.trg_cnis_extracoes_updated_at()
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

drop trigger if exists cnis_extracoes_updated_at on public.cnis_extracoes;
create trigger cnis_extracoes_updated_at
  before update on public.cnis_extracoes
  for each row
  execute function public.trg_cnis_extracoes_updated_at();

-- ---------------------------------------------------------------------------
-- 2) Assinatura digital — stubs (ZapSign/ClickSign — integração futura)
-- NÃO exige chave de API. Webhooks e envio ficam desativados até aprovação.
-- ---------------------------------------------------------------------------

create table if not exists public.assinaturas_digitais (
  id                  uuid primary key default gen_random_uuid(),
  office_id           uuid not null references public.offices(id) on delete cascade,
  client_id           uuid references public.clients(id) on delete set null,
  lawyer_id           uuid not null references public.lawyers(id) on delete cascade,
  document_id         uuid,
  -- contrato | procuracao | outro
  tipo_documento      text not null default 'contrato'
                      check (tipo_documento in ('contrato', 'procuracao', 'outro')),
  titulo              text,
  provedor            text not null default 'pendente'
                      check (provedor in ('pendente', 'zapsign', 'clicksign')),
  status              text not null default 'rascunho'
                      check (status in (
                        'rascunho',
                        'aguardando_config',
                        'enviado',
                        'visualizado',
                        'assinado',
                        'recusado',
                        'expirado',
                        'cancelado',
                        'erro'
                      )),
  -- IDs externos do provedor (preenchidos só após integração)
  external_doc_id     text,
  external_envelope_id text,
  signers             jsonb not null default '[]'::jsonb,
  webhook_events      jsonb not null default '[]'::jsonb,
  signed_pdf_path     text,
  signed_pdf_url      text,
  erro_mensagem       text,
  enviado_em          timestamptz,
  assinado_em         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists assinaturas_digitais_office_idx
  on public.assinaturas_digitais (office_id, created_at desc);

create index if not exists assinaturas_digitais_client_idx
  on public.assinaturas_digitais (client_id, created_at desc)
  where client_id is not null;

create index if not exists assinaturas_digitais_status_idx
  on public.assinaturas_digitais (office_id, status);

comment on table public.assinaturas_digitais is
  'Envelopes de assinatura digital (stub Z5). Provedor a definir: ZapSign ou ClickSign.';
comment on column public.assinaturas_digitais.signed_pdf_path is
  'Path no Storage do PDF assinado, anexado à ficha do cliente.';
comment on column public.assinaturas_digitais.provedor is
  'pendente até o usuário aprovar a integração com ZapSign ou ClickSign.';

alter table public.assinaturas_digitais enable row level security;

grant select, insert, update, delete on public.assinaturas_digitais to authenticated;
grant select, insert, update, delete on public.assinaturas_digitais to service_role;

drop policy if exists assinaturas_digitais_select on public.assinaturas_digitais;
create policy assinaturas_digitais_select on public.assinaturas_digitais
  for select to authenticated
  using (public.is_office_member(office_id));

drop policy if exists assinaturas_digitais_insert on public.assinaturas_digitais;
create policy assinaturas_digitais_insert on public.assinaturas_digitais
  for insert to authenticated
  with check (
    lawyer_id = (select auth.uid())
    and public.is_office_member(office_id)
  );

drop policy if exists assinaturas_digitais_update on public.assinaturas_digitais;
create policy assinaturas_digitais_update on public.assinaturas_digitais
  for update to authenticated
  using (public.is_office_member(office_id))
  with check (public.is_office_member(office_id));

drop policy if exists assinaturas_digitais_delete on public.assinaturas_digitais;
create policy assinaturas_digitais_delete on public.assinaturas_digitais
  for delete to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_office_member(office_id)
  );

create or replace function public.trg_assinaturas_digitais_updated_at()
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

drop trigger if exists assinaturas_digitais_updated_at on public.assinaturas_digitais;
create trigger assinaturas_digitais_updated_at
  before update on public.assinaturas_digitais
  for each row
  execute function public.trg_assinaturas_digitais_updated_at();

-- Preferência de provedor no escritório (sem chave — só escolha futura)
alter table public.offices
  add column if not exists assinatura_provedor text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'offices_assinatura_provedor_check'
  ) then
    alter table public.offices
      add constraint offices_assinatura_provedor_check
      check (
        assinatura_provedor is null
        or assinatura_provedor in ('zapsign', 'clicksign')
      );
  end if;
end $$;

comment on column public.offices.assinatura_provedor is
  'Provedor escolhido para assinatura digital (ZapSign/ClickSign). Null = ainda não aprovado.';

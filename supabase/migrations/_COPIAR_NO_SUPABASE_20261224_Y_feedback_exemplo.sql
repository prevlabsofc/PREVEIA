-- ============================================================================
-- Marple — PROMPT Y: feedback (problemas + NPS), cliente de exemplo, alertas custo IA
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Flag de cliente / documento de exemplo (não conta em cota/armazenamento)
-- ---------------------------------------------------------------------------

alter table public.clients
  add column if not exists is_exemplo boolean not null default false;

comment on column public.clients.is_exemplo is
  'Cliente fictício de onboarding (Maria Exemplo). Não conta em cotas/limites/armazenamento.';

create index if not exists clients_is_exemplo_idx
  on public.clients (office_id, is_exemplo)
  where is_exemplo = true;

alter table public.documents
  add column if not exists is_exemplo boolean not null default false;

comment on column public.documents.is_exemplo is
  'Documento de exemplo ligado a cliente fictício. Não incrementa cotas nem armazenamento.';

create index if not exists documents_is_exemplo_idx
  on public.documents (client_id, is_exemplo)
  where is_exemplo = true;

-- ---------------------------------------------------------------------------
-- 2) Estado NPS no perfil do advogado
-- ---------------------------------------------------------------------------

alter table public.lawyers
  add column if not exists nps_ultimo_em timestamptz;

alter table public.lawyers
  add column if not exists nps_dispensado_em timestamptz;

alter table public.lawyers
  add column if not exists nps_apos_3_peticoes boolean not null default false;

comment on column public.lawyers.nps_ultimo_em is
  'Última resposta NPS (0–10) enviada pelo usuário.';
comment on column public.lawyers.nps_dispensado_em is
  'Última vez que o usuário fechou o prompt NPS sem responder.';
comment on column public.lawyers.nps_apos_3_peticoes is
  'True após disparar/responder o NPS da 3ª petição.';

-- ---------------------------------------------------------------------------
-- 3) Relatos de problema
-- ---------------------------------------------------------------------------

create table if not exists public.feedback_problemas (
  id              uuid primary key default gen_random_uuid(),
  lawyer_id       uuid not null references public.lawyers(id) on delete cascade,
  office_id       uuid references public.offices(id) on delete set null,
  descricao       text not null,
  pagina_atual    text,
  navegador       text,
  screenshot_data text,
  console_erros   jsonb not null default '[]'::jsonb,
  meta            jsonb not null default '{}'::jsonb,
  status          text not null default 'aberto'
                  check (status in ('aberto', 'em_andamento', 'resolvido')),
  admin_resposta  text,
  resolvido_em    timestamptz,
  resolvido_por   uuid references public.lawyers(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists feedback_problemas_status_idx
  on public.feedback_problemas (status, created_at desc);

create index if not exists feedback_problemas_lawyer_idx
  on public.feedback_problemas (lawyer_id, created_at desc);

create index if not exists feedback_problemas_office_idx
  on public.feedback_problemas (office_id, created_at desc);

comment on table public.feedback_problemas is
  'Relatos de problema (PROMPT Y) com print mascarado, página, navegador e erros de console.';

alter table public.feedback_problemas enable row level security;

grant select, insert on public.feedback_problemas to authenticated;
grant select, insert, update, delete on public.feedback_problemas to service_role;

drop policy if exists feedback_problemas_select on public.feedback_problemas;
create policy feedback_problemas_select on public.feedback_problemas
  for select to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  );

drop policy if exists feedback_problemas_insert on public.feedback_problemas;
create policy feedback_problemas_insert on public.feedback_problemas
  for insert to authenticated
  with check (
    lawyer_id = (select auth.uid())
  );

drop policy if exists feedback_problemas_update_admin on public.feedback_problemas;
create policy feedback_problemas_update_admin on public.feedback_problemas
  for update to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- ---------------------------------------------------------------------------
-- 4) Notas de satisfação (NPS-like)
-- ---------------------------------------------------------------------------

create table if not exists public.feedback_nps (
  id              uuid primary key default gen_random_uuid(),
  lawyer_id       uuid not null references public.lawyers(id) on delete cascade,
  office_id       uuid references public.offices(id) on delete set null,
  nota            smallint not null check (nota >= 0 and nota <= 10),
  comentario      text,
  gatilho         text not null default 'manual'
                  check (gatilho in ('30_dias', '3_peticoes', 'manual')),
  created_at      timestamptz not null default now()
);

create index if not exists feedback_nps_created_idx
  on public.feedback_nps (created_at desc);

create index if not exists feedback_nps_lawyer_idx
  on public.feedback_nps (lawyer_id, created_at desc);

create index if not exists feedback_nps_nota_idx
  on public.feedback_nps (nota);

comment on table public.feedback_nps is
  'Notas de satisfação 0–10 (PROMPT Y). Disparos: a cada 30 dias de uso e após a 3ª petição.';

alter table public.feedback_nps enable row level security;

grant select, insert on public.feedback_nps to authenticated;
grant select, insert, update, delete on public.feedback_nps to service_role;

drop policy if exists feedback_nps_select on public.feedback_nps;
create policy feedback_nps_select on public.feedback_nps
  for select to authenticated
  using (
    lawyer_id = (select auth.uid())
    or public.is_super_admin()
  );

drop policy if exists feedback_nps_insert on public.feedback_nps;
create policy feedback_nps_insert on public.feedback_nps
  for insert to authenticated
  with check (
    lawyer_id = (select auth.uid())
  );

-- ---------------------------------------------------------------------------
-- 5) Log de alertas de custo de IA (evita e-mail duplicado no mesmo mês/dia)
-- ---------------------------------------------------------------------------

create table if not exists public.ia_custo_alertas (
  id              uuid primary key default gen_random_uuid(),
  tipo            text not null
                  check (tipo in ('plano_mensal', 'dia_2x_media')),
  office_id       uuid references public.offices(id) on delete set null,
  lawyer_id       uuid references public.lawyers(id) on delete set null,
  referencia      text not null,
  detalhe         jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  constraint ia_custo_alertas_uniq unique (tipo, referencia)
);

create index if not exists ia_custo_alertas_created_idx
  on public.ia_custo_alertas (created_at desc);

comment on table public.ia_custo_alertas is
  'Alertas enviados pelo cron diario de custo de IA (PROMPT Y).';

alter table public.ia_custo_alertas enable row level security;

grant select on public.ia_custo_alertas to authenticated;
grant select, insert, update, delete on public.ia_custo_alertas to service_role;

drop policy if exists ia_custo_alertas_select_admin on public.ia_custo_alertas;
create policy ia_custo_alertas_select_admin on public.ia_custo_alertas
  for select to authenticated
  using (public.is_super_admin());

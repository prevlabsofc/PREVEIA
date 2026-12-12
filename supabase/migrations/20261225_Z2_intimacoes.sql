-- ============================================================================
-- Marple — PROMPT Z2: Intimações automáticas pelo DJEN
-- Colunas de triagem/confirmação em prazos + tipos de notificação.
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0) Pré-requisito DJEN (20260801_prazos_responsavel_e_djen pode não ter rodado)
-- ---------------------------------------------------------------------------

alter table public.prazos
  add column if not exists origem text not null default 'manual';

alter table public.prazos
  add column if not exists origem_externo_id text;

alter table public.prazos
  add column if not exists observacao text;

alter table public.prazos
  add column if not exists assigned_lawyer_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.prazos'::regclass
      and conname = 'prazos_assigned_lawyer_id_fkey'
  ) then
    alter table public.prazos
      add constraint prazos_assigned_lawyer_id_fkey
      foreign key (assigned_lawyer_id) references public.lawyers(id) on delete set null;
  end if;
end $$;

create index if not exists prazos_assigned_lawyer_idx on public.prazos (assigned_lawyer_id);

create unique index if not exists prazos_origem_externo_unico
  on public.prazos (lawyer_id, origem_externo_id)
  where origem_externo_id is not null;

-- ---------------------------------------------------------------------------
-- 1) Colunas de intimações / confirmação em prazos
-- ---------------------------------------------------------------------------

alter table public.prazos
  add column if not exists confirmacao_status text;

alter table public.prazos
  add column if not exists resumo_ia text;

alter table public.prazos
  add column if not exists conta_prazo text;

alter table public.prazos
  add column if not exists prazo_dias int;

alter table public.prazos
  add column if not exists prazo_contagem text;

alter table public.prazos
  add column if not exists data_disponibilizacao date;

alter table public.prazos
  add column if not exists data_prazo_sugerida date;

alter table public.prazos
  add column if not exists processo_id uuid;

alter table public.prazos
  add column if not exists client_id uuid;

alter table public.prazos
  add column if not exists vinculo text;

alter table public.prazos
  add column if not exists lembretes_enviados jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.prazos'::regclass
      and conname = 'prazos_confirmacao_status_check'
  ) then
    alter table public.prazos
      add constraint prazos_confirmacao_status_check
      check (
        confirmacao_status is null
        or confirmacao_status in ('a_confirmar', 'confirmado', 'ajustado', 'descartado')
      );
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.prazos'::regclass
      and conname = 'prazos_prazo_contagem_check'
  ) then
    alter table public.prazos
      add constraint prazos_prazo_contagem_check
      check (
        prazo_contagem is null
        or prazo_contagem in ('uteis', 'corridos')
      );
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.prazos'::regclass
      and conname = 'prazos_vinculo_check'
  ) then
    alter table public.prazos
      add constraint prazos_vinculo_check
      check (
        vinculo is null
        or vinculo in ('vinculado', 'sem_vinculo')
      );
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.prazos'::regclass
      and conname = 'prazos_processo_id_fkey'
  ) then
    alter table public.prazos
      add constraint prazos_processo_id_fkey
      foreign key (processo_id) references public.processos(id) on delete set null;
  end if;
exception
  when undefined_table then
    null; -- processos pode não existir em ambientes parciais
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.prazos'::regclass
      and conname = 'prazos_client_id_fkey'
  ) then
    alter table public.prazos
      add constraint prazos_client_id_fkey
      foreign key (client_id) references public.clients(id) on delete set null;
  end if;
exception
  when undefined_table then
    null;
end $$;

comment on column public.prazos.confirmacao_status is
  'Fluxo DJEN/intimação: a_confirmar | confirmado | ajustado | descartado. Nulo = prazo manual.';
comment on column public.prazos.resumo_ia is
  'Resumo Haiku da intimação (tipo de ato, processo, pedido).';
comment on column public.prazos.conta_prazo is
  'Texto da conta do prazo (dias úteis/corridos + feriados) calculada em código.';
comment on column public.prazos.prazo_dias is
  'Quantidade de dias usada no cálculo (código, não IA).';
comment on column public.prazos.prazo_contagem is
  'uteis | corridos — base do cálculo.';
comment on column public.prazos.data_disponibilizacao is
  'Data de disponibilização no DJEN (marco inicial).';
comment on column public.prazos.data_prazo_sugerida is
  'Vencimento sugerido pelo cálculo automático (antes de ajuste manual).';
comment on column public.prazos.processo_id is
  'Vínculo opcional com processos.id quando o número casar.';
comment on column public.prazos.client_id is
  'Cliente vinculado via processo ou sem vínculo explícito.';
comment on column public.prazos.vinculo is
  'vinculado | sem_vinculo — se o advogado precisa ligar o cliente manualmente.';
comment on column public.prazos.lembretes_enviados is
  'Array JSON de dias-antes já notificados (ex.: [5,2,1]).';

create index if not exists prazos_confirmacao_status_idx
  on public.prazos (confirmacao_status)
  where confirmacao_status is not null;

create index if not exists prazos_origem_djen_idx
  on public.prazos (origem, origem_externo_id)
  where origem = 'djen' and origem_externo_id is not null;

create index if not exists prazos_lembrete_vencimento_idx
  on public.prazos (data_prazo)
  where concluido = false
    and confirmacao_status in ('confirmado', 'ajustado', 'a_confirmar');

-- ---------------------------------------------------------------------------
-- 2) Tipos de notificação para intimações
-- ---------------------------------------------------------------------------

alter table public.notifications drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check
  check (
    type is null
    or type in (
      'chat_message',
      'chat',
      'task_assigned',
      'task_done',
      'task_due',
      'task_overdue',
      'task',
      'prazo_tarefa',
      'invite_accepted',
      'office_joined',
      'office_invite',
      'role_changed',
      'petition_generated',
      'client_created',
      'lembrete_contato',
      'success',
      'warning',
      'info',
      'error',
      'cota',
      'aprovacao_cliente',
      'intimacao_nova',
      'intimacao_lembrete'
    )
  );

comment on constraint notifications_type_check on public.notifications is
  'Tipos canônicos de notificação (lib/notifications.ts → NOTIFICATION_TYPES), incl. intimacao_*.';

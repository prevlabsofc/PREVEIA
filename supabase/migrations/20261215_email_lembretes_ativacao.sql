-- Lembretes automáticos de ativação (Resend + Vercel Cron).
-- Idempotente. Rodar no SQL Editor do Supabase se necessário.

-- Preferência LGPD: opt-out de lembretes de ativação (e-mails de conta/segurança seguem).
alter table public.lawyers
  add column if not exists receber_lembretes boolean not null default true;

comment on column public.lawyers.receber_lembretes is
  'Se false, não recebe e-mails de lembrete de ativação (cadastro, primeira petição, trial, inativo). Conta/segurança continuam.';

-- Histórico de envios: nunca o mesmo (user, tipo, etapa) duas vezes.
create table if not exists public.email_lembretes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.lawyers(id) on delete cascade,
  tipo text not null,
  etapa integer not null,
  enviado_em timestamptz not null default now(),
  aberto_em timestamptz,
  clicado_em timestamptz,
  resend_email_id text,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'email_lembretes_tipo_check'
      and conrelid = 'public.email_lembretes'::regclass
  ) then
    alter table public.email_lembretes
      add constraint email_lembretes_tipo_check
      check (tipo in (
        'cadastro_incompleto',
        'primeira_peticao',
        'trial_acabando',
        'inativo'
      ));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'email_lembretes_user_tipo_etapa_key'
      and conrelid = 'public.email_lembretes'::regclass
  ) then
    alter table public.email_lembretes
      add constraint email_lembretes_user_tipo_etapa_key
      unique (user_id, tipo, etapa);
  end if;
end $$;

create index if not exists email_lembretes_user_id_idx
  on public.email_lembretes (user_id);

create index if not exists email_lembretes_enviado_em_idx
  on public.email_lembretes (enviado_em desc);

create unique index if not exists email_lembretes_resend_email_id_uidx
  on public.email_lembretes (resend_email_id)
  where resend_email_id is not null;

create index if not exists email_lembretes_tipo_etapa_idx
  on public.email_lembretes (tipo, etapa);

comment on table public.email_lembretes is
  'Envios de lembretes de ativação Marple. Unique (user_id, tipo, etapa) evita reenvio.';

alter table public.email_lembretes enable row level security;

grant select on public.email_lembretes to authenticated;

-- Advogado vê os próprios; super admin vê todos (painel).
drop policy if exists "email_lembretes_select" on public.email_lembretes;
create policy "email_lembretes_select" on public.email_lembretes
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

-- Inserts/updates de tracking via service role (cron + webhook Resend).

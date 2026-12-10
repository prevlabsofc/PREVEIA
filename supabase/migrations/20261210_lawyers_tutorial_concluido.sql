-- Tutorial guiado de primeiro acesso (Marple)
alter table public.lawyers
  add column if not exists tutorial_concluido boolean not null default false;

comment on column public.lawyers.tutorial_concluido is
  'True quando o usuário concluiu ou pulou o tour guiado do dashboard.';

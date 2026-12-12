-- Progresso do tour guiado (passo + mini-tours vistos)
-- tutorial_concluido já existe (20261210).

alter table public.lawyers
  add column if not exists tutorial_passo integer null;

alter table public.lawyers
  add column if not exists tutorial_minis jsonb not null default '{}'::jsonb;

comment on column public.lawyers.tutorial_passo is
  'Índice 0-based do último passo do tour principal. Null se concluído ou nunca iniciado.';

comment on column public.lawyers.tutorial_minis is
  'Mapa de mini-tours já vistos, ex.: {"ia":true,"peticao":true,"tarefas":true}.';

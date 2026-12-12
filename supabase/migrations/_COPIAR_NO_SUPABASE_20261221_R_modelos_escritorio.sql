-- Cole no SQL Editor do Supabase Dashboard (FASE 4 · PROMPT R).
-- Espelho de 20261221_R_modelos_escritorio.sql

alter table public.modelos_pessoais
  add column if not exists regras_secoes jsonb not null default '[]'::jsonb;

alter table public.modelos_pessoais
  add column if not exists beneficio text;

alter table public.modelos_pessoais
  add column if not exists origem_criacao text;

comment on column public.modelos_pessoais.regras_secoes is
  'Regras do que a IA deve/não deve escrever em cada seção [{id,titulo,deve,nao_deve}]';

comment on column public.modelos_pessoais.beneficio is
  'Benefício / tipo de peça associado ao modelo do escritório';

comment on column public.modelos_pessoais.origem_criacao is
  'clone_chat | criar_chat | manual | upload | duplicar';

create index if not exists modelos_pessoais_office_beneficio_idx
  on public.modelos_pessoais (office_id, beneficio)
  where office_id is not null;

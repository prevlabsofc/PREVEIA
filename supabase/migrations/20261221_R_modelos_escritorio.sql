-- Marple — FASE 4 · PROMPT R — Modelos do escritório (F4-04 / F4-05 / F4-06)
-- Colunas extras para regras de IA por seção, benefício e origem da criação.
-- Idempotente. NÃO aplicar sozinho: use o arquivo _COPIAR_NO_SUPABASE_ correspondente.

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

-- Índice útil para listar modelos do escritório por benefício
create index if not exists modelos_pessoais_office_beneficio_idx
  on public.modelos_pessoais (office_id, beneficio)
  where office_id is not null;

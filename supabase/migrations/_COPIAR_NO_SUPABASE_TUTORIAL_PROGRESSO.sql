-- Cole no SQL Editor do Supabase (não aplicar via CLI remota automaticamente).
-- Progresso do tour guiado: passo atual + mini-tours vistos.
-- Pré-requisito: lawyers.tutorial_concluido (migration 20261210).

ALTER TABLE public.lawyers
  ADD COLUMN IF NOT EXISTS tutorial_passo integer NULL;

ALTER TABLE public.lawyers
  ADD COLUMN IF NOT EXISTS tutorial_minis jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.lawyers.tutorial_passo IS
  'Índice 0-based do último passo do tour principal. Null se concluído ou nunca iniciado.';

COMMENT ON COLUMN public.lawyers.tutorial_minis IS
  'Mapa de mini-tours já vistos, ex.: {"ia":true,"peticao":true,"tarefas":true}.';

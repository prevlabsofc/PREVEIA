-- Cole no SQL Editor do Supabase (não aplicar via CLI remota automaticamente).
-- F0-07/F0-08: flags de onboarding e tutorial para contas já ativas.
-- Contas que já usam o sistema (documento gerado OU name + oab_number)
-- não devem ver o chat de 1º uso nem o tour automático.

ALTER TABLE public.lawyers
  ADD COLUMN IF NOT EXISTS onboarding_done boolean;

ALTER TABLE public.lawyers
  ADD COLUMN IF NOT EXISTS tutorial_concluido boolean;

UPDATE public.lawyers l
SET
  onboarding_done = true,
  tutorial_concluido = true
WHERE
  (
    COALESCE(l.onboarding_done, false) = false
    OR COALESCE(l.tutorial_concluido, false) = false
  )
  AND (
    (
      NULLIF(BTRIM(COALESCE(l.name, '')), '') IS NOT NULL
      AND NULLIF(BTRIM(COALESCE(l.oab_number, '')), '') IS NOT NULL
    )
    OR EXISTS (
      SELECT 1
      FROM public.documents d
      WHERE d.lawyer_id = l.id
      LIMIT 1
    )
  );

COMMENT ON COLUMN public.lawyers.onboarding_done IS
  'False = mostrar onboarding/chat de primeiro uso após login. True = ir ao dashboard.';

COMMENT ON COLUMN public.lawyers.tutorial_concluido IS
  'True quando o usuário concluiu ou pulou o tour guiado (1 gravação).';

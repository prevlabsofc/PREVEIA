-- Tipo de atuação (autônomo x escritório) + flag de onboarding do escritório.
-- Reaproveita colunas já existentes em offices (nome, cnpj, oab_sociedade, telefone,
-- email_*, endereço, logo_url). Não duplica campos.

-- ---------------------------------------------------------------------------
-- 1) Colunas
-- ---------------------------------------------------------------------------
ALTER TABLE public.offices
  ADD COLUMN IF NOT EXISTS tipo_atuacao text,
  ADD COLUMN IF NOT EXISTS onboarding_escritorio_concluido boolean DEFAULT false;

COMMENT ON COLUMN public.offices.tipo_atuacao IS
  'autonomo = advogado atua sozinho (timbre com dados do advogado); escritorio = sociedade/equipe';
COMMENT ON COLUMN public.offices.onboarding_escritorio_concluido IS
  'true = etapa Como você atua? do onboarding já foi concluída ou pulada';

-- Escritórios já existentes: tratam-se como escritório e onboarding concluído,
-- exceto quando o dono já marcou atuo_sem_sociedade.
UPDATE public.offices o
SET
  tipo_atuacao = CASE
    WHEN EXISTS (
      SELECT 1
        FROM public.lawyers l
       WHERE l.id = o.owner_id
         AND l.atuo_sem_sociedade IS TRUE
    ) THEN 'autonomo'
    ELSE 'escritorio'
  END,
  onboarding_escritorio_concluido = true
WHERE o.tipo_atuacao IS NULL;

UPDATE public.offices
SET tipo_atuacao = 'autonomo'
WHERE tipo_atuacao IS NULL;

ALTER TABLE public.offices
  ALTER COLUMN tipo_atuacao SET DEFAULT 'autonomo',
  ALTER COLUMN tipo_atuacao SET NOT NULL,
  ALTER COLUMN onboarding_escritorio_concluido SET DEFAULT false;

ALTER TABLE public.offices
  DROP CONSTRAINT IF EXISTS offices_tipo_atuacao_check;

ALTER TABLE public.offices
  ADD CONSTRAINT offices_tipo_atuacao_check
  CHECK (tipo_atuacao IN ('autonomo', 'escritorio'));

-- Alinha flag legada do advogado com o tipo do escritório.
UPDATE public.lawyers l
SET atuo_sem_sociedade = (o.tipo_atuacao = 'autonomo')
FROM public.offices o
WHERE l.office_id = o.id
  AND l.id = o.owner_id
  AND coalesce(l.atuo_sem_sociedade, false) IS DISTINCT FROM (o.tipo_atuacao = 'autonomo');

-- ---------------------------------------------------------------------------
-- 2) RLS: membros leem; só dono/admin (edit_office) altera dados institucionais
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS offices_select ON public.offices;
CREATE POLICY offices_select ON public.offices
  FOR SELECT TO authenticated
  USING (public.can_access_office(id));

DROP POLICY IF EXISTS offices_insert ON public.offices;
CREATE POLICY offices_insert ON public.offices
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND (
      parent_office_id IS NULL
      OR public.is_office_dono(parent_office_id)
    )
  );

DO $$
BEGIN
  DROP POLICY IF EXISTS offices_update ON public.offices;
  IF EXISTS (
    SELECT 1
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname = 'user_has_office_permission'
  ) THEN
    EXECUTE $p$
      CREATE POLICY offices_update ON public.offices
        FOR UPDATE TO authenticated
        USING (
          public.is_office_dono(id)
          OR (parent_office_id IS NOT NULL AND public.is_matriz_dono(parent_office_id))
          OR public.user_has_office_permission('edit_office', id)
        )
        WITH CHECK (
          public.is_office_dono(id)
          OR (parent_office_id IS NOT NULL AND public.is_matriz_dono(parent_office_id))
          OR public.user_has_office_permission('edit_office', id)
        )
    $p$;
  ELSE
    EXECUTE $p$
      CREATE POLICY offices_update ON public.offices
        FOR UPDATE TO authenticated
        USING (
          public.is_office_dono(id)
          OR (parent_office_id IS NOT NULL AND public.is_matriz_dono(parent_office_id))
        )
        WITH CHECK (
          public.is_office_dono(id)
          OR (parent_office_id IS NOT NULL AND public.is_matriz_dono(parent_office_id))
        )
    $p$;
  END IF;
END $$;

DROP POLICY IF EXISTS offices_delete ON public.offices;
CREATE POLICY offices_delete ON public.offices
  FOR DELETE TO authenticated
  USING (public.is_office_dono(id));

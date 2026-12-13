-- Posição da logo nos documentos (esquerda | centro), no escritório.
-- Espelha a preferência que antes ficava só em localStorage.
-- COPIAR NO SUPABASE SQL EDITOR

ALTER TABLE public.offices
  ADD COLUMN IF NOT EXISTS logo_align text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'offices_logo_align_check'
  ) THEN
    ALTER TABLE public.offices
      ADD CONSTRAINT offices_logo_align_check
      CHECK (logo_align IS NULL OR logo_align IN ('left', 'center'));
  END IF;
END $$;

COMMENT ON COLUMN public.offices.logo_align IS
  'Alinhamento da logo no cabeçalho de documentos: left | center. NULL = left.';

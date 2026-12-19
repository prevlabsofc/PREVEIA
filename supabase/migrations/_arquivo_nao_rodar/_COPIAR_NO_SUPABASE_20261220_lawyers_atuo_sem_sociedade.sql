-- Flag Marple: advogado atua sem sociedade / como autônomo.
-- Quando true, o nome do escritório deixa de ser obrigatório para petição e completude.

ALTER TABLE public.lawyers
  ADD COLUMN IF NOT EXISTS atuo_sem_sociedade boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.lawyers.atuo_sem_sociedade IS
  'true = atua sem sociedade/como autônomo; dispensa nome do escritório na petição/completude';

-- Cole no SQL Editor do Supabase se a migration automática não rodou.
-- Flag Marple: atuo sem sociedade / como autônomo.

ALTER TABLE public.lawyers
  ADD COLUMN IF NOT EXISTS atuo_sem_sociedade boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.lawyers.atuo_sem_sociedade IS
  'true = atua sem sociedade/como autônomo; dispensa nome do escritório na petição/completude';

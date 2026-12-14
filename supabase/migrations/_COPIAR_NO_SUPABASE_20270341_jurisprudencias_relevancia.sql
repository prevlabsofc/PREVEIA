-- jurisprudencias.relevancia — usada na ordenação da listagem (/jurisprudencia
-- order=relevancia.desc). Tipo alinhado ao uso no código (inteiro 1–5) e à
-- view em 20260727_leva_a_jurisprudencia_newsletter.sql (`relevancia int`).

alter table public.jurisprudencias
  add column if not exists relevancia int;

comment on column public.jurisprudencias.relevancia is
  'Relevância editorial 1–5 para ordenação da listagem; nulo = sem nota.';

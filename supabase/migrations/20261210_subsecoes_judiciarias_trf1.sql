-- Subseções judiciárias (JEF) — catálogo para auto-preenchimento e select.
-- Seed inicial: sedes do TRF1 + vínculos confirmados (ex.: Lago da Pedra/MA → Bacabal).
-- Municípios não mapeados: o formulário permite digitação manual sem travar a geração.

create table if not exists public.subsecoes_judiciarias (
  id bigserial primary key,
  uf char(2) not null,
  municipio_ibge text null,
  municipio text not null,
  subsecao text not null,
  trf text not null default 'TRF1',
  created_at timestamptz not null default now(),
  constraint subsecoes_judiciarias_uf_check check (char_length(trim(uf)) = 2),
  constraint subsecoes_judiciarias_municipio_uf_unique unique (uf, municipio)
);

comment on table public.subsecoes_judiciarias is
  'Mapeamento município → subseção judiciária (JEF). Fonte: TRF1 e revisões do produto.';

comment on column public.subsecoes_judiciarias.municipio_ibge is
  'Código IBGE do município (opcional).';

comment on column public.subsecoes_judiciarias.subsecao is
  'Cidade-sede da subseção (sem /UF).';

create index if not exists subsecoes_judiciarias_uf_idx
  on public.subsecoes_judiciarias (uf);

create index if not exists subsecoes_judiciarias_trf_idx
  on public.subsecoes_judiciarias (trf);

alter table public.subsecoes_judiciarias enable row level security;

drop policy if exists "subsecoes_judiciarias_select_authenticated"
  on public.subsecoes_judiciarias;
create policy "subsecoes_judiciarias_select_authenticated"
  on public.subsecoes_judiciarias
  for select
  to authenticated
  using (true);

insert into public.subsecoes_judiciarias (uf, municipio_ibge, municipio, subsecao, trf)
values
  ('AC', NULL, 'Rio Branco', 'Rio Branco', 'TRF1'),
  ('AC', NULL, 'Cruzeiro do Sul', 'Cruzeiro do Sul', 'TRF1'),
  ('AM', NULL, 'Manaus', 'Manaus', 'TRF1'),
  ('AM', NULL, 'Tabatinga', 'Tabatinga', 'TRF1'),
  ('AP', NULL, 'Macapá', 'Macapá', 'TRF1'),
  ('BA', NULL, 'Salvador', 'Salvador', 'TRF1'),
  ('BA', NULL, 'Feira de Santana', 'Feira de Santana', 'TRF1'),
  ('BA', NULL, 'Ilhéus', 'Ilhéus', 'TRF1'),
  ('BA', NULL, 'Vitória da Conquista', 'Vitória da Conquista', 'TRF1'),
  ('BA', NULL, 'Barreiras', 'Barreiras', 'TRF1'),
  ('BA', NULL, 'Juazeiro', 'Juazeiro', 'TRF1'),
  ('BA', NULL, 'Eunápolis', 'Eunápolis', 'TRF1'),
  ('BA', NULL, 'Guanambi', 'Guanambi', 'TRF1'),
  ('BA', NULL, 'Itabuna', 'Itabuna', 'TRF1'),
  ('BA', NULL, 'Jequié', 'Jequié', 'TRF1'),
  ('DF', NULL, 'Brasília', 'Brasília', 'TRF1'),
  ('GO', NULL, 'Goiânia', 'Goiânia', 'TRF1'),
  ('GO', NULL, 'Anápolis', 'Anápolis', 'TRF1'),
  ('GO', NULL, 'Rio Verde', 'Rio Verde', 'TRF1'),
  ('GO', NULL, 'Luziânia', 'Luziânia', 'TRF1'),
  ('GO', NULL, 'Itumbiara', 'Itumbiara', 'TRF1'),
  ('MA', NULL, 'São Luís', 'São Luís', 'TRF1'),
  ('MA', NULL, 'Imperatriz', 'Imperatriz', 'TRF1'),
  ('MA', NULL, 'Caxias', 'Caxias', 'TRF1'),
  ('MA', NULL, 'Bacabal', 'Bacabal', 'TRF1'),
  ('MA', NULL, 'Balsas', 'Balsas', 'TRF1'),
  ('MA', NULL, 'Pinheiro', 'Pinheiro', 'TRF1'),
  ('MA', NULL, 'Santa Inês', 'Santa Inês', 'TRF1'),
  ('MA', NULL, 'Chapadinha', 'Chapadinha', 'TRF1'),
  ('MA', NULL, 'Presidente Dutra', 'Presidente Dutra', 'TRF1'),
  ('MT', NULL, 'Cuiabá', 'Cuiabá', 'TRF1'),
  ('MT', NULL, 'Rondonópolis', 'Rondonópolis', 'TRF1'),
  ('MT', NULL, 'Sinop', 'Sinop', 'TRF1'),
  ('MT', NULL, 'Cáceres', 'Cáceres', 'TRF1'),
  ('MT', NULL, 'Barra do Garças', 'Barra do Garças', 'TRF1'),
  ('PA', NULL, 'Belém', 'Belém', 'TRF1'),
  ('PA', NULL, 'Santarém', 'Santarém', 'TRF1'),
  ('PA', NULL, 'Marabá', 'Marabá', 'TRF1'),
  ('PA', NULL, 'Castanhal', 'Castanhal', 'TRF1'),
  ('PA', NULL, 'Altamira', 'Altamira', 'TRF1'),
  ('PA', NULL, 'Redenção', 'Redenção', 'TRF1'),
  ('PA', NULL, 'Paragominas', 'Paragominas', 'TRF1'),
  ('PA', NULL, 'Itaituba', 'Itaituba', 'TRF1'),
  ('PI', NULL, 'Teresina', 'Teresina', 'TRF1'),
  ('PI', NULL, 'Parnaíba', 'Parnaíba', 'TRF1'),
  ('PI', NULL, 'Picos', 'Picos', 'TRF1'),
  ('PI', NULL, 'Floriano', 'Floriano', 'TRF1'),
  ('RO', NULL, 'Porto Velho', 'Porto Velho', 'TRF1'),
  ('RO', NULL, 'Ji-Paraná', 'Ji-Paraná', 'TRF1'),
  ('RO', NULL, 'Vilhena', 'Vilhena', 'TRF1'),
  ('RO', NULL, 'Cacoal', 'Cacoal', 'TRF1'),
  ('RR', NULL, 'Boa Vista', 'Boa Vista', 'TRF1'),
  ('TO', NULL, 'Palmas', 'Palmas', 'TRF1'),
  ('TO', NULL, 'Araguaína', 'Araguaína', 'TRF1'),
  ('TO', NULL, 'Gurupi', 'Gurupi', 'TRF1'),
  ('MA', NULL, 'Lago da Pedra', 'Bacabal', 'TRF1')
on conflict (uf, municipio) do update
set
  subsecao = excluded.subsecao,
  trf = excluded.trf,
  municipio_ibge = coalesce(excluded.municipio_ibge, public.subsecoes_judiciarias.municipio_ibge);

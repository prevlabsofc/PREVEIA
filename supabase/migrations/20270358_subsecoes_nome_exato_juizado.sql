-- Campos de endereçamento forense exato (JEF) por município/subseção.

alter table public.subsecoes_judiciarias
  add column if not exists tem_subsecao boolean not null default true,
  add column if not exists nome_exato_do_juizado text null,
  add column if not exists secao_judiciaria_capital text null,
  add column if not exists a_confirmar_fernando boolean not null default false;

comment on column public.subsecoes_judiciarias.tem_subsecao is
  'Se false, o domicílio do autor não tem JEF próprio — usar juízo da sede em subsecao.';
comment on column public.subsecoes_judiciarias.nome_exato_do_juizado is
  'Linha de endereçamento (AO JUÍZO DO JUIZADO ESPECIAL FEDERAL CÍVEL…).';
comment on column public.subsecoes_judiciarias.secao_judiciaria_capital is
  'Rótulo da seção judiciária na capital do estado (TRF1).';
comment on column public.subsecoes_judiciarias.a_confirmar_fernando is
  'Redação do juizado pendente de validação pelo revisor jurídico.';

update public.subsecoes_judiciarias
set
  tem_subsecao = true,
  nome_exato_do_juizado = 'AO JUÍZO DO JUIZADO ESPECIAL FEDERAL CÍVEL DE MANAUS – SEÇÃO JUDICIÁRIA DO AMAZONAS',
  secao_judiciaria_capital = 'SEÇÃO JUDICIÁRIA DO AMAZONAS',
  a_confirmar_fernando = false
where uf = 'AM' and municipio = 'Manaus';

update public.subsecoes_judiciarias
set
  tem_subsecao = true,
  nome_exato_do_juizado = 'AO JUÍZO DO JUIZADO ESPECIAL FEDERAL CÍVEL ADJUNTO DA SUBSEÇÃO JUDICIÁRIA DE SANTARÉM/PA',
  secao_judiciaria_capital = 'SEÇÃO JUDICIÁRIA DO PARÁ',
  a_confirmar_fernando = false
where uf = 'PA' and municipio = 'Santarém';

insert into public.subsecoes_judiciarias (
  uf,
  municipio,
  subsecao,
  trf,
  tem_subsecao,
  nome_exato_do_juizado,
  secao_judiciaria_capital,
  a_confirmar_fernando
)
values (
  'AM',
  'Parintins',
  'Manaus',
  'TRF1',
  false,
  null,
  'SEÇÃO JUDICIÁRIA DO AMAZONAS',
  false
)
on conflict (uf, municipio) do update
set
  subsecao = excluded.subsecao,
  trf = excluded.trf,
  tem_subsecao = excluded.tem_subsecao,
  nome_exato_do_juizado = excluded.nome_exato_do_juizado,
  secao_judiciaria_capital = excluded.secao_judiciaria_capital,
  a_confirmar_fernando = excluded.a_confirmar_fernando;
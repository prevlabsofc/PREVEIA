-- =============================================================================
-- COPIAR NO SUPABASE SQL EDITOR (produção)
-- Colunas usadas pelo app mas AUSENTES na lista real confirmada de `lawyers`.
-- Até aplicar isto, o código faz soft-fail / default e NÃO depende destas colunas.
-- =============================================================================

-- Preferência de tema (UI)
alter table public.lawyers
  add column if not exists theme_preference text
  check (theme_preference is null or theme_preference in ('light', 'dark', 'system'));

comment on column public.lawyers.theme_preference is
  'Preferência de tema: light | dark | system. Default implícito: system.';

-- Estilo de petição
alter table public.lawyers
  add column if not exists estilo_peticao text;

update public.lawyers
   set estilo_peticao = 'moderno'
 where estilo_peticao is null;

alter table public.lawyers
  alter column estilo_peticao set default 'moderno';

do $$
begin
  alter table public.lawyers
    drop constraint if exists lawyers_estilo_peticao_check;
  alter table public.lawyers
    add constraint lawyers_estilo_peticao_check
    check (estilo_peticao in ('moderno', 'classico'));
exception when others then
  null;
end $$;

comment on column public.lawyers.estilo_peticao is
  'Padrão de formatação das petições: moderno ou classico.';

-- Progresso do tutorial (além de tutorial_concluido)
alter table public.lawyers
  add column if not exists tutorial_passo integer null;

alter table public.lawyers
  add column if not exists tutorial_minis jsonb not null default '{}'::jsonb;

comment on column public.lawyers.tutorial_passo is
  'Índice 0-based do último passo do tour principal.';

comment on column public.lawyers.tutorial_minis is
  'Mini-tours já vistos, ex.: {"ia": true}.';

-- Memória da IA (preferências)
alter table public.lawyers
  add column if not exists ia_aprender boolean not null default true;

alter table public.lawyers
  add column if not exists ia_compartilhar_memoria_escritorio boolean not null default false;

comment on column public.lawyers.ia_aprender is
  'Se true, a IA pode aprender preferências deste advogado.';

comment on column public.lawyers.ia_compartilhar_memoria_escritorio is
  'Se true, memória pode ser compartilhada no escritório.';

-- Endereço pessoal estruturado (além de cep/endereco/cidade/estado)
alter table public.lawyers
  add column if not exists endereco_cep text;

alter table public.lawyers
  add column if not exists endereco_logradouro text;

alter table public.lawyers
  add column if not exists endereco_numero text;

alter table public.lawyers
  add column if not exists endereco_complemento text;

alter table public.lawyers
  add column if not exists endereco_bairro text;

alter table public.lawyers
  add column if not exists endereco_cidade text;

alter table public.lawyers
  add column if not exists endereco_uf text;

-- Atuação sem sociedade (onboarding)
alter table public.lawyers
  add column if not exists atuo_sem_sociedade boolean default false;

comment on column public.lawyers.atuo_sem_sociedade is
  'Se true, atua como autônomo (sem nome de sociedade na petição).';

-- Marple — Revisão do modelo antes de clonar (item 7)
-- Sessões de revisão + itens com auditoria de aprovação + suporte a rollback.

-- ============================================================================
-- 1) Sessões de revisão
-- ============================================================================

create table if not exists public.modelos_pessoais_revisoes (
  id uuid primary key default gen_random_uuid(),
  modelo_id uuid references public.modelos_pessoais(id) on delete cascade,
  lawyer_id uuid not null references public.lawyers(id) on delete cascade,
  status text not null default 'aberta',
  texto_analisado text,
  itens_encontrados integer not null default 0,
  mensagem_vazia text,
  origem text not null default 'upload',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'modelos_pessoais_revisoes_status_check'
  ) then
    alter table public.modelos_pessoais_revisoes
      add constraint modelos_pessoais_revisoes_status_check
      check (status in ('aberta', 'concluida', 'descartada'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'modelos_pessoais_revisoes_origem_check'
  ) then
    alter table public.modelos_pessoais_revisoes
      add constraint modelos_pessoais_revisoes_origem_check
      check (origem in ('upload', 'meus_modelos', 'reabrir'));
  end if;
end $$;

create index if not exists modelos_pessoais_revisoes_modelo_idx
  on public.modelos_pessoais_revisoes (modelo_id, created_at desc);

create index if not exists modelos_pessoais_revisoes_lawyer_idx
  on public.modelos_pessoais_revisoes (lawyer_id, created_at desc);

comment on table public.modelos_pessoais_revisoes is
  'Sessões de revisão por IA do modelo pessoal. modelo_id pode ser null até o save.';

-- ============================================================================
-- 2) Itens da revisão (com auditoria de quem aprovou)
-- ============================================================================

create table if not exists public.modelos_pessoais_revisao_itens (
  id uuid primary key default gen_random_uuid(),
  revisao_id uuid not null references public.modelos_pessoais_revisoes(id) on delete cascade,
  chave_local text,
  gravidade text not null,
  trecho text not null default '',
  problema text not null,
  sugestao text not null default '',
  motivo text not null default '',
  incerto boolean not null default false,
  status text not null default 'pendente',
  aprovado_por uuid references public.lawyers(id) on delete set null,
  aprovado_em timestamptz,
  versao_aplicada integer,
  ordem integer not null default 0,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'modelos_pessoais_revisao_itens_gravidade_check'
  ) then
    alter table public.modelos_pessoais_revisao_itens
      add constraint modelos_pessoais_revisao_itens_gravidade_check
      check (gravidade in ('erro', 'atencao', 'forma'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'modelos_pessoais_revisao_itens_status_check'
  ) then
    alter table public.modelos_pessoais_revisao_itens
      add constraint modelos_pessoais_revisao_itens_status_check
      check (status in ('pendente', 'corrigido', 'ignorado'));
  end if;
end $$;

create index if not exists modelos_pessoais_revisao_itens_revisao_idx
  on public.modelos_pessoais_revisao_itens (revisao_id, ordem);

create index if not exists modelos_pessoais_revisao_itens_aprovado_idx
  on public.modelos_pessoais_revisao_itens (aprovado_por, aprovado_em desc)
  where aprovado_por is not null;

comment on table public.modelos_pessoais_revisao_itens is
  'Achados da revisão. Correção só após aprovação explícita do advogado (auditoria).';

-- ============================================================================
-- 3) Colunas extras nas versões (para rollback fiel)
-- ============================================================================

alter table public.modelos_pessoais_versoes
  add column if not exists preview_original text;

alter table public.modelos_pessoais_versoes
  add column if not exists origem_evento text;

comment on column public.modelos_pessoais_versoes.origem_evento is
  'aprovacao | revisao_correcao | rollback | atualizacao';

-- ============================================================================
-- 4) RLS
-- ============================================================================

alter table public.modelos_pessoais_revisoes enable row level security;
alter table public.modelos_pessoais_revisao_itens enable row level security;

grant select, insert, update, delete on public.modelos_pessoais_revisoes to authenticated;
grant select, insert, update, delete on public.modelos_pessoais_revisao_itens to authenticated;

drop policy if exists modelos_pessoais_revisoes_select on public.modelos_pessoais_revisoes;
create policy modelos_pessoais_revisoes_select on public.modelos_pessoais_revisoes
  for select to authenticated
  using (
    lawyer_id = auth.uid()
    or (
      modelo_id is not null
      and exists (
        select 1 from public.modelos_pessoais m
        where m.id = modelo_id
          and (
            coalesce(m.autor_id, m.lawyer_id) = auth.uid()
            or (
              m.visibilidade = 'escritorio'
              and m.office_id is not null
              and public.is_office_member(m.office_id)
            )
          )
      )
    )
  );

drop policy if exists modelos_pessoais_revisoes_insert on public.modelos_pessoais_revisoes;
create policy modelos_pessoais_revisoes_insert on public.modelos_pessoais_revisoes
  for insert to authenticated
  with check (lawyer_id = auth.uid());

drop policy if exists modelos_pessoais_revisoes_update on public.modelos_pessoais_revisoes;
create policy modelos_pessoais_revisoes_update on public.modelos_pessoais_revisoes
  for update to authenticated
  using (lawyer_id = auth.uid())
  with check (lawyer_id = auth.uid());

drop policy if exists modelos_pessoais_revisoes_delete on public.modelos_pessoais_revisoes;
create policy modelos_pessoais_revisoes_delete on public.modelos_pessoais_revisoes
  for delete to authenticated
  using (lawyer_id = auth.uid());

drop policy if exists modelos_pessoais_revisao_itens_select on public.modelos_pessoais_revisao_itens;
create policy modelos_pessoais_revisao_itens_select on public.modelos_pessoais_revisao_itens
  for select to authenticated
  using (
    exists (
      select 1 from public.modelos_pessoais_revisoes r
      where r.id = revisao_id
        and (
          r.lawyer_id = auth.uid()
          or (
            r.modelo_id is not null
            and exists (
              select 1 from public.modelos_pessoais m
              where m.id = r.modelo_id
                and (
                  coalesce(m.autor_id, m.lawyer_id) = auth.uid()
                  or (
                    m.visibilidade = 'escritorio'
                    and m.office_id is not null
                    and public.is_office_member(m.office_id)
                  )
                )
            )
          )
        )
    )
  );

drop policy if exists modelos_pessoais_revisao_itens_insert on public.modelos_pessoais_revisao_itens;
create policy modelos_pessoais_revisao_itens_insert on public.modelos_pessoais_revisao_itens
  for insert to authenticated
  with check (
    exists (
      select 1 from public.modelos_pessoais_revisoes r
      where r.id = revisao_id and r.lawyer_id = auth.uid()
    )
  );

drop policy if exists modelos_pessoais_revisao_itens_update on public.modelos_pessoais_revisao_itens;
create policy modelos_pessoais_revisao_itens_update on public.modelos_pessoais_revisao_itens
  for update to authenticated
  using (
    exists (
      select 1 from public.modelos_pessoais_revisoes r
      where r.id = revisao_id and r.lawyer_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.modelos_pessoais_revisoes r
      where r.id = revisao_id and r.lawyer_id = auth.uid()
    )
  );

drop policy if exists modelos_pessoais_revisao_itens_delete on public.modelos_pessoais_revisao_itens;
create policy modelos_pessoais_revisao_itens_delete on public.modelos_pessoais_revisao_itens
  for delete to authenticated
  using (
    exists (
      select 1 from public.modelos_pessoais_revisoes r
      where r.id = revisao_id and r.lawyer_id = auth.uid()
    )
  );

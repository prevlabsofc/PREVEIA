-- Marple / PrevEIA — Honorários por cliente/contrato
-- Saem do cadastro do advogado (lawyers.honorarios_pct / fee_percent permanecem
-- como colunas legadas, sem escrita nova na UI) e passam a viver em contract_fees.

create table if not exists public.contract_fees (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  -- Opcional: vínculo a um documento/contrato gerado (próximas tarefas).
  contract_id uuid references public.documents(id) on delete set null,
  etapa text not null,
  tipo text,
  valor numeric,
  descricao text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contract_fees_etapa_check
    check (etapa in ('inicial', 'intermediario', 'final')),
  constraint contract_fees_tipo_check
    check (tipo is null or tipo in ('percentual', 'fixo'))
);

comment on table public.contract_fees is
  'Honorários iniciais/intermediários/finais por cliente (e opcionalmente por contrato gerado).';
comment on column public.contract_fees.etapa is
  'inicial | intermediario | final';
comment on column public.contract_fees.tipo is
  'percentual | fixo (nullable quando o bloco ainda não foi preenchido)';
comment on column public.contract_fees.valor is
  'Percentual (ex.: 30) ou valor fixo em reais (ex.: 1500.00), conforme tipo';
comment on column public.contract_fees.descricao is
  'Condição/descrição (ex.: sobre atrasados, na assinatura, êxito)';

-- Uma linha por etapa no nível do cliente (contract_id nulo).
-- Quando houver contrato gerado, permite uma linha por etapa por contrato.
create unique index if not exists contract_fees_client_etapa_sem_contrato_uidx
  on public.contract_fees (client_id, etapa)
  where contract_id is null;

create unique index if not exists contract_fees_contract_etapa_uidx
  on public.contract_fees (contract_id, etapa)
  where contract_id is not null;

create index if not exists contract_fees_client_id_idx
  on public.contract_fees (client_id);

create index if not exists contract_fees_contract_id_idx
  on public.contract_fees (contract_id)
  where contract_id is not null;

alter table public.contract_fees enable row level security;

grant select, insert, update, delete on public.contract_fees to authenticated;

-- SELECT: dono do cliente ou membro do mesmo escritório.
drop policy if exists contract_fees_select on public.contract_fees;
create policy contract_fees_select on public.contract_fees
  for select to authenticated
  using (
    exists (
      select 1
        from public.clients c
        join public.lawyers dono on dono.id = c.lawyer_id
        join public.lawyers eu on eu.id = auth.uid()
       where c.id = contract_fees.client_id
         and (
           c.lawyer_id = auth.uid()
           or (
             dono.office_id is not null
             and eu.office_id is not null
             and dono.office_id = eu.office_id
           )
         )
    )
  );

drop policy if exists contract_fees_insert on public.contract_fees;
create policy contract_fees_insert on public.contract_fees
  for insert to authenticated
  with check (
    exists (
      select 1
        from public.clients c
        join public.lawyers dono on dono.id = c.lawyer_id
        join public.lawyers eu on eu.id = auth.uid()
       where c.id = contract_fees.client_id
         and (
           c.lawyer_id = auth.uid()
           or (
             dono.office_id is not null
             and eu.office_id is not null
             and dono.office_id = eu.office_id
           )
         )
    )
  );

drop policy if exists contract_fees_update on public.contract_fees;
create policy contract_fees_update on public.contract_fees
  for update to authenticated
  using (
    exists (
      select 1
        from public.clients c
        join public.lawyers dono on dono.id = c.lawyer_id
        join public.lawyers eu on eu.id = auth.uid()
       where c.id = contract_fees.client_id
         and (
           c.lawyer_id = auth.uid()
           or (
             dono.office_id is not null
             and eu.office_id is not null
             and dono.office_id = eu.office_id
           )
         )
    )
  )
  with check (
    exists (
      select 1
        from public.clients c
        join public.lawyers dono on dono.id = c.lawyer_id
        join public.lawyers eu on eu.id = auth.uid()
       where c.id = contract_fees.client_id
         and (
           c.lawyer_id = auth.uid()
           or (
             dono.office_id is not null
             and eu.office_id is not null
             and dono.office_id = eu.office_id
           )
         )
    )
  );

drop policy if exists contract_fees_delete on public.contract_fees;
create policy contract_fees_delete on public.contract_fees
  for delete to authenticated
  using (
    exists (
      select 1
        from public.clients c
        join public.lawyers dono on dono.id = c.lawyer_id
        join public.lawyers eu on eu.id = auth.uid()
       where c.id = contract_fees.client_id
         and (
           c.lawyer_id = auth.uid()
           or (
             dono.office_id is not null
             and eu.office_id is not null
             and dono.office_id = eu.office_id
           )
         )
    )
  );

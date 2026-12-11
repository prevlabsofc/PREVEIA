-- Marple — Módulo Financeiro completo
-- Tabelas, RLS (user_has_office_permission / can), cargo "Financeiro",
-- storage de comprovantes, sync de status e avisos de vencimento/atraso.
-- Idempotente.

-- ============================================================================
-- 1) Categorias financeiras
-- ============================================================================

create table if not exists public.finance_categories (
  id uuid primary key default gen_random_uuid(),
  office_id uuid not null references public.offices(id) on delete cascade,
  nome text not null,
  tipo text not null default 'ambos',
  cor text not null default '#D4AF37',
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  constraint finance_categories_nome_not_blank check (length(trim(nome)) > 0),
  constraint finance_categories_tipo_check check (tipo in ('entrada', 'saida', 'ambos'))
);

create unique index if not exists finance_categories_office_nome_uidx
  on public.finance_categories (office_id, lower(nome));

create index if not exists finance_categories_office_id_idx
  on public.finance_categories (office_id);

comment on table public.finance_categories is
  'Categorias de lançamentos financeiros do escritório.';

-- ============================================================================
-- 2) Lançamentos financeiros
-- ============================================================================

create table if not exists public.finance_lancamentos (
  id uuid primary key default gen_random_uuid(),
  office_id uuid not null references public.offices(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  contract_fee_id uuid references public.contract_fees(id) on delete set null,
  lawyer_id uuid references public.lawyers(id) on delete set null,
  created_by uuid references public.lawyers(id) on delete set null,
  tipo text not null default 'entrada',
  origem text not null default 'manual',
  etapa text,
  descricao text,
  valor numeric not null default 0,
  status text not null default 'a_receber',
  vencimento date,
  pago_em timestamptz,
  forma_pagamento text,
  categoria_id uuid references public.finance_categories(id) on delete set null,
  comprovante_path text,
  comprovante_nome text,
  valor_base_calculo numeric,
  percentual_aplicado numeric,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finance_lancamentos_tipo_check
    check (tipo in ('entrada', 'saida')),
  constraint finance_lancamentos_origem_check
    check (origem in ('honorario', 'manual', 'exito')),
  constraint finance_lancamentos_etapa_check
    check (etapa is null or etapa in ('inicial', 'intermediario', 'final')),
  constraint finance_lancamentos_status_check
    check (status in ('a_receber', 'pago', 'atrasado', 'cancelado')),
  constraint finance_lancamentos_valor_check
    check (valor >= 0)
);

create index if not exists finance_lancamentos_office_id_idx
  on public.finance_lancamentos (office_id);

create index if not exists finance_lancamentos_client_id_idx
  on public.finance_lancamentos (client_id)
  where client_id is not null;

create index if not exists finance_lancamentos_lawyer_id_idx
  on public.finance_lancamentos (lawyer_id)
  where lawyer_id is not null;

create index if not exists finance_lancamentos_status_idx
  on public.finance_lancamentos (office_id, status);

create index if not exists finance_lancamentos_vencimento_idx
  on public.finance_lancamentos (office_id, vencimento)
  where status in ('a_receber', 'atrasado');

create index if not exists finance_lancamentos_periodo_idx
  on public.finance_lancamentos (office_id, created_at desc);

-- Evita duplicar honorário gerado a partir do mesmo contract_fee
create unique index if not exists finance_lancamentos_contract_fee_uidx
  on public.finance_lancamentos (office_id, contract_fee_id)
  where contract_fee_id is not null
    and origem = 'honorario'
    and status <> 'cancelado';

-- Um lançamento de êxito ativo por cliente
create unique index if not exists finance_lancamentos_exito_client_uidx
  on public.finance_lancamentos (office_id, client_id)
  where origem = 'exito'
    and client_id is not null
    and status <> 'cancelado';

comment on table public.finance_lancamentos is
  'Lançamentos financeiros: honorários (contrato), êxito e manuais (entrada/saída).';

-- ============================================================================
-- 3) updated_at automático
-- ============================================================================

create or replace function public.trg_finance_lancamentos_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists finance_lancamentos_updated_at on public.finance_lancamentos;
create trigger finance_lancamentos_updated_at
  before update on public.finance_lancamentos
  for each row
  execute function public.trg_finance_lancamentos_updated_at();

-- ============================================================================
-- 4) Seed de categorias padrão por escritório
-- ============================================================================

create or replace function public.ensure_finance_default_categories(p_office_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_office_id is null then
    return;
  end if;

  insert into public.finance_categories (office_id, nome, tipo, cor, is_system)
  select p_office_id, v.nome, v.tipo, v.cor, true
    from (
      values
        ('Honorários'::text, 'entrada'::text, '#D4AF37'::text),
        ('Êxito', 'entrada', '#22C55E'),
        ('Custas processuais', 'saida', '#F59E0B'),
        ('Despesas operacionais', 'saida', '#EF4444'),
        ('Outros', 'ambos', '#6B7280')
    ) as v(nome, tipo, cor)
   where not exists (
     select 1 from public.finance_categories c
      where c.office_id = p_office_id
        and lower(c.nome) = lower(v.nome)
   );
end;
$$;

revoke all on function public.ensure_finance_default_categories(uuid) from public, anon;
grant execute on function public.ensure_finance_default_categories(uuid) to authenticated;

-- ============================================================================
-- 5) Cargo padrão "Financeiro" + permissão access_financeiro
-- ============================================================================

create or replace function public.default_role_permissions(p_slug text)
returns jsonb
language sql
immutable
as $$
  select case p_slug
    when 'ceo' then jsonb_build_object(
      'edit_office', true,
      'invite_members', true,
      'create_assign_tasks', true,
      'view_all_tasks', true,
      'generate_petitions', true,
      'generate_contracts', true,
      'view_all_clients', true,
      'access_controladoria', true,
      'access_financeiro', true
    )
    when 'gestor' then jsonb_build_object(
      'edit_office', false,
      'invite_members', true,
      'create_assign_tasks', true,
      'view_all_tasks', true,
      'generate_petitions', true,
      'generate_contracts', true,
      'view_all_clients', true,
      'access_controladoria', true,
      'access_financeiro', false
    )
    when 'advogado' then jsonb_build_object(
      'edit_office', false,
      'invite_members', false,
      'create_assign_tasks', false,
      'view_all_tasks', false,
      'generate_petitions', true,
      'generate_contracts', true,
      'view_all_clients', false,
      'access_controladoria', false,
      'access_financeiro', false
    )
    when 'estagiario' then jsonb_build_object(
      'edit_office', false,
      'invite_members', false,
      'create_assign_tasks', false,
      'view_all_tasks', false,
      'generate_petitions', true,
      'generate_contracts', false,
      'view_all_clients', false,
      'access_controladoria', false,
      'access_financeiro', false
    )
    when 'assistente' then jsonb_build_object(
      'edit_office', false,
      'invite_members', false,
      'create_assign_tasks', false,
      'view_all_tasks', true,
      'generate_petitions', false,
      'generate_contracts', false,
      'view_all_clients', true,
      'access_controladoria', false,
      'access_financeiro', false
    )
    when 'financeiro' then jsonb_build_object(
      'edit_office', false,
      'invite_members', false,
      'create_assign_tasks', true,
      'view_all_tasks', true,
      'generate_petitions', false,
      'generate_contracts', true,
      'view_all_clients', true,
      'access_controladoria', true,
      'access_financeiro', true
    )
    else '{}'::jsonb
  end;
$$;

create or replace function public.ensure_office_default_roles(p_office_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ceo_id uuid;
  v_adv_id uuid;
begin
  if p_office_id is null then
    return;
  end if;

  insert into public.office_roles (office_id, nome, cor, nivel, permissoes, is_system)
  select p_office_id, v.nome, v.cor, v.nivel, v.permissoes, v.is_system
    from (
      values
        ('CEO / Dono'::text, '#D4AF37'::text, 100, public.default_role_permissions('ceo'), true),
        ('Gestor', '#3B82F6', 80, public.default_role_permissions('gestor'), false),
        ('Advogado', '#10B981', 50, public.default_role_permissions('advogado'), false),
        ('Estagiário', '#8B5CF6', 20, public.default_role_permissions('estagiario'), false),
        ('Assistente', '#F59E0B', 30, public.default_role_permissions('assistente'), false),
        ('Financeiro', '#14B8A6', 60, public.default_role_permissions('financeiro'), false)
    ) as v(nome, cor, nivel, permissoes, is_system)
   where not exists (
     select 1 from public.office_roles r
      where r.office_id = p_office_id
        and lower(r.nome) = lower(v.nome)
   );

  if not exists (
    select 1 from public.office_roles
     where office_id = p_office_id and is_system = true
  ) then
    insert into public.office_roles (office_id, nome, cor, nivel, permissoes, is_system)
    values (p_office_id, 'CEO / Dono', '#D4AF37', 100, public.default_role_permissions('ceo'), true);
  end if;

  select id into v_ceo_id
    from public.office_roles
   where office_id = p_office_id and is_system = true
   order by nivel desc
   limit 1;

  select id into v_adv_id
    from public.office_roles
   where office_id = p_office_id and lower(nome) = 'advogado'
   limit 1;

  if v_adv_id is null then
    select id into v_adv_id
      from public.office_roles
     where office_id = p_office_id and is_system = false
     order by nivel desc
     limit 1;
  end if;

  update public.office_members om
     set role_id = v_ceo_id
   where om.office_id = p_office_id
     and om.role = 'dono'
     and (om.role_id is null or om.role_id <> v_ceo_id);

  if v_adv_id is not null then
    update public.office_members om
       set role_id = v_adv_id
     where om.office_id = p_office_id
       and om.role <> 'dono'
       and om.role_id is null;
  end if;

  perform public.ensure_finance_default_categories(p_office_id);
end;
$$;

revoke all on function public.ensure_office_default_roles(uuid) from public, anon;
grant execute on function public.ensure_office_default_roles(uuid) to authenticated;

-- Backfill cargo Financeiro + categorias em escritórios existentes
do $$
declare
  r record;
begin
  for r in select id from public.offices loop
    perform public.ensure_office_default_roles(r.id);
  end loop;
end $$;

-- ============================================================================
-- 6) Helper can() — alias de user_has_office_permission (RLS)
-- ============================================================================

create or replace function public.can(
  p_permission text,
  p_office_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.user_has_office_permission(p_permission, p_office_id);
$$;

revoke all on function public.can(text, uuid) from public, anon;
grant execute on function public.can(text, uuid) to authenticated;

-- ============================================================================
-- 7) RLS
-- ============================================================================

alter table public.finance_categories enable row level security;
alter table public.finance_lancamentos enable row level security;

grant select, insert, update, delete on public.finance_categories to authenticated;
grant select, insert, update, delete on public.finance_lancamentos to authenticated;

-- Categorias
drop policy if exists finance_categories_select on public.finance_categories;
create policy finance_categories_select on public.finance_categories
  for select to authenticated
  using (
    public.is_office_member(office_id)
    and public.can('access_financeiro', office_id)
  );

drop policy if exists finance_categories_insert on public.finance_categories;
create policy finance_categories_insert on public.finance_categories
  for insert to authenticated
  with check (
    public.is_office_member(office_id)
    and public.can('access_financeiro', office_id)
  );

drop policy if exists finance_categories_update on public.finance_categories;
create policy finance_categories_update on public.finance_categories
  for update to authenticated
  using (
    public.is_office_member(office_id)
    and public.can('access_financeiro', office_id)
  )
  with check (
    public.is_office_member(office_id)
    and public.can('access_financeiro', office_id)
  );

drop policy if exists finance_categories_delete on public.finance_categories;
create policy finance_categories_delete on public.finance_categories
  for delete to authenticated
  using (
    public.is_office_member(office_id)
    and public.can('access_financeiro', office_id)
    and is_system = false
  );

-- Lançamentos
drop policy if exists finance_lancamentos_select on public.finance_lancamentos;
create policy finance_lancamentos_select on public.finance_lancamentos
  for select to authenticated
  using (
    public.is_office_member(office_id)
    and public.can('access_financeiro', office_id)
  );

drop policy if exists finance_lancamentos_insert on public.finance_lancamentos;
create policy finance_lancamentos_insert on public.finance_lancamentos
  for insert to authenticated
  with check (
    public.is_office_member(office_id)
    and public.can('access_financeiro', office_id)
  );

drop policy if exists finance_lancamentos_update on public.finance_lancamentos;
create policy finance_lancamentos_update on public.finance_lancamentos
  for update to authenticated
  using (
    public.is_office_member(office_id)
    and public.can('access_financeiro', office_id)
  )
  with check (
    public.is_office_member(office_id)
    and public.can('access_financeiro', office_id)
  );

drop policy if exists finance_lancamentos_delete on public.finance_lancamentos;
create policy finance_lancamentos_delete on public.finance_lancamentos
  for delete to authenticated
  using (
    public.is_office_member(office_id)
    and public.can('access_financeiro', office_id)
  );

-- ============================================================================
-- 8) Sync status atrasado + avisos de vencimento
-- ============================================================================

create or replace function public.finance_sync_atrasados(p_office_id uuid default null)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count int := 0;
begin
  update public.finance_lancamentos
     set status = 'atrasado',
         updated_at = now()
   where status = 'a_receber'
     and vencimento is not null
     and vencimento < current_date
     and (p_office_id is null or office_id = p_office_id);

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.finance_sync_atrasados(uuid) from public, anon;
grant execute on function public.finance_sync_atrasados(uuid) to authenticated;

create or replace function public.finance_notify_vencimentos(p_office_id uuid default null)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  r record;
  m record;
  v_count int := 0;
  v_titulo text;
  v_corpo text;
  v_tipo text;
  v_ref text;
begin
  perform public.finance_sync_atrasados(p_office_id);

  for r in
    select fl.*, c.name as client_name
      from public.finance_lancamentos fl
      left join public.clients c on c.id = fl.client_id
     where fl.status in ('a_receber', 'atrasado')
       and fl.vencimento is not null
       and fl.tipo = 'entrada'
       and (
         fl.vencimento < current_date
         or fl.vencimento <= (current_date + 3)
       )
       and (p_office_id is null or fl.office_id = p_office_id)
  loop
    if r.vencimento < current_date then
      v_tipo := 'financeiro_atraso';
      v_titulo := 'Honorário em atraso';
      v_corpo := format(
        '%s — R$ %s (vencimento %s)',
        coalesce(nullif(trim(r.descricao), ''), coalesce(r.client_name, 'Lançamento')),
        to_char(r.valor, 'FM999999990.00'),
        to_char(r.vencimento, 'DD/MM/YYYY')
      );
      v_ref := 'fin-atraso-' || r.id::text || '-' || to_char(current_date, 'YYYYMMDD');
    else
      v_tipo := 'financeiro_vencimento';
      v_titulo := 'Vencimento próximo';
      v_corpo := format(
        '%s — R$ %s (vence em %s)',
        coalesce(nullif(trim(r.descricao), ''), coalesce(r.client_name, 'Lançamento')),
        to_char(r.valor, 'FM999999990.00'),
        to_char(r.vencimento, 'DD/MM/YYYY')
      );
      v_ref := 'fin-venc-' || r.id::text || '-' || to_char(r.vencimento, 'YYYYMMDD');
    end if;

    for m in
      select om.lawyer_id
        from public.office_members om
        left join public.office_roles ro on ro.id = om.role_id
       where om.office_id = r.office_id
         and (
           om.role = 'dono'
           or coalesce((ro.permissoes ->> 'access_financeiro')::boolean, false)
           or exists (
             select 1
               from public.member_permission_overrides mpo
              where mpo.office_id = r.office_id
                and mpo.user_id = om.lawyer_id
                and mpo.permissao = 'access_financeiro'
                and mpo.valor = true
           )
           or om.lawyer_id = r.lawyer_id
         )
         and not exists (
           select 1
             from public.member_permission_overrides mpo
            where mpo.office_id = r.office_id
              and mpo.user_id = om.lawyer_id
              and mpo.permissao = 'access_financeiro'
              and mpo.valor = false
         )
    loop
      -- Evita spam diário: mesma ref_id
      if not exists (
        select 1 from public.notifications n
         where n.user_id = m.lawyer_id
           and n.ref_id = v_ref
           and n.ocultada_em is null
      ) then
        perform public.criar_notificacao(
          m.lawyer_id,
          v_titulo,
          v_tipo,
          v_corpo,
          '/financeiro',
          r.office_id,
          null,
          v_ref,
          'sistema',
          null,
          'done',
          100,
          jsonb_build_object(
            'lancamento_id', r.id,
            'status', r.status,
            'vencimento', r.vencimento
          )
        );
        v_count := v_count + 1;
      end if;
    end loop;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.finance_notify_vencimentos(uuid) from public, anon;
grant execute on function public.finance_notify_vencimentos(uuid) to authenticated;

-- ============================================================================
-- 9) Gerar honorários a partir de contract_fees (valores fixos)
-- ============================================================================

create or replace function public.finance_sync_honorarios_contrato(
  p_office_id uuid,
  p_client_id uuid default null
)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  r record;
  v_count int := 0;
  v_cat uuid;
  v_lawyer uuid;
  v_office uuid;
  v_desc text;
begin
  if p_office_id is null then
    return 0;
  end if;

  if not public.can('access_financeiro', p_office_id) then
    raise exception 'Sem permissão para acessar financeiro';
  end if;

  perform public.ensure_finance_default_categories(p_office_id);

  select id into v_cat
    from public.finance_categories
   where office_id = p_office_id
     and lower(nome) = 'honorários'
   limit 1;

  for r in
    select cf.*, c.lawyer_id as client_lawyer_id, c.assigned_lawyer_id, c.name as client_name,
           dono.office_id as client_office_id
      from public.contract_fees cf
      join public.clients c on c.id = cf.client_id
      join public.lawyers dono on dono.id = c.lawyer_id
     where dono.office_id = p_office_id
       and cf.tipo = 'fixo'
       and cf.valor is not null
       and cf.valor > 0
       and (p_client_id is null or cf.client_id = p_client_id)
       and not exists (
         select 1 from public.finance_lancamentos fl
          where fl.office_id = p_office_id
            and fl.contract_fee_id = cf.id
            and fl.origem = 'honorario'
            and fl.status <> 'cancelado'
       )
  loop
    v_lawyer := coalesce(r.assigned_lawyer_id, r.client_lawyer_id);
    v_desc := coalesce(
      nullif(trim(r.descricao), ''),
      case r.etapa
        when 'inicial' then 'Honorários iniciais'
        when 'intermediario' then 'Honorários intermediários'
        when 'final' then 'Honorários finais'
        else 'Honorários'
      end
    ) || coalesce(' — ' || nullif(trim(r.client_name), ''), '');

    insert into public.finance_lancamentos (
      office_id, client_id, contract_fee_id, lawyer_id, created_by,
      tipo, origem, etapa, descricao, valor, status, vencimento,
      forma_pagamento, categoria_id, meta
    ) values (
      p_office_id,
      r.client_id,
      r.id,
      v_lawyer,
      auth.uid(),
      'entrada',
      'honorario',
      r.etapa,
      v_desc,
      r.valor,
      'a_receber',
      (current_date + 30),
      null,
      v_cat,
      jsonb_build_object('fee_tipo', r.tipo, 'synced_from', 'contract_fees')
    );
    v_count := v_count + 1;
  end loop;

  perform public.finance_sync_atrasados(p_office_id);
  return v_count;
end;
$$;

revoke all on function public.finance_sync_honorarios_contrato(uuid, uuid) from public, anon;
grant execute on function public.finance_sync_honorarios_contrato(uuid, uuid) to authenticated;

-- ============================================================================
-- 10) Lançar êxito (percentual sobre atrasados)
-- ============================================================================

create or replace function public.finance_lancar_exito(
  p_client_id uuid,
  p_valor_atrasados numeric,
  p_vencimento date default null,
  p_forma_pagamento text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_office uuid;
  v_fee public.contract_fees%rowtype;
  v_client public.clients%rowtype;
  v_pct numeric;
  v_valor numeric;
  v_cat uuid;
  v_id uuid;
  v_lawyer uuid;
begin
  if p_client_id is null then
    raise exception 'Cliente obrigatório';
  end if;
  if p_valor_atrasados is null or p_valor_atrasados < 0 then
    raise exception 'Informe o valor dos atrasados (>= 0)';
  end if;

  select c.* into v_client
    from public.clients c
   where c.id = p_client_id;

  if not found then
    raise exception 'Cliente não encontrado';
  end if;

  select l.office_id into v_office
    from public.lawyers l
   where l.id = v_client.lawyer_id;

  if v_office is null then
    raise exception 'Cliente sem escritório';
  end if;

  if not public.can('access_financeiro', v_office) then
    raise exception 'Sem permissão para acessar financeiro';
  end if;

  -- Honorários finais (preferência: percentual)
  select * into v_fee
    from public.contract_fees cf
   where cf.client_id = p_client_id
     and cf.contract_id is null
     and cf.etapa = 'final'
   order by case when cf.tipo = 'percentual' then 0 else 1 end
   limit 1;

  if not found or v_fee.valor is null then
    raise exception 'Cadastre os honorários finais em Dados de contrato';
  end if;

  if v_fee.tipo = 'percentual' then
    v_pct := v_fee.valor;
    v_valor := round((p_valor_atrasados * v_pct / 100.0)::numeric, 2);
  elsif v_fee.tipo = 'fixo' then
    v_pct := null;
    v_valor := v_fee.valor;
  else
    raise exception 'Tipo de honorário final inválido';
  end if;

  if exists (
    select 1 from public.finance_lancamentos fl
     where fl.office_id = v_office
       and fl.client_id = p_client_id
       and fl.origem = 'exito'
       and fl.status <> 'cancelado'
  ) then
    raise exception 'Já existe lançamento de êxito para este cliente';
  end if;

  perform public.ensure_finance_default_categories(v_office);

  select id into v_cat
    from public.finance_categories
   where office_id = v_office and lower(nome) = 'êxito'
   limit 1;

  v_lawyer := coalesce(v_client.assigned_lawyer_id, v_client.lawyer_id);

  insert into public.finance_lancamentos (
    office_id, client_id, contract_fee_id, lawyer_id, created_by,
    tipo, origem, etapa, descricao, valor, status, vencimento,
    forma_pagamento, categoria_id, valor_base_calculo, percentual_aplicado, meta
  ) values (
    v_office,
    p_client_id,
    v_fee.id,
    v_lawyer,
    auth.uid(),
    'entrada',
    'exito',
    'final',
    coalesce(
      nullif(trim(v_fee.descricao), ''),
      'Honorários finais (êxito)'
    ) || ' — ' || coalesce(v_client.name, 'Cliente'),
    v_valor,
    'a_receber',
    coalesce(p_vencimento, current_date + 30),
    p_forma_pagamento,
    v_cat,
    p_valor_atrasados,
    v_pct,
    jsonb_build_object(
      'fee_tipo', v_fee.tipo,
      'valor_atrasados', p_valor_atrasados,
      'beneficio_concedido', true
    )
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.finance_lancar_exito(uuid, numeric, date, text) from public, anon;
grant execute on function public.finance_lancar_exito(uuid, numeric, date, text) to authenticated;

-- ============================================================================
-- 11) Storage de comprovantes
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'finance-comprovantes',
  'finance-comprovantes',
  false,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'application/pdf']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists finance_comprovantes_select on storage.objects;
create policy finance_comprovantes_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'finance-comprovantes'
    and public.can(
      'access_financeiro',
      nullif(split_part(name, '/', 1), '')::uuid
    )
  );

drop policy if exists finance_comprovantes_insert on storage.objects;
create policy finance_comprovantes_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'finance-comprovantes'
    and public.can(
      'access_financeiro',
      nullif(split_part(name, '/', 1), '')::uuid
    )
  );

drop policy if exists finance_comprovantes_update on storage.objects;
create policy finance_comprovantes_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'finance-comprovantes'
    and public.can(
      'access_financeiro',
      nullif(split_part(name, '/', 1), '')::uuid
    )
  )
  with check (
    bucket_id = 'finance-comprovantes'
    and public.can(
      'access_financeiro',
      nullif(split_part(name, '/', 1), '')::uuid
    )
  );

drop policy if exists finance_comprovantes_delete on storage.objects;
create policy finance_comprovantes_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'finance-comprovantes'
    and public.can(
      'access_financeiro',
      nullif(split_part(name, '/', 1), '')::uuid
    )
  );

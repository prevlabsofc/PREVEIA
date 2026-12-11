-- Cota por escopo (office|user), consumo atômico e rate limit de mensagens/hora no banco.
-- NÃO edita 20261228; aplica sobre cota_uso / cota_pacotes existentes.
-- Fonte de verdade de números: lib/planos/limites.ts

-- ---------------------------------------------------------------------------
-- 1) cota_uso: coluna escopo + user_id nullable + uniques parciais
-- ---------------------------------------------------------------------------

alter table public.cota_uso
  add column if not exists escopo text;

update public.cota_uso
   set escopo = 'user'
 where escopo is null;

alter table public.cota_uso
  alter column escopo set default 'user';

alter table public.cota_uso
  alter column escopo set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'cota_uso_escopo_check'
       and conrelid = 'public.cota_uso'::regclass
  ) then
    alter table public.cota_uso
      add constraint cota_uso_escopo_check
      check (escopo in ('office', 'user'));
  end if;
end $$;

-- user_id passa a ser nulo quando escopo = office
alter table public.cota_uso
  alter column user_id drop not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'cota_uso_escopo_keys_check'
       and conrelid = 'public.cota_uso'::regclass
  ) then
    alter table public.cota_uso
      add constraint cota_uso_escopo_keys_check
      check (
        (escopo = 'user' and user_id is not null)
        or (escopo = 'office' and office_id is not null and user_id is null)
      );
  end if;
end $$;

-- Remove unique antigo (user_id, periodo) — nome padrão do Postgres ou explícito
alter table public.cota_uso drop constraint if exists cota_uso_user_id_periodo_key;
do $$
declare
  cname text;
begin
  select conname into cname
    from pg_constraint
   where conrelid = 'public.cota_uso'::regclass
     and contype = 'u'
     and pg_get_constraintdef(oid) ilike '%user_id%periodo%';
  if cname is not null then
    execute format('alter table public.cota_uso drop constraint %I', cname);
  end if;
exception when others then
  raise notice 'drop unique cota_uso: %', SQLERRM;
end $$;

drop index if exists public.cota_uso_user_periodo_unique;
drop index if exists public.cota_uso_office_periodo_escopo_unique;
drop index if exists public.cota_uso_user_periodo_escopo_unique;

create unique index if not exists cota_uso_office_periodo_escopo_unique
  on public.cota_uso (office_id, periodo)
  where escopo = 'office';

create unique index if not exists cota_uso_user_periodo_escopo_unique
  on public.cota_uso (user_id, periodo)
  where escopo = 'user';

-- RLS: membros do escritório leem cota office; usuário lê a própria
drop policy if exists cota_uso_select_own_or_admin on public.cota_uso;
create policy cota_uso_select_own_or_admin on public.cota_uso
  for select to authenticated
  using (
    public.is_super_admin()
    or (escopo = 'user' and user_id = (select auth.uid()))
    or (
      escopo = 'office'
      and office_id is not null
      and public.can_access_office(office_id)
    )
  );

comment on column public.cota_uso.escopo is
  'user = cota individual; office = cota compartilhada do escritório da assinatura.';

-- ---------------------------------------------------------------------------
-- 2) cota_pacotes: escopo office (Médio) vs user
-- ---------------------------------------------------------------------------

alter table public.cota_pacotes
  add column if not exists office_id uuid references public.offices(id) on delete set null;

alter table public.cota_pacotes
  add column if not exists escopo text;

update public.cota_pacotes
   set escopo = 'user'
 where escopo is null;

alter table public.cota_pacotes
  alter column escopo set default 'user';

alter table public.cota_pacotes
  alter column escopo set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'cota_pacotes_escopo_check'
       and conrelid = 'public.cota_pacotes'::regclass
  ) then
    alter table public.cota_pacotes
      add constraint cota_pacotes_escopo_check
      check (escopo in ('office', 'user'));
  end if;
end $$;

-- user_id continua NOT NULL (quem comprou); office_id preenchido no Médio
create index if not exists cota_pacotes_office_tipo_idx
  on public.cota_pacotes (office_id, tipo)
  where escopo = 'office' and quantidade_restante > 0;

drop policy if exists cota_pacotes_select_own_or_admin on public.cota_pacotes;
create policy cota_pacotes_select_own_or_admin on public.cota_pacotes
  for select to authenticated
  using (
    public.is_super_admin()
    or user_id = (select auth.uid())
    or (
      escopo = 'office'
      and office_id is not null
      and public.can_access_office(office_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 3) Rate limit 30 mensagens/hora por usuário (no banco, não em memória)
-- ---------------------------------------------------------------------------

create table if not exists public.cota_rate_hora (
  user_id    uuid not null references public.lawyers(id) on delete cascade,
  hora       text not null, -- 'YYYY-MM-DDTHH' UTC
  contagem   int not null default 0 check (contagem >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, hora)
);

alter table public.cota_rate_hora enable row level security;

drop policy if exists cota_rate_hora_select_own_or_admin on public.cota_rate_hora;
create policy cota_rate_hora_select_own_or_admin on public.cota_rate_hora
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_super_admin()
  );

grant select on public.cota_rate_hora to authenticated;

comment on table public.cota_rate_hora is
  'Contador atômico de mensagens por usuário por hora UTC (anti-abuso).';

-- ---------------------------------------------------------------------------
-- 4) consumir_cota — incremento atômico (SECURITY DEFINER)
-- ---------------------------------------------------------------------------

create or replace function public.consumir_cota(
  p_escopo text,
  p_user_id uuid,
  p_office_id uuid,
  p_periodo text,
  p_coluna text,
  p_quantidade int,
  p_limite int
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_col text;
  v_usado int;
  v_row public.cota_uso%rowtype;
begin
  if p_quantidade is null or p_quantidade < 1 then
    return jsonb_build_object('ok', false, 'codigo', 'quantidade_invalida');
  end if;
  if p_limite is null or p_limite < 0 then
    return jsonb_build_object('ok', false, 'codigo', 'limite_invalido');
  end if;
  if p_periodo is null or length(trim(p_periodo)) < 7 then
    return jsonb_build_object('ok', false, 'codigo', 'periodo_invalido');
  end if;
  if p_escopo is distinct from 'office' and p_escopo is distinct from 'user' then
    return jsonb_build_object('ok', false, 'codigo', 'escopo_invalido');
  end if;

  v_col := case p_coluna
    when 'peticoes' then 'peticoes'
    when 'mensagens' then 'mensagens'
    when 'anexos' then 'anexos'
    when 'contratos_ia' then 'contratos_ia'
    else null
  end;
  if v_col is null then
    return jsonb_build_object('ok', false, 'codigo', 'coluna_invalida');
  end if;

  -- Auth: com JWT, exige ser o próprio usuário / acesso ao office / super admin.
  -- Sem JWT (service_role via backend): permitido (REVOKE PUBLIC + grant restrito).
  if v_uid is not null then
    if p_escopo = 'user' and v_uid is distinct from p_user_id and not public.is_super_admin() then
      return jsonb_build_object('ok', false, 'codigo', 'nao_autorizado');
    end if;
    if p_escopo = 'office' then
      if p_office_id is null then
        return jsonb_build_object('ok', false, 'codigo', 'office_obrigatorio');
      end if;
      if not public.is_super_admin() and not public.can_access_office(p_office_id) then
        return jsonb_build_object('ok', false, 'codigo', 'nao_autorizado');
      end if;
    end if;
  end if;

  if p_escopo = 'user' then
    if p_user_id is null then
      return jsonb_build_object('ok', false, 'codigo', 'user_obrigatorio');
    end if;

    insert into public.cota_uso (user_id, office_id, periodo, escopo)
    values (p_user_id, p_office_id, p_periodo, 'user')
    on conflict (user_id, periodo) where (escopo = 'user')
    do nothing;

    execute format(
      'update public.cota_uso
          set %I = %I + $1,
              office_id = coalesce($2, office_id),
              updated_at = now()
        where escopo = ''user''
          and user_id = $3
          and periodo = $4
          and %I + $1 <= $5
      returning *',
      v_col, v_col, v_col
    )
    into v_row
    using p_quantidade, p_office_id, p_user_id, p_periodo, p_limite;

  else
    if p_office_id is null then
      return jsonb_build_object('ok', false, 'codigo', 'office_obrigatorio');
    end if;

    insert into public.cota_uso (user_id, office_id, periodo, escopo)
    values (null, p_office_id, p_periodo, 'office')
    on conflict (office_id, periodo) where (escopo = 'office')
    do nothing;

    execute format(
      'update public.cota_uso
          set %I = %I + $1,
              updated_at = now()
        where escopo = ''office''
          and office_id = $2
          and periodo = $3
          and %I + $1 <= $4
      returning *',
      v_col, v_col, v_col
    )
    into v_row
    using p_quantidade, p_office_id, p_periodo, p_limite;
  end if;

  if v_row.id is null then
    -- Sem RETURNING: cota esgotada ou linha ausente — relê uso atual
    if p_escopo = 'user' then
      select * into v_row from public.cota_uso
       where escopo = 'user' and user_id = p_user_id and periodo = p_periodo;
    else
      select * into v_row from public.cota_uso
       where escopo = 'office' and office_id = p_office_id and periodo = p_periodo;
    end if;

    v_usado := case v_col
      when 'peticoes' then coalesce(v_row.peticoes, 0)
      when 'mensagens' then coalesce(v_row.mensagens, 0)
      when 'anexos' then coalesce(v_row.anexos, 0)
      when 'contratos_ia' then coalesce(v_row.contratos_ia, 0)
      else 0
    end;

    return jsonb_build_object(
      'ok', false,
      'codigo', 'cota_esgotada',
      'usado', v_usado,
      'limite', p_limite,
      'escopo', p_escopo
    );
  end if;

  v_usado := case v_col
    when 'peticoes' then v_row.peticoes
    when 'mensagens' then v_row.mensagens
    when 'anexos' then v_row.anexos
    when 'contratos_ia' then v_row.contratos_ia
    else 0
  end;

  return jsonb_build_object(
    'ok', true,
    'usado', v_usado,
    'limite', p_limite,
    'restante', greatest(0, p_limite - v_usado),
    'escopo', p_escopo,
    'id', v_row.id
  );
end;
$$;

revoke all on function public.consumir_cota(text, uuid, uuid, text, text, int, int) from public;
grant execute on function public.consumir_cota(text, uuid, uuid, text, text, int, int) to service_role;
grant execute on function public.consumir_cota(text, uuid, uuid, text, text, int, int) to authenticated;

comment on function public.consumir_cota is
  'Incrementa cota de forma atômica (UPDATE ... WHERE valor+qtd <= limite RETURNING).';

-- ---------------------------------------------------------------------------
-- 5) Rate limit mensagens/hora atômico
-- ---------------------------------------------------------------------------

create or replace function public.consumir_rate_mensagens_hora(
  p_user_id uuid,
  p_hora text,
  p_limite int default 30
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_contagem int;
begin
  if p_user_id is null or p_hora is null or length(trim(p_hora)) < 13 then
    return jsonb_build_object('ok', false, 'codigo', 'param_invalido');
  end if;
  if p_limite is null or p_limite < 1 then
    p_limite := 30;
  end if;

  -- Com JWT: só o próprio usuário (ou super admin). Sem JWT: service_role/backend.
  if v_uid is not null then
    if v_uid is distinct from p_user_id and not public.is_super_admin() then
      return jsonb_build_object('ok', false, 'codigo', 'nao_autorizado');
    end if;
  end if;

  insert into public.cota_rate_hora (user_id, hora, contagem)
  values (p_user_id, p_hora, 0)
  on conflict (user_id, hora) do nothing;

  update public.cota_rate_hora
     set contagem = contagem + 1,
         updated_at = now()
   where user_id = p_user_id
     and hora = p_hora
     and contagem < p_limite
  returning contagem into v_contagem;

  if v_contagem is null then
    select contagem into v_contagem
      from public.cota_rate_hora
     where user_id = p_user_id and hora = p_hora;
    return jsonb_build_object(
      'ok', false,
      'codigo', 'rate_mensagens',
      'usado', coalesce(v_contagem, p_limite),
      'limite', p_limite
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'usado', v_contagem,
    'limite', p_limite,
    'restante', greatest(0, p_limite - v_contagem)
  );
end;
$$;

revoke all on function public.consumir_rate_mensagens_hora(uuid, text, int) from public;
grant execute on function public.consumir_rate_mensagens_hora(uuid, text, int) to service_role;
grant execute on function public.consumir_rate_mensagens_hora(uuid, text, int) to authenticated;

comment on function public.consumir_rate_mensagens_hora is
  'Incrementa contador de mensagens/hora por usuário de forma atômica.';

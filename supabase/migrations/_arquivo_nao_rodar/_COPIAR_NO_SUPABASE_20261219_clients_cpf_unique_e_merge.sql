-- =============================================================================
-- Clientes: unicidade de CPF por escritório + RPC de mescla de duplicados
-- =============================================================================
-- ANTES de aplicar a UNIQUE CONSTRAINT, liste e resolva duplicados.
--
-- SQL para listar duplicados atuais (rode no SQL Editor do Supabase):
--
--   select
--     office_id,
--     regexp_replace(coalesce(cpf, ''), '[^0-9]', '', 'g') as cpf_digits,
--     count(*) as qtd,
--     array_agg(id::text order by created_at) as ids,
--     array_agg(coalesce(name, '') order by created_at) as nomes
--   from public.clients
--   where nullif(regexp_replace(coalesce(cpf, ''), '[^0-9]', '', 'g'), '') is not null
--   group by office_id, regexp_replace(coalesce(cpf, ''), '[^0-9]', '', 'g')
--   having count(*) > 1
--   order by qtd desc, cpf_digits;
--
-- A unique constraint SÓ é criada se NÃO houver duplicados (office_id + cpf).
-- Se houver duplicados, a migration registra NOTICE e NÃO aplica a constraint.
-- Após mesclar via UI/RPC, rode o bloco final (ou reexecute este arquivo).
-- =============================================================================

-- Normaliza CPF para só dígitos em linhas existentes (idempotente).
update public.clients
   set cpf = regexp_replace(cpf, '[^0-9]', '', 'g')
 where cpf is not null
   and cpf ~ '[^0-9]';

-- ---------------------------------------------------------------------------
-- RPC: mesclar clientes duplicados (reatribui FKs e remove duplicados)
-- ---------------------------------------------------------------------------
create or replace function public.mesclar_clientes_duplicados(
  p_principal_id uuid,
  p_duplicado_ids uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_office uuid;
  v_principal public.clients%rowtype;
  v_dup public.clients%rowtype;
  v_id uuid;
  v_reatrib jsonb := '{}'::jsonb;
  v_n int;
  v_removidos uuid[] := '{}';
begin
  if v_uid is null then
    raise exception 'nao_autenticado';
  end if;

  if p_principal_id is null or p_duplicado_ids is null or cardinality(p_duplicado_ids) = 0 then
    raise exception 'payload_invalido';
  end if;

  select * into v_principal from public.clients where id = p_principal_id;
  if not found then
    raise exception 'principal_nao_encontrado';
  end if;

  select office_id into v_office from public.lawyers where id = v_uid;

  -- Autorização: dono do registro ou membro do mesmo escritório.
  if v_principal.lawyer_id is distinct from v_uid
     and (v_office is null or v_principal.office_id is distinct from v_office) then
    raise exception 'sem_permissao';
  end if;

  foreach v_id in array p_duplicado_ids loop
    if v_id = p_principal_id then
      continue;
    end if;

    select * into v_dup from public.clients where id = v_id;
    if not found then
      raise exception 'duplicado_nao_encontrado';
    end if;

    if regexp_replace(coalesce(v_principal.cpf, ''), '[^0-9]', '', 'g')
       is distinct from regexp_replace(coalesce(v_dup.cpf, ''), '[^0-9]', '', 'g') then
      raise exception 'cpf_diferente';
    end if;

    if v_principal.office_id is not null
       and v_dup.office_id is not null
       and v_principal.office_id is distinct from v_dup.office_id then
      raise exception 'escritorio_diferente';
    end if;

    if v_dup.lawyer_id is distinct from v_uid
       and (v_office is null or v_dup.office_id is distinct from v_office) then
      raise exception 'sem_permissao';
    end if;

    -- Reatribui FKs conhecidas (ignora tabelas ausentes).
    begin
      update public.documents set client_id = p_principal_id where client_id = v_id;
      get diagnostics v_n = row_count;
      if v_n > 0 then
        v_reatrib := v_reatrib || jsonb_build_object('documents.client_id', coalesce((v_reatrib->>'documents.client_id')::int, 0) + v_n);
      end if;
    exception when undefined_table or undefined_column then null;
    end;

    begin
      update public.client_notes set client_id = p_principal_id where client_id = v_id;
      get diagnostics v_n = row_count;
      if v_n > 0 then
        v_reatrib := v_reatrib || jsonb_build_object('client_notes.client_id', coalesce((v_reatrib->>'client_notes.client_id')::int, 0) + v_n);
      end if;
    exception when undefined_table or undefined_column then null;
    end;

    begin
      update public.contract_fees set client_id = p_principal_id where client_id = v_id;
      get diagnostics v_n = row_count;
      if v_n > 0 then
        v_reatrib := v_reatrib || jsonb_build_object('contract_fees.client_id', coalesce((v_reatrib->>'contract_fees.client_id')::int, 0) + v_n);
      end if;
    exception when undefined_table or undefined_column then null;
    end;

    begin
      update public.aprovacoes_cliente set client_id = p_principal_id where client_id = v_id;
      get diagnostics v_n = row_count;
      if v_n > 0 then
        v_reatrib := v_reatrib || jsonb_build_object('aprovacoes_cliente.client_id', coalesce((v_reatrib->>'aprovacoes_cliente.client_id')::int, 0) + v_n);
      end if;
    exception when undefined_table or undefined_column then null;
    end;

    begin
      update public.ia_conversations set client_id = p_principal_id where client_id = v_id;
      get diagnostics v_n = row_count;
      if v_n > 0 then
        v_reatrib := v_reatrib || jsonb_build_object('ia_conversations.client_id', coalesce((v_reatrib->>'ia_conversations.client_id')::int, 0) + v_n);
      end if;
    exception when undefined_table or undefined_column then null;
    end;

    begin
      update public.newsletter_subscribers set client_id = p_principal_id where client_id = v_id;
      get diagnostics v_n = row_count;
      if v_n > 0 then
        v_reatrib := v_reatrib || jsonb_build_object('newsletter_subscribers.client_id', coalesce((v_reatrib->>'newsletter_subscribers.client_id')::int, 0) + v_n);
      end if;
    exception when undefined_table or undefined_column then null;
    end;

    begin
      update public.tasks set cliente_id = p_principal_id where cliente_id = v_id;
      get diagnostics v_n = row_count;
      if v_n > 0 then
        v_reatrib := v_reatrib || jsonb_build_object('tasks.cliente_id', coalesce((v_reatrib->>'tasks.cliente_id')::int, 0) + v_n);
      end if;
    exception when undefined_table or undefined_column then null;
    end;

    begin
      update public.processos set cliente_id = p_principal_id where cliente_id = v_id;
      get diagnostics v_n = row_count;
      if v_n > 0 then
        v_reatrib := v_reatrib || jsonb_build_object('processos.cliente_id', coalesce((v_reatrib->>'processos.cliente_id')::int, 0) + v_n);
      end if;
    exception when undefined_table or undefined_column then null;
    end;

    begin
      update public.jurisprudencia_uso set client_id = p_principal_id where client_id = v_id;
      get diagnostics v_n = row_count;
      if v_n > 0 then
        v_reatrib := v_reatrib || jsonb_build_object('jurisprudencia_uso.client_id', coalesce((v_reatrib->>'jurisprudencia_uso.client_id')::int, 0) + v_n);
      end if;
    exception when undefined_table or undefined_column then null;
    end;

    -- Preenche campos vazios do principal.
    update public.clients c
       set phone = coalesce(nullif(trim(c.phone), ''), nullif(trim(v_dup.phone), ''), c.phone),
           email = coalesce(nullif(trim(c.email), ''), nullif(trim(v_dup.email), ''), c.email),
           address = coalesce(nullif(trim(c.address), ''), nullif(trim(v_dup.address), ''), c.address),
           notes = coalesce(nullif(trim(c.notes), ''), nullif(trim(v_dup.notes), ''), c.notes),
           name = coalesce(nullif(trim(c.name), ''), nullif(trim(v_dup.name), ''), c.name)
     where c.id = p_principal_id;

    delete from public.clients where id = v_id;
    v_removidos := array_append(v_removidos, v_id);
  end loop;

  return jsonb_build_object(
    'principal_id', p_principal_id,
    'removidos', to_jsonb(v_removidos),
    'reatribuicoes', v_reatrib
  );
end;
$$;

revoke all on function public.mesclar_clientes_duplicados(uuid, uuid[]) from public;
grant execute on function public.mesclar_clientes_duplicados(uuid, uuid[]) to authenticated;

comment on function public.mesclar_clientes_duplicados(uuid, uuid[]) is
  'Mescla clientes com o mesmo CPF: reatribui documentos/histórico e remove duplicados. Não apaga dados fora deste fluxo.';

-- ---------------------------------------------------------------------------
-- Unique constraint (office_id, cpf) — só se não houver duplicados
-- ---------------------------------------------------------------------------
do $$
declare
  v_dups int;
begin
  select count(*) into v_dups
  from (
    select 1
      from public.clients
     where office_id is not null
       and nullif(regexp_replace(coalesce(cpf, ''), '[^0-9]', '', 'g'), '') is not null
     group by office_id, regexp_replace(coalesce(cpf, ''), '[^0-9]', '', 'g')
    having count(*) > 1
  ) x;

  if v_dups > 0 then
    raise notice
      'BLOQUEADO: % grupo(s) de CPF duplicado no mesmo office_id. Mesclar antes de criar a unique constraint clients_office_id_cpf_unique.',
      v_dups;
  else
    -- Índice único parcial: exige office_id e CPF não vazios.
    if not exists (
      select 1 from pg_indexes
       where schemaname = 'public'
         and indexname = 'clients_office_id_cpf_unique'
    ) then
      execute $idx$
        create unique index clients_office_id_cpf_unique
          on public.clients (office_id, cpf)
          where office_id is not null
            and cpf is not null
            and length(regexp_replace(cpf, '[^0-9]', '', 'g')) = 11
      $idx$;
      raise notice 'Unique index clients_office_id_cpf_unique criado.';
    end if;

    -- Sem escritório: unicidade por lawyer_id + cpf.
    if not exists (
      select 1 from pg_indexes
       where schemaname = 'public'
         and indexname = 'clients_lawyer_id_cpf_unique_sem_office'
    ) then
      execute $idx$
        create unique index clients_lawyer_id_cpf_unique_sem_office
          on public.clients (lawyer_id, cpf)
          where office_id is null
            and cpf is not null
            and length(regexp_replace(cpf, '[^0-9]', '', 'g')) = 11
      $idx$;
      raise notice 'Unique index clients_lawyer_id_cpf_unique_sem_office criado.';
    end if;
  end if;
end;
$$;

-- Após resolver duplicados, rode só isto:
--
--   create unique index if not exists clients_office_id_cpf_unique
--     on public.clients (office_id, cpf)
--     where office_id is not null
--       and cpf is not null
--       and length(regexp_replace(cpf, '[^0-9]', '', 'g')) = 11;
--
--   create unique index if not exists clients_lawyer_id_cpf_unique_sem_office
--     on public.clients (lawyer_id, cpf)
--     where office_id is null
--       and cpf is not null
--       and length(regexp_replace(cpf, '[^0-9]', '', 'g')) = 11;

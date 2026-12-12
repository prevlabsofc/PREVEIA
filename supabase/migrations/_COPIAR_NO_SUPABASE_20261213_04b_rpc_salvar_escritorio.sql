-- ============================================================================
-- COPIAR NO SUPABASE SQL EDITOR
-- Espelho de: 20261213_04b_rpc_salvar_escritorio.sql
-- Marple / PrevEIA — RPC public.salvar_escritorio(jsonb)
-- Corrige insert/update de offices via cliente: INSERT ... RETURNING falhava no RLS
-- (SELECT exige membership, criada só depois do insert).
-- Roles: office_members.role = dono|gestor|advogado; lawyers.office_role = owner (legado).
-- Idempotente.
-- ============================================================================

create or replace function public.salvar_escritorio(p_dados jsonb)
returns public.offices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_office_id uuid;
  v_office public.offices%rowtype;
  v_can_update boolean := false;
  v_nome text;
  v_cnpj text;
  v_ceo_role_id uuid;
  v_has_tipo boolean;
  v_has_onboarding boolean;
  v_has_descricao boolean;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'nao autenticado';
  end if;

  p_dados := coalesce(p_dados, '{}'::jsonb);

  select l.office_id
    into v_office_id
    from public.lawyers l
   where l.id = v_uid;

  -- Colunas opcionais (podem ainda não existir em bases atrasadas)
  select exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'offices' and column_name = 'tipo_atuacao'
  ) into v_has_tipo;

  select exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'offices' and column_name = 'onboarding_escritorio_concluido'
  ) into v_has_onboarding;

  select exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'offices' and column_name = 'descricao_curta'
  ) into v_has_descricao;

  if v_office_id is not null then
    select * into v_office
      from public.offices o
     where o.id = v_office_id;

    if found then
      v_can_update := (
        v_office.owner_id = v_uid
        or exists (
          select 1
            from public.office_members om
           where om.office_id = v_office_id
             and om.lawyer_id = v_uid
             and om.role in ('dono', 'gestor')
        )
        or (
          to_regprocedure('public.user_has_office_permission(text, uuid)') is not null
          and public.user_has_office_permission('edit_office', v_office_id)
        )
        or (
          to_regprocedure('public.is_office_dono(uuid)') is not null
          and public.is_office_dono(v_office_id)
        )
      );

      if not v_can_update then
        raise exception 'sem permissao';
      end if;

      update public.offices o
         set
           nome = case
             when p_dados ? 'nome' then coalesce(nullif(btrim(p_dados->>'nome'), ''), o.nome)
             else o.nome
           end,
           cnpj = case
             when p_dados ? 'cnpj' then nullif(regexp_replace(coalesce(p_dados->>'cnpj', ''), '\D', '', 'g'), '')
             else o.cnpj
           end,
           oab_sociedade = case
             when p_dados ? 'oab_sociedade' then nullif(btrim(p_dados->>'oab_sociedade'), '')
             else o.oab_sociedade
           end,
           logo_url = case
             when p_dados ? 'logo_url' then nullif(btrim(p_dados->>'logo_url'), '')
             else o.logo_url
           end,
           cep = case
             when p_dados ? 'cep' then nullif(regexp_replace(coalesce(p_dados->>'cep', ''), '\D', '', 'g'), '')
             else o.cep
           end,
           logradouro = case
             when p_dados ? 'logradouro' then nullif(btrim(p_dados->>'logradouro'), '')
             else o.logradouro
           end,
           numero = case
             when p_dados ? 'numero' then nullif(btrim(p_dados->>'numero'), '')
             else o.numero
           end,
           complemento = case
             when p_dados ? 'complemento' then nullif(btrim(p_dados->>'complemento'), '')
             else o.complemento
           end,
           bairro = case
             when p_dados ? 'bairro' then nullif(btrim(p_dados->>'bairro'), '')
             else o.bairro
           end,
           cidade = case
             when p_dados ? 'cidade' then nullif(btrim(p_dados->>'cidade'), '')
             else o.cidade
           end,
           uf = case
             when p_dados ? 'uf' then nullif(upper(btrim(p_dados->>'uf')), '')
             else o.uf
           end,
           email_intimacao = case
             when p_dados ? 'email_intimacao' then nullif(btrim(p_dados->>'email_intimacao'), '')
             else o.email_intimacao
           end,
           email_comercial = case
             when p_dados ? 'email_comercial' then nullif(btrim(p_dados->>'email_comercial'), '')
             else o.email_comercial
           end,
           telefone = case
             when p_dados ? 'telefone' then nullif(btrim(p_dados->>'telefone'), '')
             else o.telefone
           end,
           team_name = case
             when p_dados ? 'team_name' then nullif(btrim(p_dados->>'team_name'), '')
             else o.team_name
           end
       where o.id = v_office_id
       returning * into v_office;

      if v_has_descricao and p_dados ? 'descricao_curta' then
        execute
          'update public.offices set descricao_curta = $1 where id = $2 returning *'
          into v_office
          using left(nullif(btrim(p_dados->>'descricao_curta'), ''), 60), v_office_id;
      end if;

      if v_has_tipo and p_dados ? 'tipo_atuacao' then
        execute
          'update public.offices set tipo_atuacao = $1 where id = $2 returning *'
          into v_office
          using nullif(btrim(p_dados->>'tipo_atuacao'), ''), v_office_id;
      end if;

      if v_has_onboarding and p_dados ? 'onboarding_escritorio_concluido' then
        execute
          'update public.offices set onboarding_escritorio_concluido = $1 where id = $2 returning *'
          into v_office
          using (p_dados->>'onboarding_escritorio_concluido')::boolean, v_office_id;
      end if;

      if p_dados ? 'nome' then
        v_nome := nullif(btrim(p_dados->>'nome'), '');
        if v_nome is not null then
          update public.lawyers
             set office_name = v_nome
           where id = v_uid;
        end if;
      end if;

      return v_office;
    end if;
  end if;

  -- INSERT: usuário sem escritório (ou office_id órfão)
  v_nome := coalesce(
    nullif(btrim(coalesce(p_dados->>'nome', '')), ''),
    'Escritório'
  );
  v_cnpj := nullif(regexp_replace(coalesce(p_dados->>'cnpj', ''), '\D', '', 'g'), '');

  insert into public.offices (
    nome,
    cnpj,
    oab_sociedade,
    logo_url,
    cep,
    logradouro,
    numero,
    complemento,
    bairro,
    cidade,
    uf,
    email_intimacao,
    email_comercial,
    telefone,
    team_name,
    owner_id
  ) values (
    v_nome,
    v_cnpj,
    nullif(btrim(coalesce(p_dados->>'oab_sociedade', '')), ''),
    nullif(btrim(coalesce(p_dados->>'logo_url', '')), ''),
    nullif(regexp_replace(coalesce(p_dados->>'cep', ''), '\D', '', 'g'), ''),
    nullif(btrim(coalesce(p_dados->>'logradouro', '')), ''),
    nullif(btrim(coalesce(p_dados->>'numero', '')), ''),
    nullif(btrim(coalesce(p_dados->>'complemento', '')), ''),
    nullif(btrim(coalesce(p_dados->>'bairro', '')), ''),
    nullif(btrim(coalesce(p_dados->>'cidade', '')), ''),
    nullif(upper(btrim(coalesce(p_dados->>'uf', ''))), ''),
    nullif(btrim(coalesce(p_dados->>'email_intimacao', '')), ''),
    nullif(btrim(coalesce(p_dados->>'email_comercial', '')), ''),
    nullif(btrim(coalesce(p_dados->>'telefone', '')), ''),
    coalesce(nullif(btrim(coalesce(p_dados->>'team_name', '')), ''), 'Equipe'),
    v_uid
  )
  returning * into v_office;

  if v_has_descricao and p_dados ? 'descricao_curta' then
    execute
      'update public.offices set descricao_curta = $1 where id = $2'
      using left(nullif(btrim(p_dados->>'descricao_curta'), ''), 60), v_office.id;
  end if;

  if v_has_tipo and p_dados ? 'tipo_atuacao' then
    execute
      'update public.offices set tipo_atuacao = $1 where id = $2'
      using nullif(btrim(p_dados->>'tipo_atuacao'), ''), v_office.id;
  end if;

  if v_has_onboarding and p_dados ? 'onboarding_escritorio_concluido' then
    execute
      'update public.offices set onboarding_escritorio_concluido = $1 where id = $2'
      using (p_dados->>'onboarding_escritorio_concluido')::boolean, v_office.id;
  end if;

  -- role = 'dono' (check office_members_role_check: dono|gestor|advogado)
  insert into public.office_members (office_id, lawyer_id, role)
  values (v_office.id, v_uid, 'dono')
  on conflict (office_id, lawyer_id) do update
    set role = excluded.role;

  -- Seed de cargos (trigger pode já ter rodado; idempotente)
  if to_regprocedure('public.ensure_office_default_roles(uuid)') is not null then
    perform public.ensure_office_default_roles(v_office.id);
    select r.id into v_ceo_role_id
      from public.office_roles r
     where r.office_id = v_office.id
       and r.is_system = true
     order by r.nivel desc nulls last
     limit 1;
    if v_ceo_role_id is not null then
      update public.office_members
         set role_id = v_ceo_role_id
       where office_id = v_office.id
         and lawyer_id = v_uid;
    end if;
  end if;

  -- lawyers.office_role = 'owner' (legado do sistema; sem check restritivo)
  update public.lawyers
     set office_id = v_office.id,
         office_role = 'owner',
         office_name = v_office.nome
   where id = v_uid;

  select * into v_office from public.offices where id = v_office.id;
  return v_office;
end;
$$;

comment on function public.salvar_escritorio(jsonb) is
  'Cria ou atualiza o escritório do usuário autenticado (SECURITY DEFINER). Evita falha de RLS no INSERT ... RETURNING.';

revoke all on function public.salvar_escritorio(jsonb) from public;
revoke all on function public.salvar_escritorio(jsonb) from anon;
grant execute on function public.salvar_escritorio(jsonb) to authenticated;

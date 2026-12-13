-- ============================================================================
-- Marple — TAREFA D: Sobre o escritório (card na logo + edição em Configurações)
-- Idempotente. NÃO aplicar via CLI neste fluxo — use a cópia _COPIAR_NO_SUPABASE_.
-- Contatos (telefone, email_comercial, endereço) já existem em offices — reutilizar.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) offices: colunas sobre_*
-- ---------------------------------------------------------------------------

alter table public.offices
  add column if not exists sobre_slogan text;

alter table public.offices
  add column if not exists sobre_texto text;

alter table public.offices
  add column if not exists sobre_areas text[] not null default '{}';

alter table public.offices
  add column if not exists sobre_exibir boolean not null default true;

comment on column public.offices.sobre_slogan is
  'Linha de destaque do card Sobre o escritório (máx. 80).';
comment on column public.offices.sobre_texto is
  'Texto "Sobre nós" do card (máx. 1500). Texto puro, sem HTML.';
comment on column public.offices.sobre_areas is
  'Áreas de atuação (chips, máx. 8).';
comment on column public.offices.sobre_exibir is
  'Se true, o clique na logo abre o card do escritório quando há sobre_texto.';

do $$
begin
  alter table public.offices
    add constraint offices_sobre_slogan_len_ck
    check (sobre_slogan is null or char_length(sobre_slogan) <= 80);
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.offices
    add constraint offices_sobre_texto_len_ck
    check (sobre_texto is null or char_length(sobre_texto) <= 1500);
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.offices
    add constraint offices_sobre_areas_len_ck
    check (coalesce(cardinality(sobre_areas), 0) <= 8);
exception
  when duplicate_object then null;
end $$;

-- RLS: membros já leem offices; escrita continua via owner/admin / salvar_escritorio.
-- Nada de dado de cliente nestas colunas.

-- ---------------------------------------------------------------------------
-- 2) lawyers: colunas sobre_* (advogado autônomo)
-- ---------------------------------------------------------------------------

alter table public.lawyers
  add column if not exists sobre_slogan text;

alter table public.lawyers
  add column if not exists sobre_texto text;

alter table public.lawyers
  add column if not exists sobre_areas text[] not null default '{}';

alter table public.lawyers
  add column if not exists sobre_exibir boolean not null default true;

comment on column public.lawyers.sobre_slogan is
  'Linha de destaque do card Sobre (autônomo, máx. 80).';
comment on column public.lawyers.sobre_texto is
  'Texto Sobre nós do card (autônomo, máx. 1500). Texto puro.';
comment on column public.lawyers.sobre_areas is
  'Áreas de atuação do autônomo (máx. 8).';
comment on column public.lawyers.sobre_exibir is
  'Se true, o clique na logo abre o card do advogado quando há sobre_texto.';

do $$
begin
  alter table public.lawyers
    add constraint lawyers_sobre_slogan_len_ck
    check (sobre_slogan is null or char_length(sobre_slogan) <= 80);
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.lawyers
    add constraint lawyers_sobre_texto_len_ck
    check (sobre_texto is null or char_length(sobre_texto) <= 1500);
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.lawyers
    add constraint lawyers_sobre_areas_len_ck
    check (coalesce(cardinality(sobre_areas), 0) <= 8);
exception
  when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- 3) Extensão de salvar_escritorio para sobre_* (quando as colunas existem)
-- TODO-INTEGRACAO: se a RPC em produção divergir deste arquivo, reaplicar
-- o trecho abaixo ou o espelho _COPIAR_NO_SUPABASE_20261213_04b_*.
-- ---------------------------------------------------------------------------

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
  v_has_sobre boolean;
  v_areas text[];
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

  select exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'offices' and column_name = 'sobre_texto'
  ) into v_has_sobre;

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

      if v_has_sobre then
        if p_dados ? 'sobre_slogan' then
          execute
            'update public.offices set sobre_slogan = $1 where id = $2 returning *'
            into v_office
            using left(nullif(btrim(p_dados->>'sobre_slogan'), ''), 80), v_office_id;
        end if;
        if p_dados ? 'sobre_texto' then
          execute
            'update public.offices set sobre_texto = $1 where id = $2 returning *'
            into v_office
            using left(nullif(btrim(p_dados->>'sobre_texto'), ''), 1500), v_office_id;
        end if;
        if p_dados ? 'sobre_exibir' then
          execute
            'update public.offices set sobre_exibir = $1 where id = $2 returning *'
            into v_office
            using coalesce((p_dados->>'sobre_exibir')::boolean, true), v_office_id;
        end if;
        if p_dados ? 'sobre_areas' then
          select coalesce(
            array(
              select left(btrim(x), 40)
              from jsonb_array_elements_text(coalesce(p_dados->'sobre_areas', '[]'::jsonb)) as t(x)
              where btrim(x) <> ''
              limit 8
            ),
            '{}'::text[]
          ) into v_areas;
          execute
            'update public.offices set sobre_areas = $1 where id = $2 returning *'
            into v_office
            using v_areas, v_office_id;
        end if;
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
    nullif(btrim(coalesce(p_dados->>'team_name', '')), ''),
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

  if v_has_sobre then
    if p_dados ? 'sobre_slogan' or p_dados ? 'sobre_texto' or p_dados ? 'sobre_areas' or p_dados ? 'sobre_exibir' then
      select coalesce(
        array(
          select left(btrim(x), 40)
          from jsonb_array_elements_text(coalesce(p_dados->'sobre_areas', '[]'::jsonb)) as t(x)
          where btrim(x) <> ''
          limit 8
        ),
        '{}'::text[]
      ) into v_areas;
      execute
        'update public.offices set
           sobre_slogan = coalesce($1, sobre_slogan),
           sobre_texto = coalesce($2, sobre_texto),
           sobre_areas = case when $3 then $4 else sobre_areas end,
           sobre_exibir = coalesce($5, sobre_exibir)
         where id = $6'
        using
          case when p_dados ? 'sobre_slogan' then left(nullif(btrim(p_dados->>'sobre_slogan'), ''), 80) else null end,
          case when p_dados ? 'sobre_texto' then left(nullif(btrim(p_dados->>'sobre_texto'), ''), 1500) else null end,
          p_dados ? 'sobre_areas',
          v_areas,
          case when p_dados ? 'sobre_exibir' then (p_dados->>'sobre_exibir')::boolean else null end,
          v_office.id;
    end if;
  end if;

  insert into public.office_members (office_id, lawyer_id, role)
  values (v_office.id, v_uid, 'dono')
  on conflict do nothing;

  begin
    perform public.ensure_office_default_roles(v_office.id);
    select r.id into v_ceo_role_id
      from public.office_roles r
     where r.office_id = v_office.id
       and r.slug = 'ceo'
     limit 1;
    if v_ceo_role_id is not null then
      update public.office_members
         set role_id = v_ceo_role_id
       where office_id = v_office.id
         and lawyer_id = v_uid;
    end if;
  exception
    when others then null;
  end;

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
  'Cria/atualiza offices com bypass de RLS no RETURNING; inclui sobre_* (Tarefa D).';

revoke all on function public.salvar_escritorio(jsonb) from public;
revoke all on function public.salvar_escritorio(jsonb) from anon;
grant execute on function public.salvar_escritorio(jsonb) to authenticated;

notify pgrst, 'reload schema';

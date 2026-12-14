-- ============================================================================
-- COPIAR NO SUPABASE SQL EDITOR
-- Prompt B — excluir exemplos das métricas do dashboard + flag conta interna
-- 1) Backfill is_exemplo (legado sem flag)
-- 2) offices/lawyers.is_conta_interna (Prev Labs)
-- 3) Recria dashboard_resumo + dashboard_produtividade filtrando is_exemplo
-- Idempotente. NÃO aplicar via CLI neste fluxo.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Garantir colunas is_exemplo + backfill legado
-- ---------------------------------------------------------------------------

alter table public.clients
  add column if not exists is_exemplo boolean not null default false;

alter table public.documents
  add column if not exists is_exemplo boolean not null default false;

update public.clients
   set is_exemplo = true
 where is_exemplo = false
   and (
     name ilike '%Maria Exemplo%cliente fict%'
     or name ilike 'Maria Exemplo (cliente fictícia)'
   );

update public.documents d
   set is_exemplo = true
 where coalesce(d.is_exemplo, false) = false
   and (
     d.title ilike '[Exemplo]%'
     or exists (
       select 1 from public.clients c
        where c.id = d.client_id and c.is_exemplo = true
     )
   );

-- ---------------------------------------------------------------------------
-- 2) Conta interna (alertas de cota / admin)
-- ---------------------------------------------------------------------------

alter table public.offices
  add column if not exists is_conta_interna boolean not null default false;

comment on column public.offices.is_conta_interna is
  'Escritório interno (ex.: PREV LABS). Excluir de alertas de cota ou marcar como interna.';

alter table public.lawyers
  add column if not exists is_conta_interna boolean not null default false;

comment on column public.lawyers.is_conta_interna is
  'Conta interna Prev Labs / Marple. Não gera alerta de consumo de cotas.';

update public.offices
   set is_conta_interna = true
 where is_conta_interna = false
   and (
     nome ilike '%prev%labs%'
     or team_name ilike '%prev%labs%'
   );

update public.lawyers l
   set is_conta_interna = true
 where is_conta_interna = false
   and (
     email ilike '%@prevlabs.com.br'
     or email ilike '%@marple.com.br'
     or name ilike '%prev%labs%'
     or exists (
       select 1 from public.offices o
        where o.id = l.office_id and o.is_conta_interna = true
     )
   );

-- ---------------------------------------------------------------------------
-- 3) RPCs dashboard (excluem is_exemplo)
-- ---------------------------------------------------------------------------

create or replace function public.dashboard_resumo(p_office_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_office_id uuid;
  v_office_ids uuid[];
  v_view_all boolean := false;
  v_mes_ini timestamptz;
  v_sem_ini date;
  v_sem_fim date;
  v_hoje date;
  v_prod jsonb;
  v_docs jsonb;
  v_peticoes_total int := 0;
  v_peticoes_mes int := 0;
  v_clientes_ativos int := 0;
  v_clientes_novos_mes int := 0;
  v_tarefas_abertas int := 0;
  v_tarefas_atrasadas int := 0;
  v_prazos_semana int := 0;
  v_prazo_proximo text := null;
  v_status_prontas int := 0;
  v_status_revisao int := 0;
  v_status_rascunhos int := 0;
  v_child_ids uuid[];
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'nao autenticado';
  end if;

  select l.office_id into v_office_id
    from public.lawyers l
   where l.id = v_uid;

  -- Escritórios acessíveis (membership + filiais se gestão)
  select coalesce(array_agg(distinct om.office_id), '{}'::uuid[])
    into v_office_ids
    from public.office_members om
   where om.lawyer_id = v_uid;

  if exists (
    select 1
      from public.office_members om
     where om.lawyer_id = v_uid
       and om.role in ('dono', 'gestor', 'owner')
  ) then
    select coalesce(array_agg(o.id), '{}'::uuid[])
      into v_child_ids
      from public.offices o
     where o.parent_office_id = any (
       select om.office_id
         from public.office_members om
        where om.lawyer_id = v_uid
          and om.role in ('dono', 'gestor', 'owner')
     );
    v_office_ids := (
      select coalesce(array_agg(distinct x), '{}'::uuid[])
        from unnest(v_office_ids || coalesce(v_child_ids, '{}'::uuid[])) as x
    );
  end if;

  if p_office_id is not null then
    if not (p_office_id = any (v_office_ids)) and p_office_id is distinct from v_office_id then
      raise exception 'sem permissao';
    end if;
    v_office_ids := array[p_office_id];
    v_office_id := p_office_id;
  elsif v_office_id is not null and cardinality(v_office_ids) = 0 then
    v_office_ids := array[v_office_id];
  elsif v_office_id is not null and not (v_office_id = any (v_office_ids)) then
    v_office_ids := v_office_ids || array[v_office_id];
  end if;

  -- Permissão view_all_clients (ou dono) no office principal do filtro
  if cardinality(v_office_ids) > 0 then
    v_view_all := coalesce(
      public.is_office_dono(v_office_ids[1]),
      false
    ) or coalesce(
      public.user_has_office_permission('view_all_clients', v_office_ids[1]),
      false
    );
  else
    -- Autônomo / sem escritório: só os próprios dados
    v_view_all := false;
  end if;

  v_hoje := (timezone('America/Sao_Paulo', now()))::date;
  v_mes_ini := date_trunc('month', timezone('America/Sao_Paulo', now()));
  -- Semana civil BR: segunda → domingo
  v_sem_ini := v_hoje - ((extract(dow from v_hoje)::int + 6) % 7);
  v_sem_fim := v_sem_ini + 6;

  -- —— Petições / documentos ——
  with scoped as (
    select d.id, d.created_at, d.status, d.content, d.form_data,
           d.title, d.agent_type, d.client_name, d.lawyer_id, d.office_id
      from public.documents d
     where coalesce(d.is_exemplo, false) = false
       and (
         (cardinality(v_office_ids) > 0
          and d.office_id = any (v_office_ids)
          and (v_view_all or d.lawyer_id = v_uid))
         or (cardinality(v_office_ids) = 0
          and d.lawyer_id = v_uid)
         or (cardinality(v_office_ids) > 0
          and d.office_id is null
          and d.lawyer_id = v_uid)
       )
  )
  -- Status derivado só de colunas reais (não existe documents.type / qualidade_pendente)
  select
    count(*)::int,
    count(*) filter (where created_at >= v_mes_ini)::int,
    count(*) filter (
      where lower(coalesce(status, '')) in ('review', 'revisao', 'em_revisao')
    )::int,
    count(*) filter (
      where lower(coalesce(status, '')) not in ('review', 'revisao', 'em_revisao', 'draft', 'rascunho')
        and (
          coalesce(length(trim(coalesce(content, ''))), 0) >= 40
          or lower(coalesce(status, '')) in ('generated', 'uploaded', 'extracted', 'pronta', 'pronto')
        )
    )::int,
    count(*) filter (
      where lower(coalesce(status, '')) in ('draft', 'rascunho')
         or (
           lower(coalesce(status, '')) not in ('review', 'revisao', 'em_revisao')
           and coalesce(length(trim(coalesce(content, ''))), 0) < 40
           and lower(coalesce(status, '')) not in ('generated', 'uploaded', 'extracted', 'pronta', 'pronto')
         )
    )::int
  into
    v_peticoes_total,
    v_peticoes_mes,
    v_status_revisao,
    v_status_prontas,
    v_status_rascunhos
  from scoped;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'title', s.title,
        'agent_type', s.agent_type,
        'client_name', s.client_name,
        'created_at', s.created_at,
        'status', s.status,
        'form_data', s.form_data,
        'lawyer_id', s.lawyer_id,
        'office_id', s.office_id
      )
      order by s.created_at desc nulls last
    ),
    '[]'::jsonb
  )
  into v_docs
  from (
    select d.id, d.created_at, d.status, d.form_data,
           d.title, d.agent_type, d.client_name, d.lawyer_id, d.office_id
      from public.documents d
     where coalesce(d.is_exemplo, false) = false
       and (
         (cardinality(v_office_ids) > 0
          and d.office_id = any (v_office_ids)
          and (v_view_all or d.lawyer_id = v_uid))
         or (cardinality(v_office_ids) = 0
          and d.lawyer_id = v_uid)
         or (cardinality(v_office_ids) > 0
          and d.office_id is null
          and d.lawyer_id = v_uid)
       )
     order by d.created_at desc nulls last
     limit 5
  ) s;

  -- Produtividade últimos 7 dias (timezone BR)
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'dia', case extract(dow from dia)::int
          when 0 then 'Dom'
          when 1 then 'Seg'
          when 2 then 'Ter'
          when 3 then 'Qua'
          when 4 then 'Qui'
          when 5 then 'Sex'
          else 'Sáb'
        end,
        'docs', qtd,
        'data', to_char(dia, 'YYYY-MM-DD')
      )
      order by dia
    ),
    '[]'::jsonb
  )
  into v_prod
  from (
    select
      gs::date as dia,
      (
        select count(*)::int
          from public.documents d
     where coalesce(d.is_exemplo, false) = false
       and (timezone('America/Sao_Paulo', d.created_at))::date = gs::date
           and (
             (
               cardinality(v_office_ids) > 0
               and d.office_id = any (v_office_ids)
               and (v_view_all or d.lawyer_id = v_uid)
             )
             or (cardinality(v_office_ids) = 0 and d.lawyer_id = v_uid)
             or (
               cardinality(v_office_ids) > 0
               and d.office_id is null
               and d.lawyer_id = v_uid
             )
           )
      ) as qtd
    from generate_series(v_hoje - 6, v_hoje, '1 day'::interval) gs
  ) t;

  -- —— Clientes ativos ——
  select
    count(*) filter (
      where lower(coalesce(c.status, 'active')) not in ('archived', 'arquivado')
    )::int,
    count(*) filter (
      where lower(coalesce(c.status, 'active')) not in ('archived', 'arquivado')
        and c.created_at >= v_mes_ini
    )::int
  into v_clientes_ativos, v_clientes_novos_mes
  from public.clients c
  where coalesce(c.is_exemplo, false) = false
    and (
      (cardinality(v_office_ids) > 0
       and c.office_id = any (v_office_ids)
       and (v_view_all or c.lawyer_id = v_uid))
      or (cardinality(v_office_ids) = 0 and c.lawyer_id = v_uid)
      or (cardinality(v_office_ids) > 0
       and c.office_id is null
       and c.lawyer_id = v_uid)
    );

  -- —— Tarefas abertas / atrasadas ——
  select
    count(*)::int,
    count(*) filter (
      where t.prazo is not null
        and t.prazo::date < v_hoje
    )::int
  into v_tarefas_abertas, v_tarefas_atrasadas
  from public.tasks t
  where t.status is distinct from 'concluida'
    and (
      (
        cardinality(v_office_ids) > 0
        and t.office_id = any (v_office_ids)
      )
      or (
        cardinality(v_office_ids) = 0
        and t.office_id is null
        and (t.criado_por = v_uid or t.responsavel_id = v_uid)
      )
      or (
        cardinality(v_office_ids) > 0
        and t.office_id is null
        and (t.criado_por = v_uid or t.responsavel_id = v_uid)
      )
    );

  -- —— Prazos esta semana ——
  if to_regclass('public.prazos') is not null then
    select
      count(*)::int,
      to_char(
        (array_agg(p.data_prazo order by p.data_prazo))[1]::date,
        'DD/MM'
      )
    into v_prazos_semana, v_prazo_proximo
    from public.prazos p
    where coalesce(p.concluido, false) = false
      and p.data_prazo::date between v_sem_ini and v_sem_fim
      and (
        (
          cardinality(v_office_ids) > 0
          and p.office_id = any (v_office_ids)
        )
        or (cardinality(v_office_ids) = 0 and p.lawyer_id = v_uid)
        or (
          cardinality(v_office_ids) > 0
          and p.office_id is null
          and p.lawyer_id = v_uid
        )
      );
  end if;

  return jsonb_build_object(
    'peticoes_total', coalesce(v_peticoes_total, 0),
    'peticoes_mes', coalesce(v_peticoes_mes, 0),
    'clientes_ativos', coalesce(v_clientes_ativos, 0),
    'clientes_novos_mes', coalesce(v_clientes_novos_mes, 0),
    'tarefas_abertas', coalesce(v_tarefas_abertas, 0),
    'tarefas_atrasadas', coalesce(v_tarefas_atrasadas, 0),
    'prazos_semana', coalesce(v_prazos_semana, 0),
    'prazo_proximo', v_prazo_proximo,
    'produtividade_semana', coalesce(v_prod, '[]'::jsonb),
    'ultimos_documentos', coalesce(v_docs, '[]'::jsonb),
    'peticoes_status', jsonb_build_object(
      'prontas', coalesce(v_status_prontas, 0),
      'revisao', coalesce(v_status_revisao, 0),
      'rascunhos', coalesce(v_status_rascunhos, 0)
    )
  );
end;
$$;

comment on function public.dashboard_resumo(uuid) is
  'Resumo do dashboard (métricas + 5 docs + produtividade 7d). SECURITY DEFINER com auth.uid().';

revoke all on function public.dashboard_resumo(uuid) from public;
revoke all on function public.dashboard_resumo(uuid) from anon;
grant execute on function public.dashboard_resumo(uuid) to authenticated;

-- Overload sem args (PostgREST)
create or replace function public.dashboard_resumo()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select public.dashboard_resumo(null::uuid);
$$;

revoke all on function public.dashboard_resumo() from public;
revoke all on function public.dashboard_resumo() from anon;
grant execute on function public.dashboard_resumo() to authenticated;

-- ============================================================================
-- Produtividade por período (semana|mes|ano) — carregada só ao trocar aba
-- ============================================================================

create or replace function public.dashboard_produtividade(
  p_periodo text default 'semana',
  p_office_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_office_id uuid;
  v_office_ids uuid[];
  v_view_all boolean := false;
  v_hoje date;
  v_child_ids uuid[];
  v_periodo text;
  v_result jsonb;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'nao autenticado';
  end if;

  v_periodo := lower(coalesce(nullif(btrim(p_periodo), ''), 'semana'));
  if v_periodo not in ('semana', 'mes', 'ano') then
    v_periodo := 'semana';
  end if;

  select l.office_id into v_office_id
    from public.lawyers l
   where l.id = v_uid;

  select coalesce(array_agg(distinct om.office_id), '{}'::uuid[])
    into v_office_ids
    from public.office_members om
   where om.lawyer_id = v_uid;

  if exists (
    select 1
      from public.office_members om
     where om.lawyer_id = v_uid
       and om.role in ('dono', 'gestor', 'owner')
  ) then
    select coalesce(array_agg(o.id), '{}'::uuid[])
      into v_child_ids
      from public.offices o
     where o.parent_office_id = any (
       select om.office_id
         from public.office_members om
        where om.lawyer_id = v_uid
          and om.role in ('dono', 'gestor', 'owner')
     );
    v_office_ids := (
      select coalesce(array_agg(distinct x), '{}'::uuid[])
        from unnest(v_office_ids || coalesce(v_child_ids, '{}'::uuid[])) as x
    );
  end if;

  if p_office_id is not null then
    if not (p_office_id = any (v_office_ids)) and p_office_id is distinct from v_office_id then
      raise exception 'sem permissao';
    end if;
    v_office_ids := array[p_office_id];
  elsif v_office_id is not null and cardinality(v_office_ids) = 0 then
    v_office_ids := array[v_office_id];
  elsif v_office_id is not null and not (v_office_id = any (v_office_ids)) then
    v_office_ids := v_office_ids || array[v_office_id];
  end if;

  if cardinality(v_office_ids) > 0 then
    v_view_all := coalesce(public.is_office_dono(v_office_ids[1]), false)
      or coalesce(public.user_has_office_permission('view_all_clients', v_office_ids[1]), false);
  end if;

  v_hoje := (timezone('America/Sao_Paulo', now()))::date;

  if v_periodo = 'semana' then
    select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.ord), '[]'::jsonb)
      into v_result
      from (
        select
          i as ord,
          case extract(dow from (v_hoje - (6 - i)))::int
            when 0 then 'Dom' when 1 then 'Seg' when 2 then 'Ter'
            when 3 then 'Qua' when 4 then 'Qui' when 5 then 'Sex' else 'Sáb'
          end as dia,
          (
            select count(*)::int
              from public.documents d
     where coalesce(d.is_exemplo, false) = false
       and (timezone('America/Sao_Paulo', d.created_at))::date = (v_hoje - (6 - i))
               and (
                 (cardinality(v_office_ids) > 0 and d.office_id = any (v_office_ids) and (v_view_all or d.lawyer_id = v_uid))
                 or (cardinality(v_office_ids) = 0 and d.lawyer_id = v_uid)
                 or (cardinality(v_office_ids) > 0 and d.office_id is null and d.lawyer_id = v_uid)
               )
          ) as docs
        from generate_series(0, 6) as i
      ) t;
  elsif v_periodo = 'mes' then
    select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.ord), '[]'::jsonb)
      into v_result
      from (
        select
          i as ord,
          to_char(v_hoje - (29 - i), 'FMDD/FMMM') as dia,
          (
            select count(*)::int
              from public.documents d
     where coalesce(d.is_exemplo, false) = false
       and (timezone('America/Sao_Paulo', d.created_at))::date = (v_hoje - (29 - i))
               and (
                 (cardinality(v_office_ids) > 0 and d.office_id = any (v_office_ids) and (v_view_all or d.lawyer_id = v_uid))
                 or (cardinality(v_office_ids) = 0 and d.lawyer_id = v_uid)
                 or (cardinality(v_office_ids) > 0 and d.office_id is null and d.lawyer_id = v_uid)
               )
          ) as docs
        from generate_series(0, 29) as i
      ) t;
  else
    -- ano: 12 meses do ano corrente
    select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.ord), '[]'::jsonb)
      into v_result
      from (
        select
          m as ord,
          (array['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'])[m + 1] as dia,
          (
            select count(*)::int
              from public.documents d
             where coalesce(d.is_exemplo, false) = false
               and extract(year from timezone('America/Sao_Paulo', d.created_at)) = extract(year from v_hoje)
               and extract(month from timezone('America/Sao_Paulo', d.created_at)) = (m + 1)
               and (
                 (cardinality(v_office_ids) > 0 and d.office_id = any (v_office_ids) and (v_view_all or d.lawyer_id = v_uid))
                 or (cardinality(v_office_ids) = 0 and d.lawyer_id = v_uid)
                 or (cardinality(v_office_ids) > 0 and d.office_id is null and d.lawyer_id = v_uid)
               )
          ) as docs
        from generate_series(0, 11) as m
      ) t;
  end if;

  return jsonb_build_object(
    'periodo', v_periodo,
    'pontos', coalesce(v_result, '[]'::jsonb)
  );
end;
$$;

comment on function public.dashboard_produtividade(text, uuid) is
  'Série de produtividade do dashboard por período (semana|mes|ano).';

revoke all on function public.dashboard_produtividade(text, uuid) from public;
revoke all on function public.dashboard_produtividade(text, uuid) from anon;
grant execute on function public.dashboard_produtividade(text, uuid) to authenticated;

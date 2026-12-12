-- =============================================================================
-- SEC Advisor — policies sempre-verdadeiras, grants SECURITY DEFINER,
-- search_path, storage selfies/logos.
-- Idempotente. Colar no SQL Editor se usar o arquivo _COPIAR_.
-- NÃO rodar via supabase db push neste fluxo.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1) office_invites — UPDATE restrito (dono/gestor/invite_members/super admin)
-- Aceite do convidado: SOMENTE via accept_office_invite (SECURITY DEFINER).
-- ---------------------------------------------------------------------------
drop policy if exists invites_update on public.office_invites;
drop policy if exists office_invites_update on public.office_invites;

create policy office_invites_update on public.office_invites
  for update to authenticated
  using (
    public.is_super_admin()
    or public.is_office_dono(office_id)
    or public.user_has_office_permission('invite_members', office_id)
  )
  with check (
    public.is_super_admin()
    or public.is_office_dono(office_id)
    or public.user_has_office_permission('invite_members', office_id)
  );

-- ---------------------------------------------------------------------------
-- 2) support_tickets — admin vs autor
-- ---------------------------------------------------------------------------
drop policy if exists tickets_update_admin on public.support_tickets;
drop policy if exists support_tickets_update_own_or_admin on public.support_tickets;
drop policy if exists support_tickets_update_admin on public.support_tickets;
drop policy if exists support_tickets_update_own on public.support_tickets;

create policy support_tickets_update_admin on public.support_tickets
  for update to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Autor pode atualizar o próprio ticket sem transferir a outra pessoa
create policy support_tickets_update_own on public.support_tickets
  for update to authenticated
  using (lawyer_id = (select auth.uid()))
  with check (lawyer_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 3) accept_office_invite — valida código, validade, usado/revogado e e-mail
-- ---------------------------------------------------------------------------
create or replace function public.accept_office_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_invite public.office_invites%rowtype;
  v_uid uuid := (select auth.uid());
  v_email text;
  v_role text := 'advogado';
  v_role_id uuid;
  v_owner_id uuid;
  v_nome text;
  v_office_nome text;
  v_atual_office uuid;
  v_atual_owner uuid;
  v_deve_sync boolean := false;
  v_invite_email text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Não autenticado', 'codigo', 'nao_autenticado');
  end if;

  select * into v_invite
    from public.office_invites
   where code = trim(p_code)
   for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Convite inválido', 'codigo', 'invalido');
  end if;

  if v_invite.status = 'revogado' or v_invite.revoked_at is not null then
    return jsonb_build_object('ok', false, 'error', 'Convite revogado', 'codigo', 'revogado');
  end if;

  if coalesce(v_invite.used, false) or v_invite.status = 'aceito' then
    return jsonb_build_object('ok', false, 'error', 'Convite já utilizado', 'codigo', 'usado');
  end if;

  if v_invite.expires_at is not null and v_invite.expires_at < now() then
    update public.office_invites
       set status = 'expirado'
     where code = v_invite.code;
    return jsonb_build_object('ok', false, 'error', 'Convite expirado', 'codigo', 'expirado');
  end if;

  -- Convite por e-mail: só a conta destinatária
  v_invite_email := nullif(lower(trim(coalesce(v_invite.email, ''))), '');
  if coalesce(v_invite.invite_type, '') = 'email' and v_invite_email is not null then
    select lower(trim(coalesce(email, ''))) into v_email
      from auth.users where id = v_uid;
    if v_email is null or v_email = '' or v_email is distinct from v_invite_email then
      return jsonb_build_object(
        'ok', false,
        'error', 'Este convite foi enviado para outro e-mail',
        'codigo', 'email_mismatch',
        'email_convite', v_invite_email
      );
    end if;
  end if;

  v_role_id := v_invite.role_id;
  if v_role_id is null then
    select id into v_role_id
      from public.office_roles
     where office_id = v_invite.office_id and lower(nome) = 'advogado'
     limit 1;
  end if;

  insert into public.office_members (office_id, lawyer_id, role, role_id)
  values (v_invite.office_id, v_uid, v_role, v_role_id)
  on conflict (office_id, lawyer_id) do update
    set role = excluded.role,
        role_id = excluded.role_id;

  select office_id into v_atual_office from public.lawyers where id = v_uid;
  if v_atual_office is null then
    v_deve_sync := true;
  elsif v_atual_office is distinct from v_invite.office_id then
    select owner_id into v_atual_owner from public.offices where id = v_atual_office;
    if v_atual_owner = v_uid then
      v_deve_sync := true;
    end if;
  end if;

  if v_deve_sync then
    update public.lawyers
       set office_id = v_invite.office_id,
           office_role = 'member'
     where id = v_uid;
  end if;

  update public.office_invites
     set used = true,
         status = 'aceito',
         accepted_at = now(),
         accepted_by = v_uid
   where code = v_invite.code;

  select coalesce(nullif(trim(name), ''), email, 'Novo membro') into v_nome
    from public.lawyers where id = v_uid;

  select coalesce(nullif(trim(nome), ''), 'escritório') into v_office_nome
    from public.offices where id = v_invite.office_id;

  select owner_id into v_owner_id from public.offices where id = v_invite.office_id;

  begin
    if v_owner_id is not null and v_owner_id <> v_uid
       and to_regprocedure('public.criar_notificacao(uuid, text, text, text, text, uuid, uuid, text, text, uuid, text, int, jsonb)') is not null then
      perform public.criar_notificacao(
        v_owner_id,
        v_nome || ' aceitou o convite',
        'invite_accepted',
        'Entrou no ' || v_office_nome,
        '/equipe',
        v_invite.office_id,
        v_uid,
        v_invite.code,
        'sistema',
        null, 'done', 100,
        jsonb_build_object('event', 'invite_accepted')
      );
    end if;
  exception when others then
    null;
  end;

  return jsonb_build_object(
    'ok', true,
    'office_id', v_invite.office_id,
    'office_nome', v_office_nome,
    'role', v_role,
    'role_id', v_role_id
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 4) search_path fixo nas 8 funções apontadas (+ ALTER seguro)
-- ---------------------------------------------------------------------------
do $$
begin
  -- default_role_permissions(text)
  if to_regprocedure('public.default_role_permissions(text)') is not null then
    execute 'alter function public.default_role_permissions(text) set search_path = public';
  end if;
  if to_regprocedure('public.fn_increment_docs()') is not null then
    execute 'alter function public.fn_increment_docs() set search_path = public';
  end if;
  if to_regprocedure('public.fn_updated_at()') is not null then
    execute 'alter function public.fn_updated_at() set search_path = public';
  end if;
  if to_regprocedure('public.modulos_ativos_do_escritorio()') is not null then
    execute 'alter function public.modulos_ativos_do_escritorio() set search_path = public';
  end if;
  if to_regprocedure('public.vos_do_escritorio()') is not null then
    execute 'alter function public.vos_do_escritorio() set search_path = public';
  end if;
  if to_regprocedure('public.vos_do_escritorio(uuid)') is not null then
    execute 'alter function public.vos_do_escritorio(uuid) set search_path = public';
  end if;
  if to_regprocedure('public.trg_modelos_pessoais_updated_at()') is not null then
    execute 'alter function public.trg_modelos_pessoais_updated_at() set search_path = public';
  end if;
  if to_regprocedure('public.trg_finance_lancamentos_updated_at()') is not null then
    execute 'alter function public.trg_finance_lancamentos_updated_at() set search_path = public';
  end if;
  if to_regprocedure('public.chat_pref_esta_silenciada(timestamptz, boolean)') is not null then
    execute 'alter function public.chat_pref_esta_silenciada(timestamptz, boolean) set search_path = public';
  end if;
end $$;

-- Qualquer SECURITY DEFINER em public sem search_path → public, pg_temp
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.prosecdef
       and (
         p.proconfig is null
         or not exists (
           select 1 from unnest(p.proconfig) c where c like 'search_path=%'
         )
       )
  loop
    execute format('alter function %s set search_path = public, pg_temp', r.sig);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 5) Hardening ensure_* (auth) — ainda usáveis pelo app autenticado
-- ---------------------------------------------------------------------------
create or replace function public.ensure_office_default_roles(p_office_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ceo_id uuid;
  v_adv_id uuid;
begin
  if p_office_id is null then
    return;
  end if;

  -- service_role (sem JWT) ou membro com permissão / dono / super admin
  if v_uid is not null then
    if not (
      public.is_super_admin()
      or public.is_office_dono(p_office_id)
      or public.can_access_office(p_office_id)
    ) then
      raise exception 'nao_autorizado';
    end if;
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

  if to_regprocedure('public.ensure_finance_default_categories(uuid)') is not null then
    perform public.ensure_finance_default_categories(p_office_id);
  end if;
end;
$$;

-- finance_sync_atrasados / finance_notify: exige office_id + permissão quando há JWT
create or replace function public.finance_sync_atrasados(p_office_id uuid default null)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count int := 0;
begin
  if v_uid is not null then
    if p_office_id is null then
      raise exception 'office_obrigatorio';
    end if;
    if not public.is_super_admin() and not public.can_access_office(p_office_id) then
      raise exception 'nao_autorizado';
    end if;
  end if;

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

create or replace function public.finance_notify_vencimentos(p_office_id uuid default null)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  r record;
  m record;
  v_count int := 0;
  v_titulo text;
  v_corpo text;
  v_tipo text;
  v_ref text;
begin
  if v_uid is not null then
    if p_office_id is null then
      raise exception 'office_obrigatorio';
    end if;
    if not public.is_super_admin() and not public.can_access_office(p_office_id) then
      raise exception 'nao_autorizado';
    end if;
  end if;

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

-- ---------------------------------------------------------------------------
-- 6) Grants: revogar PUBLIC/anon em TODAS SECURITY DEFINER; classificar a/b/c/d
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.prosecdef
  loop
    execute format('revoke all on function %s from public', r.sig);
    execute format('revoke all on function %s from anon', r.sig);
  end loop;
end $$;

-- (a) TRIGGERS — sem EXECUTE para authenticated
do $$
declare
  nomes text[] := array[
    'chat_add_office_member_to_geral',
    'chat_add_to_geral',
    'chat_after_member_leave',
    'chat_messages_update_guard',
    'chat_notify_members',
    'chat_reads_mark_notifications',
    'chat_update_conversation_ts',
    'notifications_sync_chat_read',
    'office_members_notify_role_change',
    'offices_after_insert_chat',
    'trg_office_invites_apply_ttl',
    'trg_office_roles_protect_system',
    'trg_offices_seed_roles',
    'trg_modelos_pessoais_updated_at',
    'trg_finance_lancamentos_updated_at',
    'trg_modelos_pessoais_usos_count',
    'fn_updated_at',
    'fn_increment_docs'
  ];
  r record;
begin
  for r in
    select p.oid::regprocedure as sig, p.proname
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.prosecdef
       and (
         p.proname = any (nomes)
         or p.proname like 'trg_%'
       )
  loop
    execute format('revoke all on function %s from authenticated', r.sig);
  end loop;
end $$;

-- (b) INTERNAS / CRON / SERVIDOR — só service_role
do $$
declare
  nomes text[] := array[
    'armazenamento_lixeira_expirada',
    'armazenamento_somar_bytes',
    'consumir_cota',
    'consumir_rate_mensagens_hora',
    'criar_notificacao',
    'chat_insert_system_message'
  ];
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.prosecdef
       and p.proname = any (nomes)
  loop
    execute format('revoke all on function %s from authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;
end $$;

-- (c) RPCs DO APP + (d) HELPERS RLS — authenticated + service_role
do $$
declare
  nomes text[] := array[
    -- app
    'accept_office_invite',
    'salvar_escritorio',
    'salvar_modulos_ativos',
    'dashboard_resumo',
    'dashboard_produtividade',
    'abrir_conversa_pessoal',
    'criar_grupo',
    'chat_create_group',
    'chat_add_group_members',
    'chat_remove_group_member',
    'chat_set_group_admin',
    'chat_set_grupo_fechado',
    'chat_update_group',
    'chat_delete_group',
    'chat_ensure_participante',
    'chat_hide_conversation',
    'chat_set_muted',
    'chat_set_silenciada',
    'chat_unread_per_conv',
    'chat_unread_total',
    'notifications_mark_all_read',
    'notifications_mark_chat_read',
    'notifications_clear_all',
    'ensure_office_default_roles',
    'ensure_finance_default_categories',
    'ensure_chat_geral_unidade',
    'ensure_chat_geral_todas_unidades',
    'finance_sync_honorarios_contrato',
    'finance_notify_vencimentos',
    'finance_sync_atrasados',
    'finance_lancar_exito',
    'mesclar_clientes_duplicados',
    'clientes_visiveis',
    'cliente_visivel',
    'atualizar_cliente_basico',
    'tarefas_do_cliente',
    'mover_cliente_escritorio',
    'concluir_tarefas_por_peticao',
    'modulos_ativos_do_escritorio',
    'ia_faq_registrar_uso',
    'conteudo_plano_efetivo',
    'conteudo_pode_ver',
    'conteudo_pode_ver_aula',
    'conteudo_pode_ver_modelo',
    'conteudo_pode_ver_modulo',
    'conteudo_tem_acesso_pessoa',
    'conteudo_tem_compra',
    -- helpers RLS
    'is_office_member',
    'is_office_dono',
    'can',
    'can_access_office',
    'can_manage_task',
    'can_see_task',
    'mesmo_escritorio',
    'is_membro_conversa',
    'sou_membro_conversa',
    'sou_admin_conversa',
    'is_participante',
    'is_admin_grupo',
    'is_dono_grupo',
    'is_gestor_unidade',
    'is_matriz_dono',
    'is_super_admin',
    'is_task_assignee',
    'is_task_watcher',
    'is_task_office_member',
    'current_office_id',
    'user_has_office_permission',
    'user_office_permissions',
    'accessible_office_ids',
    'chat_office_acessivel',
    'chat_office_compartilhado',
    'chat_office_ids_do_usuario',
    'chat_usuario_membro_office',
    'chat_pref_esta_silenciada',
    'chat_nome_membro',
    'pode_criar_grupo',
    'notif_pref_enabled',
    'meu_acesso_total',
    'meu_cargo',
    'meu_office_role',
    'default_role_permissions'
  ];
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.prosecdef
       and p.proname = any (nomes)
  loop
    execute format('grant execute on function %s to authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 7) STORAGE — selfies privado; logos sem listagem ampla
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'selfies',
  'selfies',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists selfies_select on storage.objects;
create policy selfies_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'selfies'
    and (
      (select auth.uid())::text = (storage.foldername(name))[1]
      or public.is_super_admin()
      or exists (
        select 1
          from public.office_members om_eu
          join public.office_members om_alvo
            on om_alvo.office_id = om_eu.office_id
         where om_eu.lawyer_id = (select auth.uid())
           and om_alvo.lawyer_id::text = (storage.foldername(name))[1]
      )
    )
  );

drop policy if exists selfies_insert on storage.objects;
create policy selfies_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'selfies'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

drop policy if exists selfies_update on storage.objects;
create policy selfies_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'selfies'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'selfies'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

drop policy if exists selfies_delete on storage.objects;
create policy selfies_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'selfies'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

-- Logos: mantém bucket público para getPublicUrl, remove listagem ampla
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'logos',
  'logos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/jpg', 'image/svg+xml']
)
on conflict (id) do update
  set public = true,
      file_size_limit = coalesce(excluded.file_size_limit, storage.buckets.file_size_limit),
      allowed_mime_types = coalesce(excluded.allowed_mime_types, storage.buckets.allowed_mime_types);

drop policy if exists logos_select on storage.objects;

-- Upload/alteração só do próprio usuário (pasta = uid) ou dono do office path
drop policy if exists logos_insert on storage.objects;
create policy logos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'logos'
    and (
      (select auth.uid())::text = (storage.foldername(name))[1]
      or (
        (storage.foldername(name))[1] = 'offices'
        and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.is_office_dono(((storage.foldername(name))[2])::uuid)
      )
      or (
        (storage.foldername(name))[1] = 'chat-groups'
        and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.can_access_office(((storage.foldername(name))[2])::uuid)
      )
    )
  );

drop policy if exists logos_update on storage.objects;
create policy logos_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'logos'
    and (
      (select auth.uid())::text = (storage.foldername(name))[1]
      or (
        (storage.foldername(name))[1] = 'offices'
        and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.is_office_dono(((storage.foldername(name))[2])::uuid)
      )
      or (
        (storage.foldername(name))[1] = 'chat-groups'
        and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.can_access_office(((storage.foldername(name))[2])::uuid)
      )
    )
  )
  with check (
    bucket_id = 'logos'
    and (
      (select auth.uid())::text = (storage.foldername(name))[1]
      or (
        (storage.foldername(name))[1] = 'offices'
        and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.is_office_dono(((storage.foldername(name))[2])::uuid)
      )
      or (
        (storage.foldername(name))[1] = 'chat-groups'
        and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.can_access_office(((storage.foldername(name))[2])::uuid)
      )
    )
  );

drop policy if exists logos_delete on storage.objects;
create policy logos_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'logos'
    and (
      (select auth.uid())::text = (storage.foldername(name))[1]
      or (
        (storage.foldername(name))[1] = 'offices'
        and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.is_office_dono(((storage.foldername(name))[2])::uuid)
      )
      or public.is_super_admin()
    )
  );

-- URLs públicas antigas de selfie → path no bucket (assinatura no app)
update public.lawyers
set selfie_url = regexp_replace(
  split_part(selfie_url, '?', 1),
  '^.*/storage/v1/object/(public|sign|authenticated)/selfies/',
  ''
)
where selfie_url ~ '/storage/v1/object/(public|sign|authenticated)/selfies/';

comment on column public.lawyers.selfie_url is
  'Path da selfie no bucket privado selfies (ex.: <uid>/selfie.jpg) ou URL assinada temporária.';

grant execute on function public.accept_office_invite(text) to authenticated, service_role;
revoke all on function public.accept_office_invite(text) from public, anon;

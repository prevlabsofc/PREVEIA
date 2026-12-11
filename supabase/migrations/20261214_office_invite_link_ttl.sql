-- TTL de convites por LINK: 10 minutos.
-- Convites por EMAIL: sem expires_at (válidos até aceite ou revogação).

-- ---------------------------------------------------------------------------
-- 1) Trigger: ao inserir, aplica regra por invite_type
-- ---------------------------------------------------------------------------
create or replace function public.trg_office_invites_apply_ttl()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- Normaliza tipo a partir do e-mail quando omitido
  if new.invite_type is null or btrim(new.invite_type) = '' then
    new.invite_type := case when new.email is not null and btrim(new.email) <> '' then 'email' else 'link' end;
  end if;

  if new.invite_type = 'link' then
    -- Sempre 10 minutos a partir da criação (ou do momento do insert)
    new.expires_at := coalesce(new.created_at, now()) + interval '10 minutes';
  elsif new.invite_type = 'email' then
    -- E-mail: sem TTL de link; vale até aceito/revogado
    new.expires_at := null;
  end if;

  if new.status is null or btrim(new.status) = '' then
    new.status := 'pendente';
  end if;

  return new;
end;
$$;

drop trigger if exists office_invites_apply_ttl on public.office_invites;
create trigger office_invites_apply_ttl
  before insert on public.office_invites
  for each row
  execute function public.trg_office_invites_apply_ttl();

revoke all on function public.trg_office_invites_apply_ttl() from public, anon;

-- ---------------------------------------------------------------------------
-- 2) Backfill: links pendentes sem expires_at → created_at + 10 min
-- ---------------------------------------------------------------------------
update public.office_invites
   set expires_at = created_at + interval '10 minutes'
 where coalesce(invite_type, case when email is not null then 'email' else 'link' end) = 'link'
   and expires_at is null
   and coalesce(used, false) = false
   and coalesce(status, 'pendente') = 'pendente'
   and revoked_at is null;

update public.office_invites
   set status = 'expirado'
 where coalesce(invite_type, case when email is not null then 'email' else 'link' end) = 'link'
   and expires_at is not null
   and expires_at < now()
   and coalesce(used, false) = false
   and coalesce(status, 'pendente') = 'pendente'
   and revoked_at is null;

-- E-mails: remove TTL residual (passam a valer até aceite/revogação)
update public.office_invites
   set expires_at = null
 where coalesce(invite_type, case when email is not null then 'email' else 'link' end) = 'email'
   and expires_at is not null
   and coalesce(used, false) = false
   and coalesce(status, 'pendente') = 'pendente'
   and revoked_at is null;

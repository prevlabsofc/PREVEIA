-- Marca como expirados convites de LINK com mais de 10 minutos
-- (inclui os criados antes da regra de TTL, que ainda tinham expires_at longo).

update public.office_invites
   set status = 'expirado',
       expires_at = least(
         coalesce(expires_at, created_at + interval '10 minutes'),
         created_at + interval '10 minutes'
       )
 where coalesce(invite_type, case when email is not null and btrim(email) <> '' then 'email' else 'link' end) = 'link'
   and coalesce(used, false) = false
   and coalesce(status, 'pendente') = 'pendente'
   and revoked_at is null
   and (
     expires_at is null
     or expires_at < now()
     or created_at + interval '10 minutes' < now()
     or expires_at > created_at + interval '10 minutes'
   );

-- Normaliza expires_at residual de links ainda pendentes (criados há < 10 min)
-- para created_at + 10 minutes.
update public.office_invites
   set expires_at = created_at + interval '10 minutes'
 where coalesce(invite_type, case when email is not null and btrim(email) <> '' then 'email' else 'link' end) = 'link'
   and coalesce(used, false) = false
   and coalesce(status, 'pendente') = 'pendente'
   and revoked_at is null
   and expires_at is distinct from created_at + interval '10 minutes'
   and created_at + interval '10 minutes' >= now();

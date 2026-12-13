-- Tutorial do chat IA Geral: só na 1ª entrada no sistema.
-- Contas que já usam o app (conversa IA ou documento gerado) não veem de novo.
-- Cole no SQL Editor do Supabase Dashboard.

alter table public.lawyers
  add column if not exists tutorial_chat_concluido boolean not null default false;

comment on column public.lawyers.tutorial_chat_concluido is
  'True quando o usuário concluiu ou fechou o tutorial do chat IA. False = mostrar só no 1º uso.';

-- Já usam o sistema: têm conversa na IA ou já geraram documento / consumiram cota.
update public.lawyers l
set tutorial_chat_concluido = true
where l.tutorial_chat_concluido = false
  and (
    exists (
      select 1
      from public.ia_conversations c
      where c.lawyer_id = l.id
    )
    or coalesce(l.docs_used_total, 0) > 0
    or coalesce(l.docs_count, 0) > 0
    or coalesce(l.docs_trial_used, 0) > 0
    or (
      l.tutorial_minis is not null
      and (l.tutorial_minis ->> 'ia') in ('true', 't', '1')
    )
  );

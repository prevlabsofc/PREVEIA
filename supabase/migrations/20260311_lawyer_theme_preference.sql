-- Preferência de tema da UI (claro / escuro / automático do sistema)
alter table public.lawyers
  add column if not exists theme_preference text
  check (theme_preference is null or theme_preference in ('light', 'dark', 'system'));

comment on column public.lawyers.theme_preference is
  'Preferência de tema: light | dark | system (automático). Default implícito: system.';

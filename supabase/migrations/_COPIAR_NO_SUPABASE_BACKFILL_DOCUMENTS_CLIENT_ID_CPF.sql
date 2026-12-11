-- =============================================================================
-- COPIAR NO SUPABASE (SQL Editor) — backfill documents.client_id via CPF
-- =============================================================================
-- Liga petições/documentos antigos (sem client_id) ao cliente do mesmo escritório
-- quando o CPF em form_data bate com EXATAMENTE um cliente.
-- Idempotente. Não rode `supabase db push` daqui — cole no SQL Editor.
-- =============================================================================

with docs_cpf as (
  select
    d.id as document_id,
    coalesce(
      d.office_id,
      (select l.office_id from public.lawyers l where l.id = d.lawyer_id)
    ) as office_id,
    nullif(
      regexp_replace(
        coalesce(
          d.form_data->>'cpf',
          d.form_data->>'CPF',
          d.form_data->>'cpf_cliente',
          ''
        ),
        '[^0-9]',
        '',
        'g'
      ),
      ''
    ) as cpf_digits
  from public.documents d
  where d.client_id is null
),
matches as (
  select
    dc.document_id,
    c.id as client_id,
    count(*) over (partition by dc.document_id) as qtd
  from docs_cpf dc
  join public.clients c
    on c.office_id = dc.office_id
   and regexp_replace(coalesce(c.cpf, ''), '[^0-9]', '', 'g') = dc.cpf_digits
  where dc.office_id is not null
    and dc.cpf_digits is not null
    and length(dc.cpf_digits) = 11
)
update public.documents d
   set client_id = m.client_id
  from matches m
 where d.id = m.document_id
   and d.client_id is null
   and m.qtd = 1;

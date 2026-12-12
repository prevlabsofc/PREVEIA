-- Assinatura: entrada até 5 MB (PNG/JPG/PDF processados no cliente → PNG).
-- O bucket continua privado; mime permanece image/png (conversão no navegador).

update storage.buckets
set file_size_limit = 5242880
where id = 'signatures';

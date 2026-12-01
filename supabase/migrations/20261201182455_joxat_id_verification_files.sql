-- ID-verifiering: joxaren laddar upp bilder på ID-handling och selfie i den privata mappen <uid>/id/.
-- Läsning styrs av private_read: bara ägaren och admin (mappen heter inte 'cv').
drop policy if exists private_insert_own on storage.objects;
create policy private_insert_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'private'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (storage.foldername(name))[2] in ('cv', 'job', 'id')
  );

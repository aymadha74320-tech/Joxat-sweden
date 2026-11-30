-- Joxat Sweden – steg 3: privat lagring för CV och jobbfoton.
--   private/<uid>/cv/…   CV (PDF): alla inloggade kan öppna via tillfällig signerad länk
--   private/<uid>/job/…  före/efter-bilder: bara den som tog dem och admin
-- Den publika bucketen "uploads" tar bara emot bilder (profil-, jobb- och chattbilder).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('private', 'private', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'])
on conflict (id) do nothing;

update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
 where id = 'uploads';

create policy private_insert_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'private'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (storage.foldername(name))[2] in ('cv', 'job')
  );

create policy private_read on storage.objects for select to authenticated
  using (
    bucket_id = 'private'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (storage.foldername(name))[2] = 'cv'
      or public.is_admin()
    )
  );

create policy private_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'private' and (storage.foldername(name))[1] = auth.uid()::text);

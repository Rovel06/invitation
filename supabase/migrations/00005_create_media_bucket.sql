-- Espace de stockage des médias du billet (vidéo de fond de la section « Votre Réponse »).
-- Lecture publique : tous les invités voient la vidéo.
-- Écriture réservée aux comptes connectés (les mariés) : import, remplacement, suppression.
-- Pensez à désactiver les inscriptions publiques dans Supabase
-- (Authentication > Providers > Email > « Allow new users to sign up »)
-- afin que seuls les comptes créés par vous puissent modifier la vidéo.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 52428800, array['video/mp4', 'video/webm'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "media_public_read" on storage.objects;
create policy "media_public_read" on storage.objects
  for select to public
  using (bucket_id = 'media');

drop policy if exists "media_auth_insert" on storage.objects;
create policy "media_auth_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media');

drop policy if exists "media_auth_update" on storage.objects;
create policy "media_auth_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'media')
  with check (bucket_id = 'media');

drop policy if exists "media_auth_delete" on storage.objects;
create policy "media_auth_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'media');

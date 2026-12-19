-- Photos des articles du stand.
-- À exécuter sur le projet Supabase Virtual Lan, après restauration.sql.

alter table public.nvg_resto_items add column if not exists image_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resto-img', 'resto-img', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 2097152,
      allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "resto-img lecture" on storage.objects;
create policy "resto-img lecture" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'resto-img');

drop policy if exists "resto-img envoi" on storage.objects;
create policy "resto-img envoi" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'resto-img' and public.nvg_resto_is_staff());

drop policy if exists "resto-img remplacement" on storage.objects;
create policy "resto-img remplacement" on storage.objects
  for update to authenticated
  using (bucket_id = 'resto-img' and public.nvg_resto_is_staff())
  with check (bucket_id = 'resto-img' and public.nvg_resto_is_staff());

drop policy if exists "resto-img retrait" on storage.objects;
create policy "resto-img retrait" on storage.objects
  for delete to authenticated
  using (bucket_id = 'resto-img' and public.nvg_resto_is_staff());

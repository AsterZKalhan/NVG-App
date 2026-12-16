-- Photo de la fiche bénévole.
-- Le fichier vit dans le bucket public volunteers, sous <user_id>/photo.jpg.
-- Elle ne remplace pas l'avatar du compte NVG.
-- À exécuter dans l'éditeur SQL Supabase.

alter table public.nvg_volunteers add column if not exists photo_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('volunteers', 'volunteers', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 2097152,
      allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "volunteers photo lecture" on storage.objects;
create policy "volunteers photo lecture" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'volunteers');

drop policy if exists "volunteers photo envoi" on storage.objects;
create policy "volunteers photo envoi" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'volunteers'
    and public.nvg_is_volunteer(auth.uid()::text)
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "volunteers photo remplacement" on storage.objects;
create policy "volunteers photo remplacement" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'volunteers'
    and public.nvg_is_volunteer(auth.uid()::text)
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'volunteers'
    and public.nvg_is_volunteer(auth.uid()::text)
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "volunteers photo retrait" on storage.objects;
create policy "volunteers photo retrait" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'volunteers'
    and (
      public.nvg_is_admin()
      or (
        public.nvg_is_volunteer(auth.uid()::text)
        and (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );

create or replace function public.nvg_volunteer_set_photo(p_path text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_path text := nullif(trim(coalesce(p_path, '')), '');
begin
  if not public.nvg_is_volunteer(v_uid) then
    raise exception 'réservé aux comptes bénévoles';
  end if;
  if v_path is not null and v_path is distinct from v_uid || '/photo.jpg' then
    raise exception 'photo invalide';
  end if;
  update public.nvg_volunteers
     set photo_path = v_path,
         updated_at = now()
   where user_id = v_uid;
end;
$$;

revoke all on function public.nvg_volunteer_set_photo(text) from public, anon;
grant execute on function public.nvg_volunteer_set_photo(text) to authenticated;

drop function if exists public.nvg_volunteer_admin_list();

create function public.nvg_volunteer_admin_list()
returns table (
  user_id text,
  name text,
  email text,
  first_name text,
  last_name text,
  birth_date date,
  phone text,
  city text,
  roles text[],
  availability text,
  comment text,
  emergency_name text,
  emergency_phone text,
  status text,
  admin_note text,
  photo_path text,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;

  return query
  select u.id, u.name, u.email, u.first_name, u.last_name, u.birth_date,
         v.phone, v.city, v.roles, v.availability, v.comment,
         v.emergency_name, v.emergency_phone, v.status, v.admin_note,
         v.photo_path, v.created_at, v.updated_at
  from public.nvg_volunteers v
  join public.nvg_users u on u.id = v.user_id
  order by v.created_at desc;
end;
$$;

revoke all on function public.nvg_volunteer_admin_list() from public, anon;
grant execute on function public.nvg_volunteer_admin_list() to authenticated;

create or replace function public.nvg_volunteer_applicants()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc)
    from (
      select a.id, a.first_name, a.pseudo, a.age, a.status, a.last_name, a.contact_email,
             a.city, a.phone, a.note, a.experience, a.experience_text, a.knows_virtual_lan,
             a.did_lan, a.slots, a.interests, a.created_at, t.name as tournament_name, t.id as tournament_id,
             v.photo_path
      from public.nvg_volunteer_applications a
      join public.nvg_tournaments t on t.id = a.tournament_id
      left join public.nvg_volunteers v on v.user_id = a.user_id
    ) x
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.nvg_volunteer_applicants() from public, anon;
grant execute on function public.nvg_volunteer_applicants() to authenticated;

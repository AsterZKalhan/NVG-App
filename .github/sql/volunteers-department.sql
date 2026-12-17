-- Département sur la fiche bénévole.
-- Le site n'affiche que le numéro, entre parenthèses après la ville.
-- À exécuter dans l'éditeur SQL Supabase.

alter table public.nvg_volunteers add column if not exists department text;

create or replace function public.nvg_department_code(p_code text)
returns text
language sql
immutable
as $$
  select case
    when nullif(trim(coalesce(p_code, '')), '') is null then null
    when trim(p_code) = any (array[
      '01','02','03','04','05','06','07','08','09','10','11','12','13','14','15','16',
      '17','18','19','21','22','23','24','25','26','27','28','29','2A','2B','30','31',
      '32','33','34','35','36','37','38','39','40','41','42','43','44','45','46','47',
      '48','49','50','51','52','53','54','55','56','57','58','59','60','61','62','63',
      '64','65','66','67','68','69','70','71','72','73','74','75','76','77','78','79',
      '80','81','82','83','84','85','86','87','88','89','90','91','92','93','94','95',
      '971','972','973','974','976'
    ]::text[]) then trim(p_code)
    else null
  end;
$$;

drop function if exists public.nvg_volunteer_save_identity(text, text, text, int, text, text);

create function public.nvg_volunteer_save_identity(
  p_name text,
  p_first_name text,
  p_last_name text,
  p_age int,
  p_city text,
  p_department text,
  p_email text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_department text := public.nvg_department_code(p_department);
begin
  if not public.nvg_is_volunteer(v_uid) then
    raise exception 'réservé aux comptes bénévoles';
  end if;
  if nullif(trim(coalesce(p_name, '')), '') is null
     or nullif(trim(coalesce(p_first_name, '')), '') is null
     or nullif(trim(coalesce(p_last_name, '')), '') is null
     or nullif(trim(coalesce(p_city, '')), '') is null
     or nullif(trim(coalesce(p_email, '')), '') is null
     or v_department is null
     or p_age is null or p_age < 10 or p_age > 99 then
    raise exception 'nom, prénom, pseudo, âge, ville, département et mail sont obligatoires';
  end if;
  if trim(p_email) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'e-mail de contact invalide';
  end if;

  update public.nvg_users
     set name = trim(p_name),
         first_name = trim(p_first_name),
         last_name = trim(p_last_name)
   where id = v_uid;

  update public.nvg_volunteers
     set city = trim(p_city),
         department = v_department,
         age = p_age,
         contact_email = trim(p_email),
         status = case when status = 'pending' then 'confirmed' else status end,
         updated_at = now()
   where user_id = v_uid;
end;
$$;

revoke all on function public.nvg_volunteer_save_identity(text, text, text, int, text, text, text) from public, anon;
grant execute on function public.nvg_volunteer_save_identity(text, text, text, int, text, text, text) to authenticated;

drop function if exists public.nvg_volunteer_admin_update(text, text, text, text, text, text);

create function public.nvg_volunteer_admin_update(
  p_user_id text,
  p_name text,
  p_first_name text,
  p_last_name text,
  p_city text,
  p_department text,
  p_admin_note text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_department text := public.nvg_department_code(p_department);
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  if nullif(trim(coalesce(p_name, '')), '') is null
     or char_length(trim(p_name)) > 40
     or nullif(trim(coalesce(p_first_name, '')), '') is null
     or char_length(trim(p_first_name)) > 60
     or nullif(trim(coalesce(p_last_name, '')), '') is null
     or char_length(trim(p_last_name)) > 60 then
    raise exception 'pseudo, prénom et nom sont obligatoires';
  end if;
  if char_length(trim(coalesce(p_city, ''))) > 80 then
    raise exception 'ville trop longue';
  end if;
  if nullif(trim(coalesce(p_department, '')), '') is not null and v_department is null then
    raise exception 'département inconnu';
  end if;
  if char_length(coalesce(p_admin_note, '')) > 2000 then
    raise exception 'note trop longue';
  end if;
  if not exists (select 1 from public.nvg_volunteers where user_id = p_user_id) then
    raise exception 'bénévole introuvable';
  end if;

  update public.nvg_users
     set name = trim(p_name),
         first_name = trim(p_first_name),
         last_name = trim(p_last_name)
   where id = p_user_id;

  update public.nvg_volunteers
     set city = nullif(trim(coalesce(p_city, '')), ''),
         department = v_department,
         admin_note = nullif(trim(coalesce(p_admin_note, '')), ''),
         updated_at = now()
   where user_id = p_user_id;
end;
$$;

revoke all on function public.nvg_volunteer_admin_update(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.nvg_volunteer_admin_update(text, text, text, text, text, text, text) to authenticated;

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
  department text,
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
         v.phone, v.city, v.department, v.roles, v.availability, v.comment,
         v.emergency_name, v.emergency_phone, v.status, v.admin_note,
         v.photo_path, v.created_at, v.updated_at
    from public.nvg_volunteers v
    join public.nvg_users u on u.id = v.user_id
   where u.rank = 'Bénévole' or u.account_kind = 'volunteer'
   order by v.created_at desc;
end;
$$;

revoke all on function public.nvg_volunteer_admin_list() from public, anon;
grant execute on function public.nvg_volunteer_admin_list() to authenticated;

-- La fiche bénévole garde l'identité (nom, prénom, pseudo, âge, ville, mail).
-- Le membre est confirmé dès l'inscription.
-- « Bénévole confirmé » se décide par candidature, pas sur le compte.
-- À exécuter après volunteers-interests.sql.

alter table public.nvg_volunteers add column if not exists age int;
alter table public.nvg_volunteers add column if not exists contact_email text;
alter table public.nvg_volunteers alter column status set default 'confirmed';

update public.nvg_volunteers
   set status = 'confirmed'
 where status = 'pending';

update public.nvg_volunteers
   set volunteer_title = 'petit';

create or replace function public.nvg_volunteer_sync_title(p_user text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.nvg_volunteers
     set volunteer_title = 'petit'
   where user_id = p_user;
end;
$$;

create or replace function public.nvg_volunteer_save_identity(
  p_name text,
  p_first_name text,
  p_last_name text,
  p_age int,
  p_city text,
  p_email text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
begin
  if not public.nvg_is_volunteer(v_uid) then
    raise exception 'réservé aux comptes bénévoles';
  end if;
  if nullif(trim(coalesce(p_name, '')), '') is null
     or nullif(trim(coalesce(p_first_name, '')), '') is null
     or nullif(trim(coalesce(p_last_name, '')), '') is null
     or nullif(trim(coalesce(p_city, '')), '') is null
     or nullif(trim(coalesce(p_email, '')), '') is null
     or p_age is null or p_age < 10 or p_age > 99 then
    raise exception 'nom, prénom, pseudo, âge, ville et mail sont obligatoires';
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
         age = p_age,
         contact_email = trim(p_email),
         status = case when status = 'pending' then 'confirmed' else status end,
         updated_at = now()
   where user_id = v_uid;
end;
$$;

revoke all on function public.nvg_volunteer_save_identity(text, text, text, int, text, text) from public, anon;
grant execute on function public.nvg_volunteer_save_identity(text, text, text, int, text, text) to authenticated;

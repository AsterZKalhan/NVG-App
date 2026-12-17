-- Modifier ou retirer une fiche bénévole depuis Gestion des bénévoles.
-- Le compte NVG (auth et nvg_users) n'est pas supprimé.
-- À exécuter dans l'éditeur SQL Supabase.

create or replace function public.nvg_volunteer_admin_update(
  p_user_id text,
  p_name text,
  p_first_name text,
  p_last_name text,
  p_city text,
  p_admin_note text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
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
         admin_note = nullif(trim(coalesce(p_admin_note, '')), ''),
         updated_at = now()
   where user_id = p_user_id;
end;
$$;

create or replace function public.nvg_volunteer_admin_delete(p_user_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  if not exists (select 1 from public.nvg_volunteers where user_id = p_user_id) then
    raise exception 'bénévole introuvable';
  end if;

  delete from public.nvg_volunteer_presence where user_id = p_user_id;
  delete from public.nvg_volunteer_activity_members where user_id = p_user_id;
  delete from public.nvg_volunteer_messages where user_id = p_user_id;
  delete from public.nvg_volunteer_answers where user_id = p_user_id;
  delete from public.nvg_volunteer_question_users where user_id = p_user_id;
  delete from public.nvg_volunteer_applications where user_id = p_user_id;
  delete from public.nvg_volunteers where user_id = p_user_id;

  update public.nvg_users
     set account_kind = 'member',
         rank = case when rank = 'Bénévole' then 'Petit Viking' else rank end,
         role = case when rank = 'Bénévole' then 'Membre' else role end
   where id = p_user_id
     and account_kind = 'volunteer';

  begin
    delete from storage.objects
     where bucket_id = 'volunteers'
       and name like p_user_id || '/%';
  exception when others then
    null;
  end;
end;
$$;

revoke all on function public.nvg_volunteer_admin_update(text, text, text, text, text, text) from public, anon;
grant execute on function public.nvg_volunteer_admin_update(text, text, text, text, text, text) to authenticated;

revoke all on function public.nvg_volunteer_admin_delete(text) from public, anon;
grant execute on function public.nvg_volunteer_admin_delete(text) to authenticated;

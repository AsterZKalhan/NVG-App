-- Grade Bénévole : attribué aux inscriptions du site bénévoles,
-- et aux comptes bénévoles qui sont encore Petit Viking.
-- À exécuter dans l'éditeur SQL Supabase.

create or replace function public.nvg_create_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_birth date;
  v_kind text := 'member';
  v_rank text := 'Petit Viking';
begin
  if coalesce(new.raw_user_meta_data->>'birth_date', '') ~ '^\d{4}-\d{2}-\d{2}$' then
    begin
      v_birth := (new.raw_user_meta_data->>'birth_date')::date;
    exception when others then
      v_birth := null;
    end;
  end if;

  if new.raw_user_meta_data->>'account_kind' = 'volunteer' then
    v_kind := 'volunteer';
    v_rank := 'Bénévole';
  end if;

  insert into public.nvg_users (id, name, email, role, rank, verified, avatar_url,
                                first_name, last_name, birth_date, account_kind)
  values (new.id::text,
          coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
          new.email, 'Membre', v_rank, false, '',
          nullif(trim(new.raw_user_meta_data->>'first_name'), ''),
          nullif(trim(new.raw_user_meta_data->>'last_name'), ''),
          v_birth,
          v_kind)
  on conflict (id) do nothing;

  if v_kind = 'volunteer' then
    insert into public.nvg_volunteers (user_id)
    values (new.id::text)
    on conflict (user_id) do nothing;
  end if;

  return new;
end $function$;

-- La protection du grade bloque un UPDATE lancé depuis l'éditeur.
-- On la suspend le temps d'attribuer Bénévole aux comptes déjà inscrits.
set session_replication_role = replica;

update public.nvg_users
   set rank = 'Bénévole',
       role = 'Membre'
 where account_kind = 'volunteer'
   and rank = 'Petit Viking'
   and coalesce(role, '') not in ('admin', 'staff');

set session_replication_role = origin;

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

revoke all on function public.nvg_volunteer_admin_delete(text) from public, anon;
grant execute on function public.nvg_volunteer_admin_delete(text) to authenticated;

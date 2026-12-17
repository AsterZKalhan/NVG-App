-- Grade Viking Gamer pour les inscriptions du site du tournoi.
-- Les inscriptions bénévoles restent Bénévole, celles de l'application restent Petit Viking.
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
  elsif new.raw_user_meta_data->>'signup_site' = 'tournament' then
    v_rank := 'Viking Gamer';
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

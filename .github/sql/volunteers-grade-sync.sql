-- Un grade Bénévole doit ouvrir le site bénévoles :
-- account_kind = volunteer et une fiche dans nvg_volunteers.
-- À exécuter dans l'éditeur SQL Supabase.
-- Le script rattache aussi les comptes déjà passés en Bénévole (comme Bruno).

set session_replication_role = replica;

update public.nvg_users
   set account_kind = 'volunteer',
       role = 'Membre'
 where rank = 'Bénévole'
   and coalesce(role, '') not in ('admin', 'staff')
   and account_kind is distinct from 'volunteer';

set session_replication_role = origin;

insert into public.nvg_volunteers (user_id, status)
select id, 'confirmed'
  from public.nvg_users
 where rank = 'Bénévole'
   and account_kind = 'volunteer'
   and coalesce(role, '') not in ('admin', 'staff')
on conflict (user_id) do nothing;

create or replace function public.nvg_sync_volunteer_grade(p_user_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rank text;
  v_kind text;
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;

  select rank, account_kind into v_rank, v_kind
    from public.nvg_users
   where id = p_user_id;
  if not found then
    raise exception 'compte introuvable';
  end if;

  if v_rank = 'Bénévole' then
    update public.nvg_users
       set account_kind = 'volunteer',
           role = 'Membre'
     where id = p_user_id
       and coalesce(role, '') not in ('admin', 'staff');
    insert into public.nvg_volunteers (user_id, status)
    values (p_user_id, 'confirmed')
    on conflict (user_id) do nothing;
  elsif v_kind = 'volunteer' then
    update public.nvg_users
       set account_kind = 'member'
     where id = p_user_id;
  end if;
end;
$$;

revoke all on function public.nvg_sync_volunteer_grade(text) from public, anon;
grant execute on function public.nvg_sync_volunteer_grade(text) to authenticated;

create or replace function public.nvg_volunteer_admin_list()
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
   where u.rank = 'Bénévole' or u.account_kind = 'volunteer'
   order by v.created_at desc;
end;
$$;

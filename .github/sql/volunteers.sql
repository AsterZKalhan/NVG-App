-- Espace bénévoles du tournoi.
--
-- Même projet Supabase Auth que l'application NVG (le compte ouvre app.nvg-tv.com),
-- mais les inscriptions vivent dans nvg_volunteers, pas dans les tables du tournoi.
-- Un compte créé depuis benevoles.nvg-tv.com reçoit account_kind = 'volunteer'
-- et ne peut pas rejoindre le Tournoi des 9 Mondes.
--
-- À exécuter dans l'éditeur SQL Supabase. Le script est réexécutable.
-- Ajouter aussi https://benevoles.nvg-tv.com/** à Authentication → URL Configuration
-- (uri_allow_list), à côté des autres espaces NVG.

alter table public.nvg_users add column if not exists account_kind text not null default 'member';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'nvg_users_account_kind_chk') then
    alter table public.nvg_users add constraint nvg_users_account_kind_chk
      check (account_kind in ('member', 'volunteer'));
  end if;
end $$;

-- Le navigateur ne peut pas se promouvoir (ni se rétrograder) tout seul.
-- Seul un admin peut changer account_kind après la création du profil.
create or replace function public.nvg_protect_account_kind()
returns trigger
language plpgsql
as $$
begin
  if new.account_kind is null or new.account_kind not in ('member', 'volunteer') then
    new.account_kind := case when tg_op = 'UPDATE' then old.account_kind else 'member' end;
  end if;
  if tg_op = 'UPDATE' and new.account_kind is distinct from old.account_kind then
    if coalesce(auth.uid()::text, '') = '' or not public.nvg_is_admin() then
      new.account_kind := old.account_kind;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists nvg_protect_account_kind on public.nvg_users;
create trigger nvg_protect_account_kind
  before insert or update on public.nvg_users
  for each row execute function public.nvg_protect_account_kind();

create table if not exists public.nvg_volunteers (
  user_id text primary key references public.nvg_users(id) on delete cascade,
  phone text,
  city text,
  roles text[] not null default '{}',
  availability text,
  comment text,
  emergency_name text,
  emergency_phone text,
  status text not null default 'pending',
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'nvg_volunteers_status_chk') then
    alter table public.nvg_volunteers add constraint nvg_volunteers_status_chk
      check (status in ('pending', 'confirmed', 'waitlist', 'refused', 'cancelled'));
  end if;
end $$;

alter table public.nvg_volunteers enable row level security;

drop policy if exists nvg_volunteers_select_self on public.nvg_volunteers;
create policy nvg_volunteers_select_self
  on public.nvg_volunteers
  for select
  to authenticated
  using (user_id = auth.uid()::text);

revoke all on public.nvg_volunteers from public, anon, authenticated;
grant select on public.nvg_volunteers to authenticated;

-- Profil : recopie account_kind depuis les métadonnées d'inscription.
-- Les inscriptions app et tournoi n'envoient pas cette clé : elles restent 'member'.
create or replace function public.nvg_create_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_birth date;
  v_kind text := 'member';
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
  end if;

  insert into public.nvg_users (id, name, email, role, rank, verified, avatar_url,
                                first_name, last_name, birth_date, account_kind)
  values (new.id::text,
          coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
          new.email, 'Membre', case
            when v_kind = 'volunteer' then 'Bénévole'
            when new.raw_user_meta_data->>'signup_site' = 'tournament' then 'Viking Gamer'
            else 'Petit Viking'
          end, false, '',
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

create or replace function public.nvg_is_volunteer(p_user text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.nvg_users
    where id = p_user and account_kind = 'volunteer'
  );
$$;

revoke all on function public.nvg_is_volunteer(text) from public;
grant execute on function public.nvg_is_volunteer(text) to authenticated;

-- Bloque toute inscription joueur, même via les RPC SECURITY DEFINER du tournoi.
create or replace function public.nvg_reject_volunteer_tournament()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row jsonb := to_jsonb(new);
  v_uid text := coalesce(v_row->>'captain_id', v_row->>'user_id');
  v_team uuid;
begin
  if v_uid is not null and public.nvg_is_volunteer(v_uid) then
    raise exception 'ce compte bénévole ne peut pas s''inscrire au Tournoi des 9 Mondes';
  end if;

  if tg_table_name = 'nvg_tournament_registrations' and nullif(v_row->>'team_id', '') is not null then
    v_team := (v_row->>'team_id')::uuid;
    if exists (
      select 1
      from public.nvg_tournament_team_members m
      where m.team_id = v_team
        and public.nvg_is_volunteer(m.user_id)
    ) then
      raise exception 'une équipe avec un compte bénévole ne peut pas s''inscrire au Tournoi des 9 Mondes';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists nvg_reject_volunteer_on_players on public.nvg_tournament_players;
create trigger nvg_reject_volunteer_on_players
  before insert or update on public.nvg_tournament_players
  for each row execute function public.nvg_reject_volunteer_tournament();

drop trigger if exists nvg_reject_volunteer_on_members on public.nvg_tournament_team_members;
create trigger nvg_reject_volunteer_on_members
  before insert or update on public.nvg_tournament_team_members
  for each row execute function public.nvg_reject_volunteer_tournament();

drop trigger if exists nvg_reject_volunteer_on_teams on public.nvg_tournament_teams;
create trigger nvg_reject_volunteer_on_teams
  before insert or update on public.nvg_tournament_teams
  for each row execute function public.nvg_reject_volunteer_tournament();

drop trigger if exists nvg_reject_volunteer_on_regs on public.nvg_tournament_registrations;
create trigger nvg_reject_volunteer_on_regs
  before insert or update on public.nvg_tournament_registrations
  for each row execute function public.nvg_reject_volunteer_tournament();

create or replace function public.nvg_volunteer_save(
  p_name text,
  p_first_name text,
  p_last_name text,
  p_birth_date text,
  p_phone text,
  p_city text,
  p_roles text[],
  p_availability text,
  p_comment text,
  p_emergency_name text,
  p_emergency_phone text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_birth date;
  v_roles text[];
begin
  if v_uid is null then
    raise exception 'connexion requise';
  end if;
  if not public.nvg_is_volunteer(v_uid) then
    raise exception 'cette fiche est réservée aux comptes bénévoles';
  end if;

  if coalesce(p_birth_date, '') ~ '^\d{4}-\d{2}-\d{2}$' then
    begin
      v_birth := p_birth_date::date;
    exception when others then
      v_birth := null;
    end;
  end if;

  select coalesce(array_agg(distinct r), '{}'::text[])
    into v_roles
  from unnest(coalesce(p_roles, array[]::text[])) as r
  where r in ('accueil', 'technique', 'arbitrage', 'restauration', 'logistique', 'streaming');

  if char_length(coalesce(p_phone, '')) > 30
     or char_length(coalesce(p_city, '')) > 80
     or char_length(coalesce(p_availability, '')) > 1000
     or char_length(coalesce(p_comment, '')) > 2000
     or char_length(coalesce(p_emergency_name, '')) > 80
     or char_length(coalesce(p_emergency_phone, '')) > 30
     or char_length(coalesce(p_name, '')) > 40
     or char_length(coalesce(p_first_name, '')) > 60
     or char_length(coalesce(p_last_name, '')) > 60 then
    raise exception 'un champ dépasse la longueur autorisée';
  end if;

  update public.nvg_users
  set name = coalesce(nullif(trim(p_name), ''), name),
      first_name = nullif(trim(p_first_name), ''),
      last_name = nullif(trim(p_last_name), ''),
      birth_date = v_birth
  where id = v_uid;

  insert into public.nvg_volunteers (
    user_id, phone, city, roles, availability, comment, emergency_name, emergency_phone, updated_at
  )
  values (
    v_uid,
    nullif(trim(p_phone), ''),
    nullif(trim(p_city), ''),
    v_roles,
    nullif(trim(p_availability), ''),
    nullif(trim(p_comment), ''),
    nullif(trim(p_emergency_name), ''),
    nullif(trim(p_emergency_phone), ''),
    now()
  )
  on conflict (user_id) do update
  set phone = excluded.phone,
      city = excluded.city,
      roles = excluded.roles,
      availability = excluded.availability,
      comment = excluded.comment,
      emergency_name = excluded.emergency_name,
      emergency_phone = excluded.emergency_phone,
      updated_at = now();
end;
$$;

revoke all on function public.nvg_volunteer_save(text, text, text, text, text, text, text[], text, text, text, text) from public;
grant execute on function public.nvg_volunteer_save(text, text, text, text, text, text, text[], text, text, text, text) to authenticated;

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
         v.created_at, v.updated_at
  from public.nvg_volunteers v
  join public.nvg_users u on u.id = v.user_id
  order by v.created_at desc;
end;
$$;

revoke all on function public.nvg_volunteer_admin_list() from public;
grant execute on function public.nvg_volunteer_admin_list() to authenticated;

create or replace function public.nvg_volunteer_set_status(
  p_user_id text,
  p_status text,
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
  if p_status not in ('pending', 'confirmed', 'waitlist', 'refused', 'cancelled') then
    raise exception 'statut inconnu';
  end if;
  if char_length(coalesce(p_admin_note, '')) > 2000 then
    raise exception 'note trop longue';
  end if;

  update public.nvg_volunteers
  set status = p_status,
      admin_note = nullif(trim(p_admin_note), ''),
      updated_at = now()
  where user_id = p_user_id;

  if not found then
    raise exception 'bénévole introuvable';
  end if;
end;
$$;

revoke all on function public.nvg_volunteer_set_status(text, text, text) from public;
grant execute on function public.nvg_volunteer_set_status(text, text, text) to authenticated;

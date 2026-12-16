-- Candidatures bénévoles liées à un tournoi du site tournoi.
-- L'organisation choisit le tournoi, les jours de préparation et de démontage.
-- Les jours du tournoi (début → fin) s'ajoutent tout seuls.
-- À exécuter dans l'éditeur SQL Supabase après volunteers-planning.sql.
-- Ne pas exécuter volunteers-event.sql : ce script le remplace.

alter table public.nvg_volunteer_presence drop constraint if exists nvg_volunteer_presence_day_chk;
alter table public.nvg_volunteer_activities drop constraint if exists nvg_volunteer_activities_day_chk;
drop function if exists public.nvg_volunteer_is_day(date);

create table if not exists public.nvg_volunteer_campaigns (
  tournament_id uuid primary key references public.nvg_tournaments(id) on delete cascade,
  prep_start date not null,
  prep_end date not null,
  teardown_start date not null,
  teardown_end date not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.nvg_volunteer_applications (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.nvg_users(id) on delete cascade,
  tournament_id uuid not null references public.nvg_tournaments(id) on delete cascade,
  last_name text not null,
  pseudo text not null,
  first_name text not null,
  contact_email text not null,
  age int not null,
  city text not null,
  slots jsonb not null default '[]'::jsonb,
  experience boolean not null,
  experience_text text,
  knows_virtual_lan boolean not null,
  did_lan boolean not null,
  phone text not null,
  note text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, tournament_id)
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'nvg_volunteer_applications_status_chk') then
    alter table public.nvg_volunteer_applications add constraint nvg_volunteer_applications_status_chk
      check (status in ('pending', 'accepted', 'refused'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'nvg_volunteer_applications_age_chk') then
    alter table public.nvg_volunteer_applications add constraint nvg_volunteer_applications_age_chk
      check (age between 10 and 99);
  end if;
end $$;

-- Titre visible uniquement sur benevoles.nvg-tv.com.
-- Le rang de l'application (nvg_users.rank) n'est pas modifié.
alter table public.nvg_volunteers add column if not exists volunteer_title text not null default 'petit';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'nvg_volunteers_title_chk') then
    alter table public.nvg_volunteers add constraint nvg_volunteers_title_chk
      check (volunteer_title in ('petit', 'viking'));
  end if;
end $$;

create or replace function public.nvg_volunteer_sync_title(p_user text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.nvg_volunteers v
     set volunteer_title = case
       when v.status = 'confirmed'
         or exists (
           select 1 from public.nvg_volunteer_applications a
           where a.user_id = v.user_id and a.status = 'accepted'
         )
       then 'viking'
       else 'petit'
     end
   where v.user_id = p_user;
end;
$$;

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

  perform public.nvg_volunteer_sync_title(p_user_id);
end;
$$;

alter table public.nvg_volunteer_campaigns enable row level security;
alter table public.nvg_volunteer_applications enable row level security;
alter table public.nvg_volunteer_applications add column if not exists interests text[] not null default '{}';
revoke all on public.nvg_volunteer_campaigns from public, anon, authenticated;
revoke all on public.nvg_volunteer_applications from public, anon, authenticated;

create or replace function public.nvg_volunteer_campaign_span(p_tournament uuid)
returns table(day date, phase text)
language sql
stable
security definer
set search_path = public
as $$
  with bounds as (
    select (t.starts_at at time zone 'Europe/Paris')::date as tour_start,
           coalesce((t.ends_at at time zone 'Europe/Paris')::date, (t.starts_at at time zone 'Europe/Paris')::date) as tour_end,
           c.prep_start, c.prep_end, c.teardown_start, c.teardown_end
    from public.nvg_tournaments t
    join public.nvg_volunteer_campaigns c on c.tournament_id = t.id
    where t.id = p_tournament
      and t.starts_at is not null
  ),
  span as (
    select generate_series(
      least(tour_start, prep_start, teardown_start),
      greatest(tour_end, prep_end, teardown_end),
      interval '1 day'
    )::date as day,
    tour_start, tour_end, prep_start, prep_end, teardown_start, teardown_end
    from bounds
  )
  select day,
         concat_ws(' · ',
           case when day between prep_start and prep_end then 'Préparation' end,
           case when day between tour_start and tour_end then 'Tournoi' end,
           case when day between teardown_start and teardown_end then 'Démontage' end
         ) as phase
  from span
  where day between prep_start and prep_end
     or day between tour_start and tour_end
     or day between teardown_start and teardown_end
  order by day;
$$;

create or replace function public.nvg_volunteer_is_day(p_day date)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.nvg_volunteer_campaigns c
    where exists (
      select 1 from public.nvg_volunteer_campaign_span(c.tournament_id) s
      where s.day = p_day
    )
  );
$$;

create or replace function public.nvg_volunteer_calendar()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then
    raise exception 'connexion requise';
  end if;
  if not public.nvg_is_admin() and not public.nvg_is_volunteer(v_uid) then
    raise exception 'réservé aux bénévoles';
  end if;

  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.starts_at)
    from (
      select t.id,
             t.name,
             t.starts_at,
             t.ends_at,
             c.prep_start,
             c.prep_end,
             c.teardown_start,
             c.teardown_end,
             coalesce((
               select jsonb_agg(jsonb_build_object('day', s.day, 'phase', s.phase) order by s.day)
               from public.nvg_volunteer_campaign_span(t.id) s
             ), '[]'::jsonb) as days,
             a.status as application_status
      from public.nvg_tournaments t
      left join public.nvg_volunteer_campaigns c on c.tournament_id = t.id
      left join public.nvg_volunteer_applications a
        on a.tournament_id = t.id and a.user_id = v_uid
      where t.status not in ('cancelled', 'finished')
        and t.published = true
        and t.starts_at is not null
        and coalesce(t.ends_at, t.starts_at) >= now() - interval '1 day'
    ) x
  ), '[]'::jsonb);
end;
$$;

create or replace function public.nvg_volunteer_save_campaign(
  p_tournament uuid,
  p_prep_start date,
  p_prep_end date,
  p_teardown_start date,
  p_teardown_end date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_start date;
  v_end date;
  v_count int;
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  if p_prep_end < p_prep_start or p_teardown_end < p_teardown_start then
    raise exception 'la date de fin doit suivre la date de début';
  end if;
  if p_prep_end >= p_prep_start + 21 or p_teardown_end >= p_teardown_start + 21 then
    raise exception 'préparation et démontage : 21 jours maximum chacun';
  end if;

  select (t.starts_at at time zone 'Europe/Paris')::date,
         coalesce((t.ends_at at time zone 'Europe/Paris')::date, (t.starts_at at time zone 'Europe/Paris')::date)
    into v_start, v_end
  from public.nvg_tournaments t
  where t.id = p_tournament and t.status <> 'cancelled';
  if v_start is null then
    raise exception 'tournoi introuvable ou sans date';
  end if;

  insert into public.nvg_volunteer_campaigns (tournament_id, prep_start, prep_end, teardown_start, teardown_end, updated_at)
  values (p_tournament, p_prep_start, p_prep_end, p_teardown_start, p_teardown_end, now())
  on conflict (tournament_id) do update
    set prep_start = excluded.prep_start,
        prep_end = excluded.prep_end,
        teardown_start = excluded.teardown_start,
        teardown_end = excluded.teardown_end,
        updated_at = now();

  select count(*) into v_count from public.nvg_volunteer_campaign_span(p_tournament);
  if v_count = 0 or v_count > 31 then
    raise exception 'les jours affichés doivent tenir en 31 jours : raccourcis la préparation ou le démontage';
  end if;

  delete from public.nvg_volunteer_presence where not public.nvg_volunteer_is_day(day);
  delete from public.nvg_volunteer_activities where not public.nvg_volunteer_is_day(day);
end;
$$;

create or replace function public.nvg_volunteer_apply(p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_id uuid;
  v_tournament uuid;
  v_slots jsonb;
  v_interests text[];
  v_experience boolean;
  v_text text;
  v_age int;
  v_existing text;
begin
  if not public.nvg_is_volunteer(v_uid) then
    raise exception 'réservé aux comptes bénévoles';
  end if;

  v_tournament := nullif(p_payload->>'tournament_id', '')::uuid;
  v_experience := coalesce((p_payload->>'experience')::boolean, null);
  v_text := nullif(trim(coalesce(p_payload->>'experience_text', '')), '');
  v_age := nullif(p_payload->>'age', '')::int;
  v_slots := coalesce(p_payload->'slots', '[]'::jsonb);
  select coalesce(array_agg(distinct item), '{}')
    into v_interests
  from jsonb_array_elements_text(coalesce(p_payload->'interests', '[]'::jsonb)) item
  where public.nvg_volunteer_is_sector(item);

  if v_tournament is null
     or nullif(trim(coalesce(p_payload->>'last_name', '')), '') is null
     or nullif(trim(coalesce(p_payload->>'pseudo', '')), '') is null
     or nullif(trim(coalesce(p_payload->>'first_name', '')), '') is null
     or nullif(trim(coalesce(p_payload->>'email', '')), '') is null
     or v_age is null
     or nullif(trim(coalesce(p_payload->>'city', '')), '') is null
     or coalesce(array_length(v_interests, 1), 0) = 0
     or v_experience is null
     or p_payload->>'knows_virtual_lan' is null
     or p_payload->>'did_lan' is null
     or nullif(trim(coalesce(p_payload->>'phone', '')), '') is null
     or nullif(trim(coalesce(p_payload->>'note', '')), '') is null then
    raise exception 'tous les champs sont obligatoires';
  end if;
  if v_age < 10 or v_age > 99 then
    raise exception 'âge invalide';
  end if;
  if trim(p_payload->>'email') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'e-mail de contact invalide';
  end if;
  if v_experience and v_text is null then
    raise exception 'indique quelques événements où tu as fait du bénévolat';
  end if;
  if jsonb_typeof(v_slots) <> 'array' or jsonb_array_length(v_slots) = 0 then
    raise exception 'coche au moins un créneau';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(v_slots) elem
    where coalesce(elem->>'slot', '') not in ('matin', 'apresmidi')
       or coalesce(elem->>'day', '') !~ '^\d{4}-\d{2}-\d{2}$'
       or not exists (
         select 1 from public.nvg_volunteer_campaign_span(v_tournament) s
         where s.day = (elem->>'day')::date
       )
  ) then
    raise exception 'un créneau ne correspond pas aux jours de ce tournoi';
  end if;
  if not exists (select 1 from public.nvg_volunteer_campaigns where tournament_id = v_tournament) then
    raise exception 'les candidatures ne sont pas ouvertes pour ce tournoi';
  end if;

  select status into v_existing
  from public.nvg_volunteer_applications
  where user_id = v_uid and tournament_id = v_tournament;
  if v_existing = 'accepted' then
    raise exception 'ta présence est déjà validée pour ce tournoi';
  end if;

  insert into public.nvg_volunteer_applications (
    user_id, tournament_id, last_name, pseudo, first_name, contact_email, age, city,
    interests, slots, experience, experience_text, knows_virtual_lan, did_lan, phone, note, status, updated_at
  ) values (
    v_uid, v_tournament,
    trim(p_payload->>'last_name'),
    trim(p_payload->>'pseudo'),
    trim(p_payload->>'first_name'),
    trim(p_payload->>'email'),
    v_age,
    trim(p_payload->>'city'),
    v_interests,
    (
      select jsonb_agg(jsonb_build_object('day', elem->>'day', 'slot', elem->>'slot') order by elem->>'day', elem->>'slot')
      from jsonb_array_elements(v_slots) elem
    ),
    v_experience,
    case when v_experience then v_text else null end,
    (p_payload->>'knows_virtual_lan')::boolean,
    (p_payload->>'did_lan')::boolean,
    trim(p_payload->>'phone'),
    trim(p_payload->>'note'),
    'pending',
    now()
  )
  on conflict (user_id, tournament_id) do update
    set last_name = excluded.last_name,
        pseudo = excluded.pseudo,
        first_name = excluded.first_name,
        contact_email = excluded.contact_email,
        age = excluded.age,
        city = excluded.city,
        interests = excluded.interests,
        slots = excluded.slots,
        experience = excluded.experience,
        experience_text = excluded.experience_text,
        knows_virtual_lan = excluded.knows_virtual_lan,
        did_lan = excluded.did_lan,
        phone = excluded.phone,
        note = excluded.note,
        status = 'pending',
        updated_at = now()
  returning id into v_id;

  return v_id;
end;
$$;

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
             a.did_lan, a.slots, a.interests, a.created_at, t.name as tournament_name, t.id as tournament_id
      from public.nvg_volunteer_applications a
      join public.nvg_tournaments t on t.id = a.tournament_id
    ) x
  ), '[]'::jsonb);
end;
$$;

create or replace function public.nvg_volunteer_application_status(p_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.nvg_volunteer_applications%rowtype;
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  if p_status not in ('pending', 'accepted', 'refused') then
    raise exception 'statut invalide';
  end if;
  select * into v_row from public.nvg_volunteer_applications where id = p_id;
  if not found then
    raise exception 'candidature introuvable';
  end if;
  update public.nvg_volunteer_applications
     set status = p_status, updated_at = now()
   where id = p_id;

  delete from public.nvg_volunteer_presence p
  where p.user_id = v_row.user_id
    and exists (
      select 1 from jsonb_array_elements(v_row.slots) elem
      where (elem->>'day')::date = p.day and elem->>'slot' = p.slot
    );

  if p_status = 'accepted' then
    insert into public.nvg_volunteer_presence (user_id, day, slot)
    select v_row.user_id, (elem->>'day')::date, elem->>'slot'
    from jsonb_array_elements(v_row.slots) elem
    on conflict (user_id, day, slot) do nothing;
  end if;

  perform public.nvg_volunteer_sync_title(v_row.user_id);
end;
$$;

revoke all on function public.nvg_volunteer_sync_title(text) from public, anon, authenticated;
revoke all on function public.nvg_volunteer_set_status(text, text, text) from public, anon;
grant execute on function public.nvg_volunteer_set_status(text, text, text) to authenticated;

revoke all on function public.nvg_volunteer_campaign_span(uuid) from public, anon, authenticated;
revoke all on function public.nvg_volunteer_is_day(date) from public, anon, authenticated;
revoke all on function public.nvg_volunteer_calendar() from public, anon;
revoke all on function public.nvg_volunteer_save_campaign(uuid, date, date, date, date) from public, anon;
revoke all on function public.nvg_volunteer_apply(jsonb) from public, anon;
revoke all on function public.nvg_volunteer_applicants() from public, anon;
revoke all on function public.nvg_volunteer_application_status(uuid, text) from public, anon;

grant execute on function public.nvg_volunteer_calendar() to authenticated;
grant execute on function public.nvg_volunteer_save_campaign(uuid, date, date, date, date) to authenticated;
grant execute on function public.nvg_volunteer_apply(jsonb) to authenticated;
grant execute on function public.nvg_volunteer_applicants() to authenticated;
grant execute on function public.nvg_volunteer_application_status(uuid, text) to authenticated;

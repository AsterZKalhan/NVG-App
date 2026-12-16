-- Secteurs d'intérêt, dont montage et démontage.
-- À exécuter dans l'éditeur SQL Supabase après volunteers-apply.sql.

alter table public.nvg_volunteer_applications add column if not exists interests text[] not null default '{}';

create or replace function public.nvg_volunteer_is_sector(p_sector text)
returns boolean
language sql
immutable
as $$
  select p_sector in ('restauration', 'salle', 'administration', 'accueil', 'volant', 'montage', 'demontage');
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


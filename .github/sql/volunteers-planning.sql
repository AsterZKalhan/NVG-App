-- Planning, présences, contact et questions de l'espace bénévoles.
-- À exécuter dans l'éditeur SQL Supabase après volunteers.sql. Réexécutable.
--
-- Dates : préparation 27-29 décembre 2026, LAN 29-31 décembre 2026,
-- démontage 1er et 2 janvier 2027 (les jours 32 et 33 après le 30 décembre).

create or replace function public.nvg_volunteer_is_day(p_day date)
returns boolean
language sql
immutable
as $$
  select p_day in (
    date '2026-12-27', date '2026-12-28', date '2026-12-29',
    date '2026-12-30', date '2026-12-31',
    date '2027-01-01', date '2027-01-02'
  );
$$;

create or replace function public.nvg_volunteer_is_sector(p_sector text)
returns boolean
language sql
immutable
as $$
  select p_sector in ('restauration', 'salle', 'administration', 'accueil', 'volant', 'montage', 'demontage');
$$;

-- Les secteurs du planning remplacent l'ancienne liste de postes.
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
  where public.nvg_volunteer_is_sector(r);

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

create table if not exists public.nvg_volunteer_presence (
  user_id text not null references public.nvg_users(id) on delete cascade,
  day date not null,
  slot text not null,
  primary key (user_id, day, slot),
  constraint nvg_volunteer_presence_slot_chk check (slot in ('matin', 'apresmidi', 'soir')),
  constraint nvg_volunteer_presence_day_chk check (public.nvg_volunteer_is_day(day))
);

create table if not exists public.nvg_volunteer_activities (
  id uuid primary key default gen_random_uuid(),
  sector text not null,
  day date not null,
  slot text not null,
  title text not null,
  details text,
  needed int not null default 1,
  created_at timestamptz not null default now(),
  constraint nvg_volunteer_activities_sector_chk check (public.nvg_volunteer_is_sector(sector)),
  constraint nvg_volunteer_activities_slot_chk check (slot in ('matin', 'apresmidi', 'soir')),
  constraint nvg_volunteer_activities_day_chk check (public.nvg_volunteer_is_day(day)),
  constraint nvg_volunteer_activities_needed_chk check (needed between 1 and 30)
);

create table if not exists public.nvg_volunteer_activity_members (
  activity_id uuid not null references public.nvg_volunteer_activities(id) on delete cascade,
  user_id text not null references public.nvg_users(id) on delete cascade,
  primary key (activity_id, user_id)
);

create table if not exists public.nvg_volunteer_messages (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.nvg_users(id) on delete cascade,
  subject text not null,
  body text not null,
  reply text,
  created_at timestamptz not null default now(),
  replied_at timestamptz
);

create table if not exists public.nvg_volunteer_questions (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  help text,
  kind text not null,
  choices text[] not null default '{}',
  target text not null,
  sector text,
  created_at timestamptz not null default now(),
  constraint nvg_volunteer_questions_kind_chk check (kind in ('text', 'choice', 'yesno')),
  constraint nvg_volunteer_questions_target_chk check (target in ('all', 'sector', 'users')),
  constraint nvg_volunteer_questions_sector_chk check (sector is null or public.nvg_volunteer_is_sector(sector))
);

create table if not exists public.nvg_volunteer_question_users (
  question_id uuid not null references public.nvg_volunteer_questions(id) on delete cascade,
  user_id text not null references public.nvg_users(id) on delete cascade,
  primary key (question_id, user_id)
);

create table if not exists public.nvg_volunteer_answers (
  question_id uuid not null references public.nvg_volunteer_questions(id) on delete cascade,
  user_id text not null references public.nvg_users(id) on delete cascade,
  answer text not null,
  updated_at timestamptz not null default now(),
  primary key (question_id, user_id)
);

alter table public.nvg_volunteer_presence enable row level security;
alter table public.nvg_volunteer_activities enable row level security;
alter table public.nvg_volunteer_activity_members enable row level security;
alter table public.nvg_volunteer_messages enable row level security;
alter table public.nvg_volunteer_questions enable row level security;
alter table public.nvg_volunteer_question_users enable row level security;
alter table public.nvg_volunteer_answers enable row level security;

revoke all on public.nvg_volunteer_presence from public, anon, authenticated;
revoke all on public.nvg_volunteer_activities from public, anon, authenticated;
revoke all on public.nvg_volunteer_activity_members from public, anon, authenticated;
revoke all on public.nvg_volunteer_messages from public, anon, authenticated;
revoke all on public.nvg_volunteer_questions from public, anon, authenticated;
revoke all on public.nvg_volunteer_question_users from public, anon, authenticated;
revoke all on public.nvg_volunteer_answers from public, anon, authenticated;

create or replace function public.nvg_volunteer_question_visible(p_question uuid, p_user text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.nvg_volunteer_questions q
    join public.nvg_volunteers v on v.user_id = p_user
    where q.id = p_question
      and (
        q.target = 'all'
        or (q.target = 'sector' and q.sector = any(coalesce(v.roles, '{}')))
        or (q.target = 'users' and exists (
          select 1 from public.nvg_volunteer_question_users u
          where u.question_id = q.id and u.user_id = p_user
        ))
      )
  );
$$;

create or replace function public.nvg_volunteer_set_presence(p_items jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null or not public.nvg_is_volunteer(v_uid) then
    raise exception 'réservé aux bénévoles';
  end if;
  delete from public.nvg_volunteer_presence where user_id = v_uid;
  insert into public.nvg_volunteer_presence (user_id, day, slot)
  select distinct v_uid, (item->>'day')::date, item->>'slot'
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) item
  where coalesce(item->>'day', '') ~ '^\d{4}-\d{2}-\d{2}$'
    and public.nvg_volunteer_is_day((item->>'day')::date)
    and item->>'slot' in ('matin', 'apresmidi', 'soir');
end;
$$;

create or replace function public.nvg_volunteer_my_space()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null or not public.nvg_is_volunteer(v_uid) then
    raise exception 'réservé aux bénévoles';
  end if;

  return jsonb_build_object(
    'presence', coalesce((
      select jsonb_agg(jsonb_build_object('day', p.day, 'slot', p.slot) order by p.day, p.slot)
      from public.nvg_volunteer_presence p
      where p.user_id = v_uid
    ), '[]'::jsonb),
    'activities', coalesce((
      select jsonb_agg(jsonb_build_object(
        'sector', a.sector, 'day', a.day, 'slot', a.slot, 'title', a.title, 'details', a.details
      ) order by a.day, a.slot, a.title)
      from public.nvg_volunteer_activities a
      join public.nvg_volunteer_activity_members m on m.activity_id = a.id
      where m.user_id = v_uid
    ), '[]'::jsonb),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', msg.id, 'subject', msg.subject, 'body', msg.body, 'reply', msg.reply, 'created_at', msg.created_at
      ) order by msg.created_at desc)
      from public.nvg_volunteer_messages msg
      where msg.user_id = v_uid
    ), '[]'::jsonb),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'label', q.label, 'help', q.help, 'kind', q.kind,
        'choices', q.choices, 'answer', ans.answer
      ) order by q.created_at)
      from public.nvg_volunteer_questions q
      left join public.nvg_volunteer_answers ans on ans.question_id = q.id and ans.user_id = v_uid
      where public.nvg_volunteer_question_visible(q.id, v_uid)
    ), '[]'::jsonb),
    'unanswered', (
      select count(*)
      from public.nvg_volunteer_questions q
      left join public.nvg_volunteer_answers ans on ans.question_id = q.id and ans.user_id = v_uid
      where public.nvg_volunteer_question_visible(q.id, v_uid)
        and ans.answer is null
    )
  );
end;
$$;

create or replace function public.nvg_volunteer_send_message(p_subject text, p_body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null or not public.nvg_is_volunteer(v_uid) then
    raise exception 'réservé aux bénévoles';
  end if;
  if char_length(trim(coalesce(p_subject, ''))) < 2 or char_length(p_subject) > 120 then
    raise exception 'sujet invalide';
  end if;
  if char_length(trim(coalesce(p_body, ''))) < 2 or char_length(p_body) > 4000 then
    raise exception 'message invalide';
  end if;
  insert into public.nvg_volunteer_messages (user_id, subject, body)
  values (v_uid, trim(p_subject), trim(p_body));
end;
$$;

create or replace function public.nvg_volunteer_answer(p_question uuid, p_answer text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_q record;
begin
  if v_uid is null or not public.nvg_is_volunteer(v_uid) then
    raise exception 'réservé aux bénévoles';
  end if;
  if not public.nvg_volunteer_question_visible(p_question, v_uid) then
    raise exception 'cette question ne t''est pas destinée';
  end if;
  if char_length(trim(coalesce(p_answer, ''))) < 1 or char_length(p_answer) > 2000 then
    raise exception 'réponse invalide';
  end if;
  select * into v_q from public.nvg_volunteer_questions where id = p_question;
  if v_q.kind = 'yesno' and trim(p_answer) not in ('Oui', 'Non') then
    raise exception 'réponds par Oui ou Non';
  end if;
  if v_q.kind = 'choice' and not (trim(p_answer) = any(v_q.choices)) then
    raise exception 'ce choix ne fait pas partie de la liste';
  end if;
  insert into public.nvg_volunteer_answers (question_id, user_id, answer)
  values (p_question, v_uid, trim(p_answer))
  on conflict (question_id, user_id) do update
  set answer = excluded.answer, updated_at = now();
end;
$$;

create or replace function public.nvg_volunteer_planning()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  return jsonb_build_object(
    'volunteers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', u.id,
        'name', u.name,
        'roles', coalesce(v.roles, '{}'),
        'presence', coalesce((
          select jsonb_agg(jsonb_build_object('day', p.day, 'slot', p.slot))
          from public.nvg_volunteer_presence p
          where p.user_id = u.id
        ), '[]'::jsonb)
      ) order by u.name)
      from public.nvg_volunteers v
      join public.nvg_users u on u.id = v.user_id
      where v.status in ('pending', 'confirmed', 'waitlist')
    ), '[]'::jsonb),
    'activities', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'sector', a.sector, 'day', a.day, 'slot', a.slot,
        'title', a.title, 'details', a.details, 'needed', a.needed,
        'members', coalesce((
          select jsonb_agg(m.user_id)
          from public.nvg_volunteer_activity_members m
          where m.activity_id = a.id
        ), '[]'::jsonb)
      ) order by a.day, a.slot, a.sector, a.title)
      from public.nvg_volunteer_activities a
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.nvg_volunteer_activity_save(
  p_id uuid,
  p_sector text,
  p_day date,
  p_slot text,
  p_title text,
  p_details text,
  p_needed int
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := p_id;
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  if not public.nvg_volunteer_is_sector(p_sector) then
    raise exception 'secteur inconnu';
  end if;
  if not public.nvg_volunteer_is_day(p_day) or p_slot not in ('matin', 'apresmidi', 'soir') then
    raise exception 'créneau inconnu';
  end if;
  if char_length(trim(coalesce(p_title, ''))) < 2 or char_length(p_title) > 120 then
    raise exception 'nom d''activité invalide';
  end if;
  if char_length(coalesce(p_details, '')) > 1000 or p_needed is null or p_needed < 1 or p_needed > 30 then
    raise exception 'activité invalide';
  end if;
  if v_id is null then
    insert into public.nvg_volunteer_activities (sector, day, slot, title, details, needed)
    values (p_sector, p_day, p_slot, trim(p_title), nullif(trim(p_details), ''), p_needed)
    returning id into v_id;
  else
    update public.nvg_volunteer_activities
    set sector = p_sector, day = p_day, slot = p_slot, title = trim(p_title),
        details = nullif(trim(p_details), ''), needed = p_needed
    where id = v_id;
    if not found then
      raise exception 'activité introuvable';
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.nvg_volunteer_activity_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  delete from public.nvg_volunteer_activities where id = p_id;
end;
$$;

create or replace function public.nvg_volunteer_activity_set_members(p_id uuid, p_users text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  if not exists (select 1 from public.nvg_volunteer_activities where id = p_id) then
    raise exception 'activité introuvable';
  end if;
  delete from public.nvg_volunteer_activity_members where activity_id = p_id;
  insert into public.nvg_volunteer_activity_members (activity_id, user_id)
  select distinct p_id, u
  from unnest(coalesce(p_users, '{}')) as u
  where exists (
    select 1 from public.nvg_volunteers v
    where v.user_id = u and v.status in ('pending', 'confirmed', 'waitlist')
  );
end;
$$;

create or replace function public.nvg_volunteer_admin_messages()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', msg.id, 'user_id', msg.user_id, 'name', u.name, 'email', u.email,
      'subject', msg.subject, 'body', msg.body, 'reply', msg.reply, 'created_at', msg.created_at
    ) order by msg.created_at desc)
    from public.nvg_volunteer_messages msg
    join public.nvg_users u on u.id = msg.user_id
  ), '[]'::jsonb);
end;
$$;

create or replace function public.nvg_volunteer_reply_message(p_id uuid, p_reply text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  if char_length(trim(coalesce(p_reply, ''))) < 1 or char_length(p_reply) > 4000 then
    raise exception 'réponse invalide';
  end if;
  update public.nvg_volunteer_messages
  set reply = trim(p_reply), replied_at = now()
  where id = p_id;
  if not found then
    raise exception 'message introuvable';
  end if;
end;
$$;

create or replace function public.nvg_volunteer_question_save(
  p_id uuid,
  p_label text,
  p_help text,
  p_kind text,
  p_choices text[],
  p_target text,
  p_sector text,
  p_users text[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := p_id;
  v_choices text[];
  v_sector text := nullif(p_sector, '');
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  if char_length(trim(coalesce(p_label, ''))) < 2 or char_length(p_label) > 200 then
    raise exception 'question invalide';
  end if;
  if char_length(coalesce(p_help, '')) > 1000 then
    raise exception 'précision trop longue';
  end if;
  if p_kind not in ('text', 'choice', 'yesno') or p_target not in ('all', 'sector', 'users') then
    raise exception 'réglage de question inconnu';
  end if;
  if p_target = 'sector' and not public.nvg_volunteer_is_sector(v_sector) then
    raise exception 'choisis un secteur';
  end if;
  if p_target <> 'sector' then
    v_sector := null;
  end if;
  select coalesce(array_agg(distinct left(trim(c), 80)), '{}'::text[])
    into v_choices
  from unnest(coalesce(p_choices, '{}')) c
  where trim(c) <> '';
  if p_kind = 'choice' and coalesce(array_length(v_choices, 1), 0) < 2 then
    raise exception 'une liste a besoin d''au moins deux choix';
  end if;
  if p_kind <> 'choice' then
    v_choices := '{}';
  end if;

  if v_id is null then
    insert into public.nvg_volunteer_questions (label, help, kind, choices, target, sector)
    values (trim(p_label), nullif(trim(p_help), ''), p_kind, v_choices, p_target, v_sector)
    returning id into v_id;
  else
    update public.nvg_volunteer_questions
    set label = trim(p_label), help = nullif(trim(p_help), ''), kind = p_kind,
        choices = v_choices, target = p_target, sector = v_sector
    where id = v_id;
    if not found then
      raise exception 'question introuvable';
    end if;
  end if;

  delete from public.nvg_volunteer_question_users where question_id = v_id;
  if p_target = 'users' then
    insert into public.nvg_volunteer_question_users (question_id, user_id)
    select distinct v_id, u
    from unnest(coalesce(p_users, '{}')) u
    where exists (select 1 from public.nvg_volunteers v where v.user_id = u);
  end if;
  return v_id;
end;
$$;

create or replace function public.nvg_volunteer_question_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  delete from public.nvg_volunteer_questions where id = p_id;
end;
$$;

create or replace function public.nvg_volunteer_admin_questions()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', q.id, 'label', q.label, 'help', q.help, 'kind', q.kind,
      'choices', q.choices, 'target', q.target, 'sector', q.sector,
      'users', coalesce((
        select jsonb_agg(qu.user_id) from public.nvg_volunteer_question_users qu where qu.question_id = q.id
      ), '[]'::jsonb),
      'answers', coalesce((
        select jsonb_agg(jsonb_build_object('name', u.name, 'answer', ans.answer) order by u.name)
        from public.nvg_volunteer_answers ans
        join public.nvg_users u on u.id = ans.user_id
        where ans.question_id = q.id
      ), '[]'::jsonb)
    ) order by q.created_at desc)
    from public.nvg_volunteer_questions q
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.nvg_volunteer_set_presence(jsonb) from public, anon;
revoke all on function public.nvg_volunteer_my_space() from public, anon;
revoke all on function public.nvg_volunteer_send_message(text, text) from public, anon;
revoke all on function public.nvg_volunteer_answer(uuid, text) from public, anon;
revoke all on function public.nvg_volunteer_planning() from public, anon;
revoke all on function public.nvg_volunteer_activity_save(uuid, text, date, text, text, text, int) from public, anon;
revoke all on function public.nvg_volunteer_activity_delete(uuid) from public, anon;
revoke all on function public.nvg_volunteer_activity_set_members(uuid, text[]) from public, anon;
revoke all on function public.nvg_volunteer_admin_messages() from public, anon;
revoke all on function public.nvg_volunteer_reply_message(uuid, text) from public, anon;
revoke all on function public.nvg_volunteer_question_save(uuid, text, text, text, text[], text, text, text[]) from public, anon;
revoke all on function public.nvg_volunteer_question_delete(uuid) from public, anon;
revoke all on function public.nvg_volunteer_admin_questions() from public, anon;
revoke all on function public.nvg_volunteer_question_visible(uuid, text) from public, anon, authenticated;

grant execute on function public.nvg_volunteer_set_presence(jsonb) to authenticated;
grant execute on function public.nvg_volunteer_my_space() to authenticated;
grant execute on function public.nvg_volunteer_send_message(text, text) to authenticated;
grant execute on function public.nvg_volunteer_answer(uuid, text) to authenticated;
grant execute on function public.nvg_volunteer_planning() to authenticated;
grant execute on function public.nvg_volunteer_activity_save(uuid, text, date, text, text, text, int) to authenticated;
grant execute on function public.nvg_volunteer_activity_delete(uuid) to authenticated;
grant execute on function public.nvg_volunteer_activity_set_members(uuid, text[]) to authenticated;
grant execute on function public.nvg_volunteer_admin_messages() to authenticated;
grant execute on function public.nvg_volunteer_reply_message(uuid, text) to authenticated;
grant execute on function public.nvg_volunteer_question_save(uuid, text, text, text, text[], text, text, text[]) to authenticated;
grant execute on function public.nvg_volunteer_question_delete(uuid) to authenticated;
grant execute on function public.nvg_volunteer_admin_questions() to authenticated;

-- Dissoudre une équipe retire son inscription et sa place sur le plan.
-- L'inscription joueur (nvg_tournament_players) et le paiement restent.
-- Une nouvelle équipe dont un joueur a déjà payé est inscrite confirmée.
-- À exécuter dans l'éditeur SQL Supabase.
-- Si un avertissement RLS s'affiche : Run without RLS.

create or replace function public.nvg_tournament_leave_team(p_team uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_captain text;
begin
  if v_uid is null then
    raise exception 'connexion requise';
  end if;

  select captain_id into v_captain from public.nvg_tournament_teams where id = p_team;
  if not found then
    raise exception 'équipe introuvable';
  end if;

  if v_captain = v_uid then
    delete from public.nvg_tournament_teams where id = p_team;
    return;
  end if;

  delete from public.nvg_tournament_team_members
  where team_id = p_team and user_id = v_uid;
  if not found then
    raise exception 'tu ne fais pas partie de cette équipe';
  end if;
end;
$$;

revoke all on function public.nvg_tournament_leave_team(uuid) from public;
grant execute on function public.nvg_tournament_leave_team(uuid) to authenticated;

create or replace function public.nvg_tournament_register_team(
  p_team uuid,
  p_platform text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_team record;
  v_t record;
  v_reg uuid;
  v_count int;
  v_platform text := nullif(trim(coalesce(p_platform, '')), '');
  v_returning boolean;
  v_paid boolean;
begin
  if v_uid is null then
    raise exception 'connexion requise';
  end if;

  if v_platform is not null and char_length(v_platform) > 40 then
    raise exception 'identifiant en jeu trop long (40 caractères maximum)';
  end if;

  select * into v_team from public.nvg_tournament_teams where id = p_team;
  if not found then
    raise exception 'équipe introuvable';
  end if;
  if v_team.captain_id <> v_uid then
    raise exception 'seul le capitaine inscrit l''équipe';
  end if;

  select * into v_t from public.nvg_tournaments where id = v_team.tournament_id;
  if not found then
    raise exception 'tournoi introuvable';
  end if;
  if not v_t.published
     and not public.nvg_is_admin()
     and not exists (
       select 1 from public.nvg_tournament_players
       where tournament_id = v_t.id and user_id = v_uid
     ) then
    raise exception 'tournoi introuvable';
  end if;
  if v_t.mode <> 'team' then
    raise exception 'ce tournoi se joue en solo';
  end if;
  v_returning := exists (
    select 1 from public.nvg_tournament_players
    where tournament_id = v_t.id and user_id = v_uid
  );
  if v_t.status <> 'open' and not v_returning then
    raise exception 'les inscriptions sont fermées';
  end if;
  if v_t.registration_closes_at is not null and now() > v_t.registration_closes_at and not v_returning then
    raise exception 'les inscriptions sont fermées';
  end if;
  select exists (
    select 1
    from public.nvg_tournament_team_members m
    join public.nvg_tournament_players p
      on p.tournament_id = v_t.id and p.user_id = m.user_id
    where m.team_id = p_team and p.payment_status = 'paid'
  ) into v_paid;

  if exists (
    select 1 from public.nvg_tournament_registrations
    where tournament_id = v_t.id and team_id = p_team and status <> 'cancelled'
  ) then
    if v_paid then
      update public.nvg_tournament_registrations
      set status = 'confirmed', updated_at = now()
      where tournament_id = v_t.id and team_id = p_team and status = 'pending';
    end if;
    select id into v_reg
    from public.nvg_tournament_registrations
    where tournament_id = v_t.id and team_id = p_team and status <> 'cancelled'
    limit 1;
    return v_reg;
  end if;

  select count(*) into v_count
  from public.nvg_tournament_team_members
  where team_id = p_team;
  if v_count < v_t.team_min and not v_paid then
    raise exception 'équipe incomplète : % joueur(s) minimum', v_t.team_min;
  end if;
  if v_count > v_t.team_max then
    raise exception 'équipe trop grande : % joueur(s) maximum', v_t.team_max;
  end if;

  if v_t.max_participants is not null then
    select count(*) into v_count
    from public.nvg_tournament_registrations
    where tournament_id = v_t.id and status <> 'cancelled';
    if v_count >= v_t.max_participants then
      raise exception 'tournoi complet';
    end if;
  end if;

  insert into public.nvg_tournament_registrations
    (tournament_id, user_id, team_id, status, platform_id, payment_status)
  values (
    v_t.id, v_uid, p_team,
    case when v_paid then 'confirmed' else 'pending' end,
    v_platform,
    case when coalesce(v_t.entry_fee_cents, 0) > 0 then 'awaiting' else 'not_required' end
  )
  returning id into v_reg;

  return v_reg;
end;
$$;

revoke all on function public.nvg_tournament_register_team(uuid, text) from public;
grant execute on function public.nvg_tournament_register_team(uuid, text) to authenticated;

create or replace function public.nvg_tournament_create_team(p_tournament uuid, p_name text, p_tag text default null, p_logo text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_t record;
  v_code text;
  v_team uuid;
  v_returning boolean;
begin
  if v_uid is null then
    raise exception 'connexion requise';
  end if;

  select * into v_t from public.nvg_tournaments where id = p_tournament;
  if not found then
    raise exception 'tournoi introuvable';
  end if;
  if not v_t.published
     and not public.nvg_is_admin()
     and not exists (
       select 1 from public.nvg_tournament_players
       where tournament_id = p_tournament and user_id = v_uid
     ) then
    raise exception 'tournoi introuvable';
  end if;
  if v_t.mode <> 'team' then
    raise exception 'ce tournoi se joue en solo';
  end if;
  v_returning := exists (
    select 1 from public.nvg_tournament_players
    where tournament_id = p_tournament and user_id = v_uid
  );
  if v_t.status <> 'open' and not v_returning then
    raise exception 'les inscriptions sont fermées';
  end if;
  if not exists (
    select 1 from public.nvg_tournament_players
    where tournament_id = p_tournament and user_id = v_uid
  ) then
    raise exception 'rejoins d''abord l''évènement pour créer une équipe';
  end if;
  if coalesce(trim(p_name), '') = '' then
    raise exception 'le nom de l''équipe est obligatoire';
  end if;
  if char_length(trim(p_name)) < 2 or char_length(trim(p_name)) > 60 then
    raise exception 'le nom de l''équipe doit contenir entre 2 et 60 caractères';
  end if;
  if char_length(coalesce(trim(p_tag), '')) > 10 then
    raise exception 'le tag de l''équipe ne doit pas dépasser 10 caractères';
  end if;
  if p_logo is not null and p_logo !~ '^https://' then
    raise exception 'le logo doit être une adresse https';
  end if;
  if exists (
    select 1
    from public.nvg_tournament_team_members m
    join public.nvg_tournament_teams t on t.id = m.team_id
    where t.tournament_id = p_tournament
      and m.user_id = v_uid
  ) then
    raise exception 'tu fais déjà partie d''une équipe pour ce tournoi';
  end if;

  loop
    v_code := lower(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    exit when not exists (select 1 from public.nvg_tournament_teams where invite_code = v_code);
  end loop;

  insert into public.nvg_tournament_teams (tournament_id, name, tag, captain_id, invite_code, logo_url)
  values (p_tournament, trim(p_name), nullif(trim(p_tag), ''), v_uid, v_code, nullif(trim(coalesce(p_logo, '')), ''))
  returning id into v_team;

  insert into public.nvg_tournament_team_members (team_id, user_id, role)
  values (v_team, v_uid, 'captain');

  if exists (
    select 1 from public.nvg_tournament_players
    where tournament_id = p_tournament and user_id = v_uid and payment_status = 'paid'
  ) then
    perform public.nvg_tournament_register_team(v_team, null);
  end if;

  return jsonb_build_object('team_id', v_team, 'invite_code', v_code);
exception
  when unique_violation then
    raise exception 'une équipe porte déjà ce nom dans ce tournoi';
end;
$$;

grant execute on function public.nvg_tournament_create_team(uuid, text, text, text) to authenticated;

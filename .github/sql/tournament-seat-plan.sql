-- Plan de salle Virtual Lan : une table de 5 par équipe.
-- À exécuter dans l'éditeur SQL Supabase.
-- Les places solo n'existent plus. Coin repos et carré admin ne sont pas des tables.

create table if not exists public.nvg_tournament_seats (
  tournament_id uuid not null references public.nvg_tournaments(id) on delete cascade,
  code text not null,
  team_id uuid not null references public.nvg_tournament_teams(id) on delete cascade,
  claimed_at timestamptz not null default now(),
  primary key (tournament_id, code),
  unique (tournament_id, team_id)
);

alter table public.nvg_tournament_seats enable row level security;

drop policy if exists "places salle lecture" on public.nvg_tournament_seats;
create policy "places salle lecture" on public.nvg_tournament_seats
  for select to anon, authenticated
  using (true);

grant select on public.nvg_tournament_seats to anon, authenticated;

create or replace function public.nvg_tournament_claim_seat(p_tournament uuid, p_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_team uuid;
  v_codes text[] := ARRAY(SELECT g::text FROM generate_series(1, 48) g);
begin
  if v_uid is null then
    raise exception 'Connecte-toi pour réserver une table.';
  end if;
  if p_code <> all (v_codes) then
    raise exception 'Cette table n''existe pas.';
  end if;

  select t.id into v_team
    from public.nvg_tournament_teams t
   where t.tournament_id = p_tournament
     and t.captain_id = v_uid
   limit 1;
  if v_team is null then
    raise exception 'Seul le capitaine peut réserver la table.';
  end if;
  if exists (
    select 1 from public.nvg_tournament_seats
     where tournament_id = p_tournament and team_id = v_team
  ) then
    raise exception 'Votre équipe a déjà une table.';
  end if;
  if not exists (
    select 1
      from public.nvg_tournament_team_members m
      join public.nvg_tournament_players p
        on p.tournament_id = p_tournament and p.user_id = m.user_id
     where m.team_id = v_team
       and p.payment_status = 'paid'
  ) then
    raise exception 'Un billet de l''équipe doit être payé avant de choisir la table.';
  end if;

  insert into public.nvg_tournament_seats (tournament_id, code, team_id)
  values (p_tournament, p_code, v_team);
exception
  when unique_violation then
    raise exception 'Cette table vient d''être prise.';
end;
$$;

grant execute on function public.nvg_tournament_claim_seat(uuid, text) to authenticated;

create or replace function public.nvg_tournament_release_seat(p_tournament uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_team uuid;
begin
  if v_uid is null then
    raise exception 'Connecte-toi pour changer de table.';
  end if;
  select t.id into v_team
    from public.nvg_tournament_teams t
   where t.tournament_id = p_tournament
     and t.captain_id = v_uid
   limit 1;
  if v_team is null then
    raise exception 'Seul le capitaine peut changer de table.';
  end if;
  delete from public.nvg_tournament_seats
   where tournament_id = p_tournament
     and team_id = v_team;
  if not found then
    raise exception 'Votre équipe n''a pas de table.';
  end if;
end;
$$;

grant execute on function public.nvg_tournament_release_seat(uuid) to authenticated;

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
  v_codes text[] := array[
    'A1','A2','A3','A4','A5','A6','A7','A8','A9','A10','A11','A12',
    'A13','A14','A15','A16','A17','A18','A19','A20','A21','A22','A23','A24',
    'A25','A26','A27','A28','A29','A30',
    'B1','B2','B3','B4','B5','B6',
    'C1','C2','C3','C4','C5','C6'
  ];
begin
  if v_uid is null then
    raise exception 'Connecte-toi pour réserver une table.';
  end if;
  if p_code <> all (v_codes) then
    raise exception 'Cette table n''existe pas.';
  end if;

  select m.team_id into v_team
    from public.nvg_tournament_team_members m
    join public.nvg_tournament_teams t on t.id = m.team_id
   where t.tournament_id = p_tournament
     and m.user_id = v_uid
   order by (m.role = 'captain') desc
   limit 1;
  if v_team is null then
    raise exception 'Rejoins une équipe de ce tournoi avant de réserver.';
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

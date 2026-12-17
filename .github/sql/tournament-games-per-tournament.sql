-- Chaque jeu appartient à un tournoi.
-- À exécuter dans l'éditeur SQL Supabase.
-- Si un avertissement RLS s'affiche : Run without RLS.

alter table public.nvg_tournament_games
  add column if not exists tournament_id uuid references public.nvg_tournaments(id) on delete cascade;

alter table public.nvg_tournament_games drop constraint if exists nvg_tournament_games_slug_key;

create unique index if not exists nvg_tournament_games_tournament_slug_idx
  on public.nvg_tournament_games (tournament_id, slug)
  where tournament_id is not null;

-- Rattache un jeu déjà choisi sur un tournoi (jeu unique ou jeu d'un tour).
update public.nvg_tournament_games g
set tournament_id = picked.tournament_id
from (
  select g2.id as game_id, (
    select t.id
    from public.nvg_tournaments t
    where t.game_id = g2.id
       or position(g2.id::text in coalesce(t.format_config::text, '')) > 0
    order by t.created_at
    limit 1
  ) as tournament_id
  from public.nvg_tournament_games g2
  where g2.tournament_id is null
) picked
where g.id = picked.game_id
  and picked.tournament_id is not null;

-- Case du visuel : 1 à 3 pour un 5v5, 4 à 6 pour un 2v2, 7 à 9 pour un 1v1.
alter table public.nvg_tournament_games
  add column if not exists board_slot smallint;

alter table public.nvg_tournament_games
  add column if not exists download_url text;

alter table public.nvg_tournament_games
  add column if not exists is_paid boolean not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'nvg_tournament_games_board_slot_chk') then
    alter table public.nvg_tournament_games
      add constraint nvg_tournament_games_board_slot_chk
      check (board_slot is null or board_slot between 1 and 9);
  end if;
end $$;

create unique index if not exists nvg_tournament_games_board_slot_idx
  on public.nvg_tournament_games (tournament_id, board_slot)
  where tournament_id is not null and board_slot is not null;

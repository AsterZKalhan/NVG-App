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

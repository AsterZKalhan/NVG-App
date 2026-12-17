-- Supprimer un tournoi doit aussi supprimer ses billets Weezevent.
-- La contrainte actuelle bloque la suppression.
-- À exécuter dans l'éditeur SQL Supabase, puis recliquer sur Supprimer.

alter table public.nvg_tournament_tickets
  drop constraint if exists nvg_tournament_tickets_tournament_id_fkey;

alter table public.nvg_tournament_tickets
  add constraint nvg_tournament_tickets_tournament_id_fkey
  foreign key (tournament_id)
  references public.nvg_tournaments(id)
  on delete cascade;

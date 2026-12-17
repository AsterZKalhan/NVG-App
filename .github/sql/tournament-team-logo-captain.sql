-- Le capitaine peut envoyer le logo de son équipe dans games-img/equipes/.
-- À exécuter dans l'éditeur SQL Supabase.
-- Si un avertissement « tables without RLS » apparaît : Run without RLS.

drop policy if exists "games-img upload capitaine" on storage.objects;
create policy "games-img upload capitaine" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'games-img'
    and name like 'equipes/%'
    and exists (
      select 1 from public.nvg_tournament_teams
      where captain_id = auth.uid()::text
    )
  );

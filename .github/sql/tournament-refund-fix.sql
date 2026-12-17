-- Annuler un paiement ou le noter « Remboursé » met à jour le joueur.
-- Le contrôle bénévole lisait un champ « capitaine » qui n'existe pas sur
-- cette ligne, et l'enregistrement échouait.
-- À exécuter dans l'éditeur SQL Supabase, puis recliquer sur Rembourser.

create or replace function public.nvg_reject_volunteer_tournament()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row jsonb := to_jsonb(new);
  v_uid text := coalesce(v_row->>'captain_id', v_row->>'user_id');
  v_team uuid;
begin
  if v_uid is not null and public.nvg_is_volunteer(v_uid) then
    raise exception 'ce compte bénévole ne peut pas s''inscrire au Tournoi des 9 Mondes';
  end if;

  if tg_table_name = 'nvg_tournament_registrations' and nullif(v_row->>'team_id', '') is not null then
    v_team := (v_row->>'team_id')::uuid;
    if exists (
      select 1
      from public.nvg_tournament_team_members m
      where m.team_id = v_team
        and public.nvg_is_volunteer(m.user_id)
    ) then
      raise exception 'une équipe avec un compte bénévole ne peut pas s''inscrire au Tournoi des 9 Mondes';
    end if;
  end if;

  return new;
end;
$$;

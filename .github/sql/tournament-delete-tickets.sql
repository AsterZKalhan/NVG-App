-- Supprimer un tournoi emporte tout ce qui y est rattaché :
-- équipes, inscriptions, matchs, billets, planning et candidatures bénévoles.
-- Les comptes des joueurs (nvg_users) ne sont pas supprimés.
-- À exécuter dans l'éditeur SQL Supabase, puis recliquer sur Supprimer.

do $$
declare
  r record;
  def text;
begin
  for r in
    select c.conname,
           c.conrelid::regclass as tbl,
           pg_get_constraintdef(c.oid) as def
      from pg_constraint c
     where c.confrelid = 'public.nvg_tournaments'::regclass
       and c.contype = 'f'
       and c.confdeltype <> 'c'
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    def := regexp_replace(r.def, '\s+ON DELETE .+$', '', 'i');
    def := regexp_replace(def, '\s+ON UPDATE .+$', '', 'i');
    execute format(
      'alter table %s add constraint %I %s ON DELETE CASCADE',
      r.tbl, r.conname, def
    );
  end loop;
end $$;

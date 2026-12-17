-- Supprime les comptes de test « ZZ Joueur … » et les équipes
-- dont ils sont capitaines. Un compte admin n'est pas concerné.
-- À exécuter dans l'éditeur SQL Supabase.

create temp table zz_users on commit drop as
select id, name
  from public.nvg_users
 where name ilike 'ZZ Joueur %'
   and coalesce(role, '') <> 'admin'
   and coalesce(rank, '') not in ('Grand Jarl', 'Divinité', 'Viking');

create temp table zz_teams on commit drop as
select t.id, t.name
  from public.nvg_tournament_teams t
 where t.captain_id in (select id from zz_users);

delete from public.nvg_tournament_team_members
 where user_id in (select id from zz_users)
   and team_id not in (select id from zz_teams);

delete from public.nvg_tournament_teams
 where id in (select id from zz_teams);

do $$
declare
  r record;
begin
  for r in
    select c.conrelid::regclass as tbl, a.attname as col
      from pg_constraint c
      join pg_attribute a
        on a.attrelid = c.conrelid
       and a.attnum = any (c.conkey)
     where c.confrelid = 'public.nvg_users'::regclass
       and c.contype = 'f'
       and c.confdeltype in ('a', 'r')
  loop
    execute format(
      'delete from %s where %I in (select id from zz_users)',
      r.tbl, r.col
    );
  end loop;
end $$;

delete from public.nvg_users
 where id in (select id from zz_users);

delete from auth.users
 where id::text in (select id from zz_users);

select (select count(*) from zz_users) as comptes_supprimes,
       (select count(*) from zz_teams) as equipes_supprimees;

-- Passe au grade Viking Gamer tous les comptes « ZZ Joueur … ».
-- Les admins (Grand Jarl, Divinité, rôle admin) ne sont pas modifiés.
-- À exécuter dans l'éditeur SQL Supabase.

set session_replication_role = replica;

update public.nvg_users
   set rank = 'Viking Gamer',
       role = 'Membre'
 where name ilike 'ZZ Joueur %'
   and coalesce(role, '') <> 'admin'
   and rank not in ('Grand Jarl', 'Divinité', 'Viking');

set session_replication_role = origin;

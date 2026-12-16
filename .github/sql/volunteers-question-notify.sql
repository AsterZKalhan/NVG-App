-- Destinataires d'une question, pour le push vers l'application.
-- Même règle que l'affichage : tous, un secteur, ou des bénévoles choisis.
-- À exécuter dans l'éditeur SQL Supabase.

create or replace function public.nvg_volunteer_question_recipients(p_id uuid)
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(v.user_id), '{}'::text[])
  from public.nvg_volunteers v
  where public.nvg_is_admin()
    and public.nvg_volunteer_question_visible(p_id, v.user_id);
$$;

revoke all on function public.nvg_volunteer_question_recipients(uuid) from public, anon;
grant execute on function public.nvg_volunteer_question_recipients(uuid) to authenticated;

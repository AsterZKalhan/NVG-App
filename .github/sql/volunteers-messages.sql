-- Suppression d'un message de contact.
-- L'auteur du message ou l'organisation peuvent le retirer.
-- À exécuter dans l'éditeur SQL Supabase.

create or replace function public.nvg_volunteer_delete_message(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_owner text;
begin
  if v_uid is null then
    raise exception 'connexion requise';
  end if;
  select user_id into v_owner
  from public.nvg_volunteer_messages
  where id = p_id;
  if v_owner is null then
    raise exception 'message introuvable';
  end if;
  if not public.nvg_is_admin() and v_owner is distinct from v_uid then
    raise exception 'tu ne peux supprimer que tes messages';
  end if;
  delete from public.nvg_volunteer_messages where id = p_id;
end;
$$;

revoke all on function public.nvg_volunteer_delete_message(uuid) from public, anon;
grant execute on function public.nvg_volunteer_delete_message(uuid) to authenticated;

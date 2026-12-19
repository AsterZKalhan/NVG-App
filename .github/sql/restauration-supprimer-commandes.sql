-- Suppression des commandes du stand, réservée au comptoir.
-- À coller dans l’éditeur SQL du projet Supabase virtual-lan.fr.
-- Réexécutable. Les lignes partent avec la commande.

create or replace function public.nvg_resto_delete_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.nvg_resto_is_staff() then
    raise exception 'accès comptoir refusé';
  end if;
  delete from public.nvg_resto_orders where id = p_order_id;
  if not found then
    raise exception 'commande introuvable';
  end if;
end;
$$;

create or replace function public.nvg_resto_clear_served()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  if not public.nvg_resto_is_staff() then
    raise exception 'accès comptoir refusé';
  end if;
  delete from public.nvg_resto_orders where status = 'servie';
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.nvg_resto_delete_order(uuid) from public, anon;
revoke all on function public.nvg_resto_clear_served() from public, anon;
grant execute on function public.nvg_resto_delete_order(uuid) to authenticated;
grant execute on function public.nvg_resto_clear_served() to authenticated;

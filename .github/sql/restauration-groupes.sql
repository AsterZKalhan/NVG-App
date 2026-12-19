-- Groupes du stand : boisson, plat froid, plat chaud, plat végé, dessert.
-- À exécuter sur le projet Supabase Virtual Lan.
-- Les anciens articles « boisson » restent en Boissons, les anciens « nourriture » passent en Plat chaud.

alter table public.nvg_resto_items drop constraint if exists nvg_resto_items_category_chk;

update public.nvg_resto_items set category = 'boisson' where category = 'drink';
update public.nvg_resto_items set category = 'chaud' where category = 'food';

alter table public.nvg_resto_items
  add constraint nvg_resto_items_category_chk
  check (category in ('boisson', 'boisson-froide', 'boisson-chaude', 'froid', 'chaud', 'vege', 'accompagnement', 'dessert'));

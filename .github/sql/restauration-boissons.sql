-- Sépare les boissons en froides et chaudes.
-- À coller dans l’éditeur SQL du projet Supabase virtual-lan.fr.
-- Café, thé, chocolat et expresso passent en Boissons chaudes.
-- Les autres boissons passent en Boissons froides.

alter table public.nvg_resto_items drop constraint if exists nvg_resto_items_category_chk;

update public.nvg_resto_items
set category = 'boisson-chaude'
where category = 'boisson'
  and name ~* '(caf[eé]|th[eé]|chocolat|cappuccino|expresso|espresso|chicor)';

update public.nvg_resto_items
set category = 'boisson-froide'
where category = 'boisson';

alter table public.nvg_resto_items
  add constraint nvg_resto_items_category_chk
  check (category in ('boisson-froide', 'boisson-chaude', 'froid', 'chaud', 'vege', 'accompagnement', 'dessert'));

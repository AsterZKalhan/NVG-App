-- Restauration Virtual Lan (stand nourriture + boissons).
-- À exécuter sur le projet Supabase du tournoi (virtual-lan.fr), pas sur l'app NVG.
-- Réexécutable. Paiement au stand : le comptoir passe la commande à « servie ».

create table if not exists public.nvg_resto_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  price_cents integer not null,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'nvg_resto_items_category_chk') then
    alter table public.nvg_resto_items
      add constraint nvg_resto_items_category_chk check (category in ('boisson-froide', 'boisson-chaude', 'froid', 'chaud', 'vege', 'accompagnement', 'dessert'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'nvg_resto_items_price_chk') then
    alter table public.nvg_resto_items
      add constraint nvg_resto_items_price_chk check (price_cents >= 0 and price_cents <= 50000);
  end if;
end $$;

create table if not exists public.nvg_resto_orders (
  id uuid primary key default gen_random_uuid(),
  ticket bigint generated always as identity,
  user_id text not null,
  display_name text not null,
  status text not null default 'recue',
  total_cents integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'nvg_resto_orders_status_chk') then
    alter table public.nvg_resto_orders
      add constraint nvg_resto_orders_status_chk
      check (status in ('recue', 'preparation', 'prete', 'servie'));
  end if;
end $$;

create index if not exists nvg_resto_orders_created_idx
  on public.nvg_resto_orders (created_at desc);
create index if not exists nvg_resto_orders_user_idx
  on public.nvg_resto_orders (user_id, created_at desc);

create table if not exists public.nvg_resto_order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.nvg_resto_orders(id) on delete cascade,
  item_id uuid references public.nvg_resto_items(id) on delete set null,
  name text not null,
  qty integer not null,
  price_cents integer not null
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'nvg_resto_lines_qty_chk') then
    alter table public.nvg_resto_order_lines
      add constraint nvg_resto_lines_qty_chk check (qty between 1 and 20);
  end if;
end $$;

create index if not exists nvg_resto_lines_order_idx
  on public.nvg_resto_order_lines (order_id);

-- Admin tournoi ou bénévole (même règle que le site tournoi).
create or replace function public.nvg_resto_is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce(public.nvg_is_admin(), false)
    or exists (
      select 1
      from public.nvg_users u
      where u.id = auth.uid()::text
        and (
          u.account_kind = 'volunteer'
          or u.rank = 'Bénévole'
          or lower(coalesce(u.role, '')) in ('admin', 'staff')
        )
    );
$$;

create or replace function public.nvg_resto_place_order(p_lines jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_name text;
  v_order_id uuid;
  v_ticket bigint;
  v_total integer := 0;
  v_count integer := 0;
  v_row record;
  v_item public.nvg_resto_items%rowtype;
  v_qty integer;
begin
  if v_uid is null or v_uid = '' then
    raise exception 'connexion requise';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array'
     or jsonb_array_length(p_lines) < 1
     or jsonb_array_length(p_lines) > 30 then
    raise exception 'commande invalide';
  end if;

  select coalesce(nullif(trim(u.name), ''), 'Joueur')
    into v_name
  from public.nvg_users u
  where u.id = v_uid;
  if v_name is null then
    v_name := 'Joueur';
  end if;

  for v_row in
    select *
    from jsonb_to_recordset(p_lines) as x(id uuid, qty integer)
  loop
    v_qty := coalesce(v_row.qty, 0);
    if v_qty < 1 or v_qty > 20 or v_row.id is null then
      raise exception 'ligne invalide';
    end if;
    select * into v_item
    from public.nvg_resto_items
    where id = v_row.id and active = true;
    if not found then
      raise exception 'article indisponible';
    end if;
    v_total := v_total + v_item.price_cents * v_qty;
    v_count := v_count + 1;
  end loop;

  if v_count < 1 or v_total < 0 then
    raise exception 'commande vide';
  end if;

  insert into public.nvg_resto_orders (user_id, display_name, status, total_cents)
  values (v_uid, v_name, 'recue', v_total)
  returning id, ticket into v_order_id, v_ticket;

  insert into public.nvg_resto_order_lines (order_id, item_id, name, qty, price_cents)
  select v_order_id, i.id, i.name, x.qty, i.price_cents
  from jsonb_to_recordset(p_lines) as x(id uuid, qty integer)
  join public.nvg_resto_items i on i.id = x.id and i.active = true;

  return jsonb_build_object(
    'id', v_order_id,
    'ticket', v_ticket,
    'display_name', v_name,
    'total_cents', v_total,
    'status', 'recue'
  );
end;
$$;

create or replace function public.nvg_resto_set_status(p_order_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.nvg_resto_is_staff() then
    raise exception 'accès comptoir refusé';
  end if;
  if p_status not in ('recue', 'preparation', 'prete', 'servie') then
    raise exception 'statut invalide';
  end if;
  update public.nvg_resto_orders
  set status = p_status,
      updated_at = now()
  where id = p_order_id;
  if not found then
    raise exception 'commande introuvable';
  end if;
end;
$$;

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

revoke all on function public.nvg_resto_is_staff() from public, anon;
revoke all on function public.nvg_resto_place_order(jsonb) from public, anon;
revoke all on function public.nvg_resto_set_status(uuid, text) from public, anon;
revoke all on function public.nvg_resto_delete_order(uuid) from public, anon;
revoke all on function public.nvg_resto_clear_served() from public, anon;
grant execute on function public.nvg_resto_is_staff() to authenticated;
grant execute on function public.nvg_resto_place_order(jsonb) to authenticated;
grant execute on function public.nvg_resto_set_status(uuid, text) to authenticated;
grant execute on function public.nvg_resto_delete_order(uuid) to authenticated;
grant execute on function public.nvg_resto_clear_served() to authenticated;

alter table public.nvg_resto_items enable row level security;
alter table public.nvg_resto_orders enable row level security;
alter table public.nvg_resto_order_lines enable row level security;

drop policy if exists nvg_resto_items_select on public.nvg_resto_items;
create policy nvg_resto_items_select
  on public.nvg_resto_items
  for select
  to authenticated
  using (active or public.nvg_resto_is_staff());

drop policy if exists nvg_resto_items_insert on public.nvg_resto_items;
create policy nvg_resto_items_insert
  on public.nvg_resto_items
  for insert
  to authenticated
  with check (public.nvg_resto_is_staff());

drop policy if exists nvg_resto_items_update on public.nvg_resto_items;
create policy nvg_resto_items_update
  on public.nvg_resto_items
  for update
  to authenticated
  using (public.nvg_resto_is_staff())
  with check (public.nvg_resto_is_staff());

drop policy if exists nvg_resto_items_delete on public.nvg_resto_items;
create policy nvg_resto_items_delete
  on public.nvg_resto_items
  for delete
  to authenticated
  using (public.nvg_resto_is_staff());

drop policy if exists nvg_resto_orders_select on public.nvg_resto_orders;
create policy nvg_resto_orders_select
  on public.nvg_resto_orders
  for select
  to authenticated
  using (user_id = auth.uid()::text or public.nvg_resto_is_staff());

drop policy if exists nvg_resto_lines_select on public.nvg_resto_order_lines;
create policy nvg_resto_lines_select
  on public.nvg_resto_order_lines
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.nvg_resto_orders o
      where o.id = order_id
        and (o.user_id = auth.uid()::text or public.nvg_resto_is_staff())
    )
  );

revoke all on public.nvg_resto_items from public, anon;
revoke all on public.nvg_resto_orders from public, anon;
revoke all on public.nvg_resto_order_lines from public, anon;
grant select, insert, update, delete on public.nvg_resto_items to authenticated;
grant select on public.nvg_resto_orders to authenticated;
grant select on public.nvg_resto_order_lines to authenticated;

insert into public.nvg_resto_items (name, category, price_cents, sort_order)
select v.name, v.category, v.price_cents, v.sort_order
from (values
  ('Hot-dog', 'chaud', 350, 10),
  ('Sandwich', 'froid', 450, 20),
  ('Barre', 'dessert', 150, 30),
  ('Eau 50 cl', 'boisson-froide', 100, 40),
  ('Soda', 'boisson-froide', 200, 50),
  ('Café', 'boisson-chaude', 150, 60)
) as v(name, category, price_cents, sort_order)
where not exists (select 1 from public.nvg_resto_items);

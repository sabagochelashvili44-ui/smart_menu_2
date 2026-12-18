-- Optional per-restaurant features (all off until the owner turns them on),
-- Telegram staff alerts, automatic sold-out from stock, and an atomic stock
-- deduction so two orders accepted at once cannot lose a deduction.

alter table public.restaurants
  add column if not exists features jsonb not null default '{}'::jsonb;
alter table public.restaurants
  add column if not exists telegram_chat_id text;
alter table public.restaurants
  add column if not exists telegram_link_code text;
create unique index if not exists restaurants_telegram_link_code_idx
  on public.restaurants (telegram_link_code)
  where telegram_link_code is not null;

comment on column public.restaurants.features is
  'Optional features the owner enabled: telegram_alerts, review_alerts, split_bill, profit_analytics, auto_sold_out.';
comment on column public.restaurants.telegram_chat_id is
  'Telegram chat (staff group) that receives alerts; set by the bot when the owner connects it.';

-- Marks dishes the system took off the menu because an ingredient ran out,
-- so it can bring back only those once stock is refilled.
alter table public.dishes
  add column if not exists auto_sold_out boolean not null default false;

create or replace function public.deduct_ingredient_stock(
  p_restaurant_id uuid,
  p_ingredient_id uuid,
  p_quantity numeric
) returns numeric
language sql
security definer
set search_path = public
as $$
  update public.ingredients
     set stock_qty = stock_qty - p_quantity
   where id = p_ingredient_id
     and restaurant_id = p_restaurant_id
  returning stock_qty;
$$;

revoke all on function public.deduct_ingredient_stock(uuid, uuid, numeric) from public;
revoke all on function public.deduct_ingredient_stock(uuid, uuid, numeric) from anon, authenticated;
grant execute on function public.deduct_ingredient_stock(uuid, uuid, numeric) to service_role;

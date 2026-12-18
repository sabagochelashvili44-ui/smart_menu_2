-- How many people one serving is meant for, and the serving size as printed
-- on the menu ("350 გ", "5 ც.", "500 მლ"). Both optional: empty means a
-- regular single serving and the chef assistant falls back to its defaults.
alter table public.dishes add column if not exists serves smallint;
alter table public.dishes add column if not exists portion_size text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'dishes_serves_range'
  ) then
    alter table public.dishes
      add constraint dishes_serves_range check (serves is null or serves between 1 and 20);
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'dishes_portion_size_length'
  ) then
    alter table public.dishes
      add constraint dishes_portion_size_length check (portion_size is null or char_length(portion_size) <= 40);
  end if;
end $$;

comment on column public.dishes.serves is 'People one serving is meant for (1 = individual). Null = not set.';
comment on column public.dishes.portion_size is 'Serving size as shown to guests, e.g. 350 g, 5 pcs, 500 ml.';

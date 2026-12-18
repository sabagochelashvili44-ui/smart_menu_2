-- Each restaurant keeps its own IANA time zone (e.g. Asia/Tbilisi, Europe/Berlin).
-- Analytics days, peak hours, opening hours and the "closed" screen use it.
-- NULL means "not set yet": the app falls back to the admin's browser zone, then Tbilisi.
alter table public.restaurants
  add column if not exists timezone text;

comment on column public.restaurants.timezone is
  'IANA time zone of the restaurant, e.g. Asia/Tbilisi. NULL = not set (app falls back to the admin browser zone, then Asia/Tbilisi).';

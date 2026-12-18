-- Generous AI token limits so a restaurant's chef chat never pauses in the
-- middle of service: ~900 answers a day, ~4,600 a week (about 11k tokens per
-- answer). They remain a ceiling against a runaway bug or a spam bot.
alter table public.restaurants
  alter column ai_daily_token_limit set default 10000000,
  alter column ai_weekly_token_limit set default 50000000;

update public.restaurants
set
  ai_daily_token_limit = greatest(coalesce(ai_daily_token_limit, 0), 10000000),
  ai_weekly_token_limit = greatest(coalesce(ai_weekly_token_limit, 0), 50000000);

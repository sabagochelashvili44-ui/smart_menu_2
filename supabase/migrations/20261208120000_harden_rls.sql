-- Security hardening (audit 2026-12-08).
--
-- 1. Role helpers no longer trust `user_metadata`, which any signed-in user can
--    change with `auth.updateUser({ data })`. Only `app_metadata` (service-role
--    controlled), the `super_admins` table and the verified JWT email count.
-- 2. The open `using (true)` policies from the init schema are replaced with
--    membership-scoped ones. Guest pages and guest APIs use the service role,
--    so anon needs no direct table access.
-- 3. `restaurants_for_login_email` is callable by the service role only.
--
-- Idempotent: safe to run more than once.

begin;

-- ---------------------------------------------------------------------------
-- Role helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'super_admin'
    or exists (
      select 1
      from public.super_admins sa
      where lower(trim(sa.email)) = public.jwt_email()
        and public.jwt_email() <> ''
    );
$$;

create or replace function public.is_restaurant_member(p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_super_admin()
    or (
      public.jwt_email() <> ''
      and (
        exists (
          select 1
          from public.restaurants r
          where r.id = p_restaurant_id
            and lower(trim(coalesce(r.manager_email, ''))) = public.jwt_email()
        )
        or exists (
          select 1
          from public.restaurant_staff s
          where s.restaurant_id = p_restaurant_id
            and lower(trim(s.email)) = public.jwt_email()
        )
      )
    );
$$;

-- Older databases may predate 20261007190000_shift_notes.sql, which defines this.
create or replace function public.is_restaurant_manager_or_owner(p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_restaurant_owner(p_restaurant_id)
    or (
      public.jwt_email() <> ''
      and exists (
        select 1
        from public.restaurant_staff s
        where s.restaurant_id = p_restaurant_id
          and lower(trim(s.email)) = public.jwt_email()
          and s.role in ('owner', 'manager')
      )
    );
$$;

grant execute on function public.is_super_admin() to authenticated, service_role;
grant execute on function public.is_restaurant_member(uuid) to authenticated, service_role;
grant execute on function public.is_restaurant_manager_or_owner(uuid) to authenticated, service_role;
revoke execute on function public.is_restaurant_manager_or_owner(uuid) from anon;
revoke execute on function public.is_super_admin() from anon;
revoke execute on function public.is_restaurant_member(uuid) from anon;

-- ---------------------------------------------------------------------------
-- Login-email lookup: server (service role) only
-- ---------------------------------------------------------------------------

revoke execute on function public.restaurants_for_login_email(text) from public, anon, authenticated;
grant execute on function public.restaurants_for_login_email(text) to service_role;

-- ---------------------------------------------------------------------------
-- Drop the open init-schema policies
-- ---------------------------------------------------------------------------

drop policy if exists restaurants_select_anon on public.restaurants;
drop policy if exists restaurants_select_authenticated on public.restaurants;
drop policy if exists restaurants_insert_authenticated on public.restaurants;
drop policy if exists restaurants_update_authenticated on public.restaurants;
drop policy if exists restaurants_delete_authenticated on public.restaurants;

drop policy if exists tables_select_anon on public.tables;
drop policy if exists tables_select_authenticated on public.tables;
drop policy if exists tables_insert_authenticated on public.tables;
drop policy if exists tables_update_authenticated on public.tables;
drop policy if exists tables_delete_authenticated on public.tables;

drop policy if exists categories_select_anon on public.categories;
drop policy if exists categories_select_authenticated on public.categories;
drop policy if exists categories_insert_authenticated on public.categories;
drop policy if exists categories_update_authenticated on public.categories;
drop policy if exists categories_delete_authenticated on public.categories;

drop policy if exists dishes_select_anon on public.dishes;
drop policy if exists dishes_select_authenticated on public.dishes;
drop policy if exists dishes_insert_authenticated on public.dishes;
drop policy if exists dishes_update_authenticated on public.dishes;
drop policy if exists dishes_delete_authenticated on public.dishes;

drop policy if exists orders_select_anon on public.orders;
drop policy if exists orders_select_authenticated on public.orders;
drop policy if exists orders_insert_anon on public.orders;
drop policy if exists orders_insert_authenticated on public.orders;
drop policy if exists orders_update_authenticated on public.orders;
drop policy if exists orders_delete_authenticated on public.orders;

drop policy if exists reviews_select_anon on public.reviews;
drop policy if exists reviews_select_authenticated on public.reviews;
drop policy if exists reviews_insert_anon on public.reviews;
drop policy if exists reviews_insert_authenticated on public.reviews;
drop policy if exists reviews_update_authenticated on public.reviews;
drop policy if exists reviews_delete_authenticated on public.reviews;

drop policy if exists waiter_calls_select_authenticated on public.waiter_calls;
-- Dashboard-made policies found on older databases: open to everyone.
drop policy if exists "Allow public insert and select on waiter_calls" on public.waiter_calls;
drop policy if exists "Allow staff and managers to read shift notes" on public.shift_notes;
drop policy if exists "Allow managers and owners to insert shift notes" on public.shift_notes;

-- ---------------------------------------------------------------------------
-- Membership-scoped replacements
-- (super-admin policies from 20260928210000 stay in place)
-- ---------------------------------------------------------------------------

-- restaurants: members read their own row; owners update it.
drop policy if exists restaurants_select_member on public.restaurants;
create policy restaurants_select_member
  on public.restaurants for select to authenticated
  using (public.is_restaurant_member(id));

drop policy if exists restaurants_update_owner on public.restaurants;
create policy restaurants_update_owner
  on public.restaurants for update to authenticated
  using (public.is_restaurant_owner(id))
  with check (public.is_restaurant_owner(id));

-- tables
drop policy if exists tables_select_member on public.tables;
create policy tables_select_member
  on public.tables for select to authenticated
  using (public.is_restaurant_member(restaurant_id));

drop policy if exists tables_write_manager on public.tables;
create policy tables_write_manager
  on public.tables for all to authenticated
  using (public.is_restaurant_manager_or_owner(restaurant_id))
  with check (public.is_restaurant_manager_or_owner(restaurant_id));

-- categories
drop policy if exists categories_select_member on public.categories;
create policy categories_select_member
  on public.categories for select to authenticated
  using (public.is_restaurant_member(restaurant_id));

drop policy if exists categories_write_manager on public.categories;
create policy categories_write_manager
  on public.categories for all to authenticated
  using (public.is_restaurant_manager_or_owner(restaurant_id))
  with check (public.is_restaurant_manager_or_owner(restaurant_id));

-- dishes (scoped through their category)
drop policy if exists dishes_select_member on public.dishes;
create policy dishes_select_member
  on public.dishes for select to authenticated
  using (
    exists (
      select 1 from public.categories c
      where c.id = dishes.category_id
        and public.is_restaurant_member(c.restaurant_id)
    )
  );

drop policy if exists dishes_write_manager on public.dishes;
create policy dishes_write_manager
  on public.dishes for all to authenticated
  using (
    exists (
      select 1 from public.categories c
      where c.id = dishes.category_id
        and public.is_restaurant_manager_or_owner(c.restaurant_id)
    )
  )
  with check (
    exists (
      select 1 from public.categories c
      where c.id = dishes.category_id
        and public.is_restaurant_manager_or_owner(c.restaurant_id)
    )
  );

-- waiters may toggle stock (is_available) from the kitchen board
drop policy if exists dishes_update_member on public.dishes;
create policy dishes_update_member
  on public.dishes for update to authenticated
  using (
    exists (
      select 1 from public.categories c
      where c.id = dishes.category_id
        and public.is_restaurant_member(c.restaurant_id)
    )
  )
  with check (
    exists (
      select 1 from public.categories c
      where c.id = dishes.category_id
        and public.is_restaurant_member(c.restaurant_id)
    )
  );

-- orders: staff of the restaurant read and update; managers delete.
drop policy if exists orders_select_member on public.orders;
create policy orders_select_member
  on public.orders for select to authenticated
  using (public.is_restaurant_member(restaurant_id));

drop policy if exists orders_update_member on public.orders;
create policy orders_update_member
  on public.orders for update to authenticated
  using (public.is_restaurant_member(restaurant_id))
  with check (public.is_restaurant_member(restaurant_id));

drop policy if exists orders_delete_manager on public.orders;
create policy orders_delete_manager
  on public.orders for delete to authenticated
  using (public.is_restaurant_manager_or_owner(restaurant_id));

-- reviews: staff read; managers moderate. Guests post through /api/reviews.
drop policy if exists reviews_select_member on public.reviews;
create policy reviews_select_member
  on public.reviews for select to authenticated
  using (public.is_restaurant_member(restaurant_id));

drop policy if exists reviews_write_manager on public.reviews;
create policy reviews_write_manager
  on public.reviews for all to authenticated
  using (public.is_restaurant_manager_or_owner(restaurant_id))
  with check (public.is_restaurant_manager_or_owner(restaurant_id));

-- waiter_calls: staff of the restaurant only (also scopes Realtime).
-- `::text::uuid` works whether restaurant_id is uuid or (older schema) text.
drop policy if exists waiter_calls_select_member on public.waiter_calls;
create policy waiter_calls_select_member
  on public.waiter_calls for select to authenticated
  using (public.is_restaurant_member(restaurant_id::text::uuid));

-- shift_notes: members read; managers write (the API itself uses the service role).
drop policy if exists shift_notes_select_members on public.shift_notes;
create policy shift_notes_select_members
  on public.shift_notes for select to authenticated
  using (public.is_restaurant_member(restaurant_id));

drop policy if exists shift_notes_insert_managers on public.shift_notes;
create policy shift_notes_insert_managers
  on public.shift_notes for insert to authenticated
  with check (public.is_restaurant_manager_or_owner(restaurant_id));

drop policy if exists shift_notes_update_managers on public.shift_notes;
create policy shift_notes_update_managers
  on public.shift_notes for update to authenticated
  using (public.is_restaurant_manager_or_owner(restaurant_id))
  with check (public.is_restaurant_manager_or_owner(restaurant_id));

drop policy if exists shift_notes_delete_managers on public.shift_notes;
create policy shift_notes_delete_managers
  on public.shift_notes for delete to authenticated
  using (public.is_restaurant_manager_or_owner(restaurant_id));

-- guest_intent_events: guests write through /api/intent (service role).
drop policy if exists guest_intent_events_insert_anon on public.guest_intent_events;
drop policy if exists guest_intent_events_select_authenticated on public.guest_intent_events;
drop policy if exists guest_intent_events_select_member on public.guest_intent_events;
create policy guest_intent_events_select_member
  on public.guest_intent_events for select to authenticated
  using (public.is_restaurant_member(restaurant_id));
revoke all on table public.guest_intent_events from anon;
revoke insert, update, delete on table public.guest_intent_events from authenticated;

-- anon never touches these tables directly.
revoke all on table public.restaurants, public.tables, public.categories,
  public.dishes, public.orders, public.reviews, public.waiter_calls,
  public.shift_notes from anon;

commit;

notify pgrst, 'reload schema';

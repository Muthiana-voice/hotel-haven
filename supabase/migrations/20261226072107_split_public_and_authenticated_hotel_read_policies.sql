-- Separate public discovery policies from authenticated owner/admin visibility.
-- Anonymous requests must never invoke the privileged is_super_admin() helper.

drop policy if exists "hotels_public_read_approved" on public.hotels;
drop policy if exists "hotels_anon_read_approved" on public.hotels;
create policy "hotels_anon_read_approved"
on public.hotels
for select
to anon
using (approved = true and paused = false);

drop policy if exists "hotels_authenticated_read_visible" on public.hotels;
create policy "hotels_authenticated_read_visible"
on public.hotels
for select
to authenticated
using (
  (approved = true and paused = false)
  or owner_id = (select auth.uid())
  or (select public.is_super_admin())
);

drop policy if exists "rooms_public_read_for_visible_hotels" on public.rooms;
drop policy if exists "rooms_anon_read_for_approved_hotels" on public.rooms;
create policy "rooms_anon_read_for_approved_hotels"
on public.rooms
for select
to anon
using (
  exists (
    select 1
    from public.hotels h
    where h.id = rooms.hotel_id
      and h.approved = true
      and h.paused = false
  )
);

drop policy if exists "rooms_authenticated_read_visible_hotels" on public.rooms;
create policy "rooms_authenticated_read_visible_hotels"
on public.rooms
for select
to authenticated
using (
  exists (
    select 1
    from public.hotels h
    where h.id = rooms.hotel_id
      and (
        (h.approved = true and h.paused = false)
        or h.owner_id = (select auth.uid())
        or (select public.is_super_admin())
      )
  )
);

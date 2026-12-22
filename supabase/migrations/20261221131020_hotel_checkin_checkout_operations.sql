
create table if not exists public.booking_stays (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  checked_in_at timestamptz,
  checked_in_by uuid references auth.users(id),
  checked_out_at timestamptz,
  checked_out_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint booking_stays_checkout_requires_checkin check (checked_out_at is null or checked_in_at is not null)
);
alter table public.booking_stays enable row level security;
drop policy if exists booking_stays_hotel_read on public.booking_stays;
create policy booking_stays_hotel_read on public.booking_stays
for select to authenticated
using (
  exists (
    select 1 from public.bookings b
    join public.hotels h on h.id = b.hotel_id
    where b.id = booking_stays.booking_id
      and (h.owner_id = auth.uid() or public.is_super_admin())
  )
);

create or replace function public.hotel_check_in(p_booking_id uuid)
returns public.booking_stays
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_stay public.booking_stays%rowtype;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'É necessário iniciar sessão.'; end if;
  select b.* into v_booking
  from public.bookings b
  join public.hotels h on h.id = b.hotel_id
  where b.id = p_booking_id
    and (h.owner_id = v_uid or public.is_super_admin())
  for update of b;
  if not found then raise exception 'Reserva não encontrada ou sem permissão.'; end if;
  if v_booking.status <> 'confirmed' then raise exception 'Só é possível fazer check-in de reservas confirmadas.'; end if;
  if current_date < v_booking.check_in then raise exception 'O check-in ainda não está disponível para esta data.'; end if;
  insert into public.booking_stays (booking_id, checked_in_at, checked_in_by)
  values (p_booking_id, now(), v_uid)
  on conflict (booking_id) do update
    set checked_in_at = excluded.checked_in_at,
        checked_in_by = excluded.checked_in_by,
        checked_out_at = null,
        checked_out_by = null,
        updated_at = now()
    where public.booking_stays.checked_in_at is null;
  select * into v_stay from public.booking_stays where booking_id = p_booking_id;
  if v_stay.checked_in_at is null then raise exception 'O check-in já foi registado.'; end if;
  return v_stay;
end;
$$;

create or replace function public.hotel_check_out(p_booking_id uuid)
returns public.booking_stays
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_stay public.booking_stays%rowtype;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'É necessário iniciar sessão.'; end if;
  select b.* into v_booking
  from public.bookings b
  join public.hotels h on h.id = b.hotel_id
  where b.id = p_booking_id
    and (h.owner_id = v_uid or public.is_super_admin())
  for update of b;
  if not found then raise exception 'Reserva não encontrada ou sem permissão.'; end if;
  select * into v_stay from public.booking_stays where booking_id = p_booking_id for update;
  if not found or v_stay.checked_in_at is null then raise exception 'Registe primeiro o check-in.'; end if;
  if v_stay.checked_out_at is not null then raise exception 'O check-out já foi registado.'; end if;
  update public.booking_stays
    set checked_out_at = now(), checked_out_by = v_uid, updated_at = now()
    where booking_id = p_booking_id
    returning * into v_stay;
  update public.bookings set status = 'completed' where id = p_booking_id and status = 'confirmed';
  return v_stay;
end;
$$;

revoke all on function public.hotel_check_in(uuid) from public;
revoke all on function public.hotel_check_out(uuid) from public;
grant execute on function public.hotel_check_in(uuid) to authenticated;
grant execute on function public.hotel_check_out(uuid) to authenticated;

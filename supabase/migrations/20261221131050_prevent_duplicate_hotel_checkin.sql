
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
  select * into v_stay from public.booking_stays where booking_id = p_booking_id for update;
  if found then raise exception 'O check-in já foi registado.'; end if;
  insert into public.booking_stays (booking_id, checked_in_at, checked_in_by)
  values (p_booking_id, now(), v_uid)
  returning * into v_stay;
  return v_stay;
end;
$$;

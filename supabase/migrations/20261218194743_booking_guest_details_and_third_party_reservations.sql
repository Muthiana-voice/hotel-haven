
alter table public.bookings
  add column if not exists booking_for_other boolean not null default false,
  add column if not exists guest_first_name text,
  add column if not exists guest_last_name text,
  add column if not exists guest_whatsapp text;

alter table public.bookings
  add constraint bookings_guest_first_name_length
    check (guest_first_name is null or char_length(btrim(guest_first_name)) between 1 and 100),
  add constraint bookings_guest_last_name_length
    check (guest_last_name is null or char_length(btrim(guest_last_name)) between 1 and 100),
  add constraint bookings_guest_whatsapp_length
    check (guest_whatsapp is null or char_length(btrim(guest_whatsapp)) between 5 and 30);

create or replace function public.create_booking_for_guest(
  p_room_id uuid,
  p_check_in date,
  p_check_out date,
  p_guests integer,
  p_booking_for_other boolean,
  p_guest_first_name text,
  p_guest_last_name text,
  p_guest_email text,
  p_guest_phone text,
  p_guest_whatsapp text,
  p_special_requests text default null
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_room public.rooms%rowtype;
  v_booking public.bookings%rowtype;
  v_first_name text := nullif(btrim(p_guest_first_name), '');
  v_last_name text := nullif(btrim(p_guest_last_name), '');
  v_email text := nullif(btrim(p_guest_email), '');
  v_phone text := nullif(btrim(p_guest_phone), '');
  v_whatsapp text := nullif(btrim(p_guest_whatsapp), '');
  v_special_requests text := nullif(btrim(coalesce(p_special_requests, '')), '');
begin
  if auth.uid() is null then
    raise exception 'É necessário iniciar sessão para reservar' using errcode = '42501';
  end if;

  if p_booking_for_other is null then
    raise exception 'Indique para quem está a fazer a reserva';
  end if;

  if v_first_name is null or v_last_name is null then
    raise exception 'Indique o nome e o apelido do hóspede';
  end if;

  if char_length(v_first_name) > 100 or char_length(v_last_name) > 100 then
    raise exception 'O nome e o apelido não podem exceder 100 caracteres';
  end if;

  if v_email is null or char_length(v_email) > 254
     or v_email !~* '^[A-Z0-9.!#$%&''*+/=?^_`{|}~-]+@[A-Z0-9-]+(\.[A-Z0-9-]+)+$' then
    raise exception 'Indique um endereço de e-mail válido';
  end if;

  if v_phone is null or char_length(v_phone) < 5 or char_length(v_phone) > 30 then
    raise exception 'Indique um contacto telefónico válido';
  end if;

  if v_whatsapp is null or char_length(v_whatsapp) < 5 or char_length(v_whatsapp) > 30 then
    raise exception 'Indique um número de WhatsApp válido';
  end if;

  if p_check_in is null or p_check_in < current_date then
    raise exception 'O check-in deve ser hoje ou uma data futura';
  end if;

  if p_check_out is null or p_check_out <= p_check_in then
    raise exception 'O check-out deve ser posterior ao check-in';
  end if;

  if p_guests is null or p_guests < 1 then
    raise exception 'Indique pelo menos um hóspede';
  end if;

  if v_special_requests is not null and char_length(v_special_requests) > 1000 then
    raise exception 'O pedido especial não pode exceder 1.000 caracteres';
  end if;

  -- Bloqueia o quarto durante a transacção para evitar reservas sobrepostas.
  select r.*
    into v_room
  from public.rooms r
  join public.hotels h on h.id = r.hotel_id
  where r.id = p_room_id
    and h.approved = true
    and h.paused = false
  for update of r;

  if not found then
    raise exception 'Quarto indisponível ou hotel não aprovado';
  end if;

  if p_guests > v_room.capacity then
    raise exception 'O número de hóspedes excede a capacidade do quarto';
  end if;

  if exists (
    select 1
    from public.bookings b
    where b.room_id = p_room_id
      and b.status not in ('cancelled', 'rejected', 'unavailable')
      and p_check_in < b.check_out
      and p_check_out > b.check_in
  ) then
    raise exception 'O quarto já está ocupado nas datas seleccionadas';
  end if;

  insert into public.bookings (
    hotel_id, room_id, user_id,
    booking_for_other, guest_first_name, guest_last_name,
    guest_name, guest_email, guest_phone, guest_whatsapp,
    check_in, check_out, guests, total_amount, status, special_requests
  )
  values (
    v_room.hotel_id, v_room.id, auth.uid(),
    p_booking_for_other, v_first_name, v_last_name,
    v_first_name || ' ' || v_last_name, v_email, v_phone, v_whatsapp,
    p_check_in, p_check_out, p_guests,
    (p_check_out - p_check_in) * v_room.price_per_night,
    'pending', v_special_requests
  )
  returning * into v_booking;

  return v_booking;
end;
$function$;

revoke all on function public.create_booking_for_guest(
  uuid, date, date, integer, boolean, text, text, text, text, text, text
) from public, anon;

grant execute on function public.create_booking_for_guest(
  uuid, date, date, integer, boolean, text, text, text, text, text, text
) to authenticated, service_role;

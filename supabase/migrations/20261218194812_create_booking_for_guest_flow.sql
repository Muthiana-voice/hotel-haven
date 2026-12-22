
create or replace function public.create_booking_for_guest(
  p_room_id uuid,
  p_check_in date,
  p_check_out date,
  p_guests integer,
  p_guest_first_name text,
  p_guest_last_name text,
  p_guest_email text,
  p_guest_phone text,
  p_guest_whatsapp text,
  p_booking_for_other boolean default false,
  p_special_requests text default null
)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_room public.rooms%rowtype;
  v_booking public.bookings%rowtype;
  v_first text := nullif(btrim(p_guest_first_name), '');
  v_last text := nullif(btrim(p_guest_last_name), '');
  v_email text := nullif(btrim(p_guest_email), '');
  v_phone text := nullif(btrim(p_guest_phone), '');
  v_whatsapp text := nullif(btrim(p_guest_whatsapp), '');
  v_name text;
  v_special text := nullif(btrim(coalesce(p_special_requests, '')), '');
begin
  if auth.uid() is null then
    raise exception 'É necessário iniciar sessão para reservar' using errcode = '42501';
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
  if v_first is null or v_last is null or v_email is null or v_phone is null or v_whatsapp is null then
    raise exception 'Preencha nome, apelido, e-mail, contacto e WhatsApp do hóspede';
  end if;
  if v_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then
    raise exception 'Indique um endereço de e-mail válido';
  end if;
  if char_length(v_first) > 100 or char_length(v_last) > 100
     or char_length(v_phone) > 30 or char_length(v_whatsapp) > 30 then
    raise exception 'Os dados de contacto excedem o tamanho permitido';
  end if;
  if v_special is not null and char_length(v_special) > 1000 then
    raise exception 'O pedido especial não pode exceder 1.000 caracteres';
  end if;

  if not coalesce(p_booking_for_other, false) then
    select
      coalesce(nullif(btrim(p.first_name), ''), nullif(split_part(btrim(coalesce(p.full_name, '')), ' ', 1), '')),
      coalesce(nullif(btrim(p.last_name), ''), nullif(btrim(substr(btrim(coalesce(p.full_name, '')), length(split_part(btrim(coalesce(p.full_name, '')), ' ', 1)) + 1)), '')),
      nullif(btrim(p.email), ''),
      nullif(btrim(p.phone), '')
    into v_first, v_last, v_email, v_phone
    from public.profiles p
    where p.id = auth.uid();

    if v_first is null or v_last is null or v_email is null or v_phone is null then
      raise exception 'Complete o seu perfil com nome, apelido, e-mail e contacto antes de reservar';
    end if;
    v_whatsapp := nullif(btrim(p_guest_whatsapp), '');
    if v_whatsapp is null then
      raise exception 'Indique o WhatsApp do hóspede';
    end if;
  end if;

  v_name := concat_ws(' ', v_first, v_last);

  select r.* into v_room
  from public.rooms r
  join public.hotels h on h.id = r.hotel_id
  where r.id = p_room_id and h.approved = true and h.paused = false
  for update of r;

  if not found then
    raise exception 'Quarto indisponível ou hotel não aprovado';
  end if;
  if p_guests > v_room.capacity then
    raise exception 'O número de hóspedes excede a capacidade do quarto';
  end if;
  if exists (
    select 1 from public.bookings b
    where b.room_id = p_room_id
      and b.status not in ('cancelled', 'rejected', 'unavailable')
      and p_check_in < b.check_out and p_check_out > b.check_in
  ) then
    raise exception 'O quarto já está ocupado nas datas seleccionadas';
  end if;

  insert into public.bookings (
    hotel_id, room_id, user_id, guest_name, guest_email, guest_phone,
    guest_first_name, guest_last_name, guest_whatsapp, booking_for_other,
    check_in, check_out, guests, total_amount, status, special_requests
  ) values (
    v_room.hotel_id, v_room.id, auth.uid(), v_name, v_email, v_phone,
    v_first, v_last, v_whatsapp, coalesce(p_booking_for_other, false),
    p_check_in, p_check_out, p_guests,
    (p_check_out - p_check_in) * v_room.price_per_night, 'pending', v_special
  )
  returning * into v_booking;

  return v_booking;
end;
$function$;

revoke all on function public.create_booking_for_guest(uuid,date,date,integer,text,text,text,text,text,boolean,text) from public, anon;
grant execute on function public.create_booking_for_guest(uuid,date,date,integer,text,text,text,text,text,boolean,text) to authenticated;

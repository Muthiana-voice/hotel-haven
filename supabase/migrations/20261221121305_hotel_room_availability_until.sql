
ALTER TABLE public.hotels
  ADD COLUMN IF NOT EXISTS availability_until date;

ALTER TABLE public.rooms
  ADD COLUMN IF NOT EXISTS availability_until date;

COMMENT ON COLUMN public.hotels.availability_until IS
  'Último dia de estadia permitido para o hotel; NULL significa sem limite definido.';
COMMENT ON COLUMN public.rooms.availability_until IS
  'Último dia de estadia permitido para este quarto; NULL herda o limite do hotel.';

CREATE OR REPLACE FUNCTION public.get_available_room_ids(
  p_check_in date,
  p_check_out date,
  p_guests integer DEFAULT 1
)
RETURNS TABLE(available_room_id uuid, available_hotel_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT r.id, r.hotel_id
  FROM public.rooms AS r
  JOIN public.hotels AS h ON h.id = r.hotel_id
  WHERE h.approved = true
    AND h.paused = false
    AND p_check_in IS NOT NULL
    AND p_check_out IS NOT NULL
    AND p_check_out > p_check_in
    AND r.capacity >= greatest(coalesce(p_guests, 1), 1)
    AND (h.availability_until IS NULL OR p_check_out <= h.availability_until + 1)
    AND (r.availability_until IS NULL OR p_check_out <= r.availability_until + 1)
    AND NOT EXISTS (
      SELECT 1
      FROM public.bookings AS b
      WHERE b.room_id = r.id
        AND b.status NOT IN ('cancelled', 'rejected', 'unavailable')
        AND p_check_in < b.check_out
        AND p_check_out > b.check_in
    );
$function$;

CREATE OR REPLACE FUNCTION public.get_room_unavailable_ranges(p_room_id uuid)
RETURNS TABLE(check_in date, check_out date)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT b.check_in, b.check_out
  FROM public.bookings AS b
  JOIN public.rooms AS r ON r.id = b.room_id
  JOIN public.hotels AS h ON h.id = r.hotel_id
  WHERE b.room_id = p_room_id
    AND b.status NOT IN ('cancelled', 'rejected', 'unavailable')
    AND h.approved = true
    AND h.paused = false

  UNION ALL

  SELECT (least(h.availability_until, r.availability_until) + 1)::date, 'infinity'::date
  FROM public.rooms AS r
  JOIN public.hotels AS h ON h.id = r.hotel_id
  WHERE r.id = p_room_id
    AND h.approved = true
    AND h.paused = false
    AND (h.availability_until IS NOT NULL OR r.availability_until IS NOT NULL)

  ORDER BY check_in, check_out;
$function$;

CREATE OR REPLACE FUNCTION app_private.create_booking_core(
  p_room_id uuid,
  p_check_in date,
  p_check_out date,
  p_guests integer,
  p_guest_name text,
  p_guest_email text,
  p_special_requests text
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_room public.rooms%rowtype;
  v_booking public.bookings%rowtype;
  v_phone text;
  v_special_requests text;
  v_effective_until date;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'É necessário iniciar sessão para reservar' USING errcode = '42501';
  END IF;

  SELECT p.phone INTO v_phone FROM public.profiles AS p WHERE p.id = auth.uid();
  IF v_phone IS NULL THEN
    RAISE EXCEPTION 'Complete o seu perfil com o contacto de WhatsApp antes de reservar';
  END IF;

  IF p_check_in IS NULL OR p_check_in < current_date THEN
    RAISE EXCEPTION 'O check-in deve ser hoje ou uma data futura';
  END IF;
  IF p_check_out IS NULL OR p_check_out <= p_check_in THEN
    RAISE EXCEPTION 'O check-out deve ser posterior ao check-in';
  END IF;
  IF p_guests IS NULL OR p_guests < 1 THEN
    RAISE EXCEPTION 'Indique pelo menos um hóspede';
  END IF;
  IF nullif(btrim(p_guest_name), '') IS NULL OR nullif(btrim(p_guest_email), '') IS NULL THEN
    RAISE EXCEPTION 'Indique o nome e o e-mail do hóspede';
  END IF;

  v_special_requests := nullif(btrim(coalesce(p_special_requests, '')), '');
  IF v_special_requests IS NOT NULL AND char_length(v_special_requests) > 1000 THEN
    RAISE EXCEPTION 'O pedido especial não pode exceder 1.000 caracteres';
  END IF;

  SELECT r.* INTO v_room
  FROM public.rooms AS r
  JOIN public.hotels AS h ON h.id = r.hotel_id
  WHERE r.id = p_room_id AND h.approved = true AND h.paused = false
  FOR UPDATE OF r;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quarto indisponível ou hotel não aprovado';
  END IF;

  SELECT least(h.availability_until, v_room.availability_until)
  INTO v_effective_until
  FROM public.hotels AS h
  WHERE h.id = v_room.hotel_id;

  IF v_effective_until IS NOT NULL AND p_check_out > v_effective_until + 1 THEN
    RAISE EXCEPTION 'A disponibilidade deste quarto termina em %', to_char(v_effective_until, 'DD/MM/YYYY');
  END IF;
  IF p_guests > v_room.capacity THEN
    RAISE EXCEPTION 'O número de hóspedes excede a capacidade do quarto';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.bookings AS b
    WHERE b.room_id = p_room_id
      AND b.status NOT IN ('cancelled', 'rejected', 'unavailable')
      AND p_check_in < b.check_out
      AND p_check_out > b.check_in
  ) THEN
    RAISE EXCEPTION 'O quarto já está ocupado nas datas selecionadas';
  END IF;

  INSERT INTO public.bookings (
    hotel_id, room_id, user_id, guest_name, guest_email, guest_phone,
    check_in, check_out, guests, total_amount, status, special_requests
  )
  VALUES (
    v_room.hotel_id, v_room.id, auth.uid(), btrim(p_guest_name), btrim(p_guest_email), v_phone,
    p_check_in, p_check_out, p_guests,
    (p_check_out - p_check_in) * v_room.price_per_night, 'pending', v_special_requests
  )
  RETURNING * INTO v_booking;

  RETURN v_booking;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_booking_for_guest(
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
  p_special_requests text DEFAULT NULL::text
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_room public.rooms%rowtype;
  v_booking public.bookings%rowtype;
  v_first_name text := nullif(btrim(p_guest_first_name), '');
  v_last_name text := nullif(btrim(p_guest_last_name), '');
  v_email text := nullif(btrim(p_guest_email), '');
  v_phone text := nullif(btrim(p_guest_phone), '');
  v_whatsapp text := nullif(btrim(p_guest_whatsapp), '');
  v_special_requests text := nullif(btrim(coalesce(p_special_requests, '')), '');
  v_effective_until date;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'É necessário iniciar sessão para reservar' USING errcode = '42501';
  END IF;
  IF p_booking_for_other IS NULL THEN
    RAISE EXCEPTION 'Indique para quem está a fazer a reserva';
  END IF;
  IF v_first_name IS NULL OR v_last_name IS NULL THEN
    RAISE EXCEPTION 'Indique o nome e o apelido do hóspede';
  END IF;
  IF char_length(v_first_name) > 100 OR char_length(v_last_name) > 100 THEN
    RAISE EXCEPTION 'O nome e o apelido não podem exceder 100 caracteres';
  END IF;
  IF v_email IS NULL OR char_length(v_email) > 254
     OR v_email !~* '^[A-Z0-9.!#$%&''*+/=?^_`{|}~-]+@[A-Z0-9-]+(\\.[A-Z0-9-]+)+$' THEN
    RAISE EXCEPTION 'Indique um endereço de e-mail válido';
  END IF;
  IF v_phone IS NULL OR char_length(v_phone) < 5 OR char_length(v_phone) > 30 THEN
    RAISE EXCEPTION 'Indique um contacto telefónico válido';
  END IF;
  IF v_whatsapp IS NULL OR char_length(v_whatsapp) < 5 OR char_length(v_whatsapp) > 30 THEN
    RAISE EXCEPTION 'Indique um número de WhatsApp válido';
  END IF;
  IF p_check_in IS NULL OR p_check_in < current_date THEN
    RAISE EXCEPTION 'O check-in deve ser hoje ou uma data futura';
  END IF;
  IF p_check_out IS NULL OR p_check_out <= p_check_in THEN
    RAISE EXCEPTION 'O check-out deve ser posterior ao check-in';
  END IF;
  IF p_guests IS NULL OR p_guests < 1 THEN
    RAISE EXCEPTION 'Indique pelo menos um hóspede';
  END IF;
  IF v_special_requests IS NOT NULL AND char_length(v_special_requests) > 1000 THEN
    RAISE EXCEPTION 'O pedido especial não pode exceder 1.000 caracteres';
  END IF;

  SELECT r.* INTO v_room
  FROM public.rooms AS r
  JOIN public.hotels AS h ON h.id = r.hotel_id
  WHERE r.id = p_room_id AND h.approved = true AND h.paused = false
  FOR UPDATE OF r;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quarto indisponível ou hotel não aprovado';
  END IF;

  SELECT least(h.availability_until, v_room.availability_until)
  INTO v_effective_until
  FROM public.hotels AS h
  WHERE h.id = v_room.hotel_id;

  IF v_effective_until IS NOT NULL AND p_check_out > v_effective_until + 1 THEN
    RAISE EXCEPTION 'A disponibilidade deste quarto termina em %', to_char(v_effective_until, 'DD/MM/YYYY');
  END IF;
  IF p_guests > v_room.capacity THEN
    RAISE EXCEPTION 'O número de hóspedes excede a capacidade do quarto';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.bookings AS b
    WHERE b.room_id = p_room_id
      AND b.status NOT IN ('cancelled', 'rejected', 'unavailable')
      AND p_check_in < b.check_out
      AND p_check_out > b.check_in
  ) THEN
    RAISE EXCEPTION 'O quarto já está ocupado nas datas seleccionadas';
  END IF;

  INSERT INTO public.bookings (
    hotel_id, room_id, user_id, booking_for_other, guest_first_name, guest_last_name,
    guest_name, guest_email, guest_phone, guest_whatsapp, check_in, check_out,
    guests, total_amount, status, special_requests
  )
  VALUES (
    v_room.hotel_id, v_room.id, auth.uid(), p_booking_for_other, v_first_name, v_last_name,
    v_first_name || ' ' || v_last_name, v_email, v_phone, v_whatsapp, p_check_in, p_check_out,
    p_guests, (p_check_out - p_check_in) * v_room.price_per_night, 'pending', v_special_requests
  )
  RETURNING * INTO v_booking;

  RETURN v_booking;
END;
$function$;

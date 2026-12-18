DROP FUNCTION IF EXISTS public.create_booking_with_special_requests(uuid, date, date, integer, text, text, text);
DROP FUNCTION IF EXISTS public.create_booking(uuid, date, date, integer, text, text);

CREATE SCHEMA IF NOT EXISTS app_private;
REVOKE ALL ON SCHEMA app_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA app_private TO authenticated;

CREATE FUNCTION app_private.create_booking_core(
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
SET search_path = ''
AS $function$
DECLARE
  v_room public.rooms%rowtype;
  v_booking public.bookings%rowtype;
  v_phone text;
  v_special_requests text;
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

  IF nullif(btrim(p_guest_name), '') IS NULL
     OR nullif(btrim(p_guest_email), '') IS NULL THEN
    RAISE EXCEPTION 'Indique o nome e o e-mail do hóspede';
  END IF;

  v_special_requests := nullif(btrim(coalesce(p_special_requests, '')), '');
  IF v_special_requests IS NOT NULL AND char_length(v_special_requests) > 1000 THEN
    RAISE EXCEPTION 'O pedido especial não pode exceder 1.000 caracteres';
  END IF;

  SELECT r.*
  INTO v_room
  FROM public.rooms AS r
  JOIN public.hotels AS h ON h.id = r.hotel_id
  WHERE r.id = p_room_id
    AND h.approved = true
    AND h.paused = false
  FOR UPDATE OF r;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quarto indisponível ou hotel não aprovado';
  END IF;

  IF p_guests > v_room.capacity THEN
    RAISE EXCEPTION 'O número de hóspedes excede a capacidade do quarto';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.bookings AS b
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

REVOKE ALL ON FUNCTION app_private.create_booking_core(uuid, date, date, integer, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app_private.create_booking_core(uuid, date, date, integer, text, text, text) TO authenticated;

CREATE FUNCTION public.create_booking(
  p_room_id uuid,
  p_check_in date,
  p_check_out date,
  p_guests integer,
  p_guest_name text,
  p_guest_email text,
  p_special_requests text
)
RETURNS public.bookings
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT (app_private.create_booking_core(
    p_room_id,
    p_check_in,
    p_check_out,
    p_guests,
    p_guest_name,
    p_guest_email,
    p_special_requests
  )).*;
$function$;

REVOKE ALL ON FUNCTION public.create_booking(uuid, date, date, integer, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_booking(uuid, date, date, integer, text, text, text) TO authenticated;
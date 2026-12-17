ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS special_requests text;

CREATE OR REPLACE FUNCTION public.create_booking_with_special_requests(
  p_room_id uuid,
  p_check_in date,
  p_check_out date,
  p_guests integer,
  p_guest_name text,
  p_guest_email text,
  p_special_requests text DEFAULT NULL
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_booking public.bookings%rowtype;
  v_special_requests text;
BEGIN
  v_special_requests := nullif(btrim(coalesce(p_special_requests, '')), '');
  IF v_special_requests IS NOT NULL AND char_length(v_special_requests) > 1000 THEN
    RAISE EXCEPTION 'O pedido especial não pode exceder 1.000 caracteres';
  END IF;

  v_booking := public.create_booking(
    p_room_id,
    p_check_in,
    p_check_out,
    p_guests,
    p_guest_name,
    p_guest_email
  );

  UPDATE public.bookings AS b
  SET special_requests = v_special_requests
  WHERE b.id = v_booking.id
    AND b.user_id = auth.uid()
  RETURNING b.* INTO v_booking;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Não foi possível guardar o pedido especial da reserva';
  END IF;

  RETURN v_booking;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_booking_with_special_requests(uuid, date, date, integer, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_booking_with_special_requests(uuid, date, date, integer, text, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.create_booking_with_special_requests(uuid, date, date, integer, text, text, text) TO authenticated;
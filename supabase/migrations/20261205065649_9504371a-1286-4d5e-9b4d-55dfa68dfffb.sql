-- 1. Convites de cargo
CREATE TABLE IF NOT EXISTS public.role_invites (
  email text PRIMARY KEY,
  role text NOT NULL DEFAULT 'hotel_admin',
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  CONSTRAINT role_invites_role_check CHECK (role = 'hotel_admin'),
  CONSTRAINT role_invites_email_check CHECK (email = lower(email))
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.role_invites TO authenticated;
GRANT ALL ON public.role_invites TO service_role;

ALTER TABLE public.role_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS role_invites_super_admin_all ON public.role_invites;

CREATE POLICY role_invites_super_admin_all
ON public.role_invites
FOR ALL
TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

-- 2. Aplicação segura de convites
CREATE OR REPLACE FUNCTION public.apply_role_invite(
  p_user uuid,
  p_email text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_role text;
  v_updated integer;
BEGIN
  SELECT role
  INTO v_role
  FROM public.role_invites
  WHERE email = lower(p_email)
    AND accepted_at IS NULL;

  IF v_role IS NULL THEN
    RETURN;
  END IF;

  PERFORM set_config('app.role_invite', '1', true);

  UPDATE public.profiles
  SET role = v_role
  WHERE id = p_user
    AND role = 'cliente';

  GET DIAGNOSTICS v_updated = ROW_COUNT;

  IF v_updated = 1 THEN
    UPDATE public.role_invites
    SET accepted_at = now()
    WHERE email = lower(p_email)
      AND accepted_at IS NULL;
  END IF;

  PERFORM set_config('app.role_invite', '', true);
EXCEPTION
  WHEN OTHERS THEN
    PERFORM set_config('app.role_invite', '', true);
    RAISE WARNING 'apply_role_invite falhou: %', sqlerrm;
END;
$function$;

REVOKE ALL ON FUNCTION public.apply_role_invite(uuid, text)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_role_invite(uuid, text)
TO service_role;

-- O metadata fornecido pelo utilizador nunca determina o cargo.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (
    NEW.id,
    coalesce(
      NEW.raw_user_meta_data ->> 'full_name',
      NEW.raw_user_meta_data ->> 'name',
      split_part(NEW.email, '@', 1)
    ),
    NEW.email,
    'cliente'
  )
  ON CONFLICT (id) DO NOTHING;

  IF NEW.email_confirmed_at IS NOT NULL THEN
    PERFORM public.apply_role_invite(NEW.id, NEW.email);
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.handle_auth_user_confirmed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL
     AND OLD.email_confirmed_at IS NULL THEN
    PERFORM public.apply_role_invite(NEW.id, NEW.email);
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.handle_new_auth_user()
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_auth_user_confirmed()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_auth_user()
TO service_role;
GRANT EXECUTE ON FUNCTION public.handle_auth_user_confirmed()
TO service_role;

-- 3. Criação de reservas apenas pela função segura
DROP POLICY IF EXISTS bookings_guest_create ON public.bookings;

REVOKE INSERT ON public.bookings FROM anon, authenticated;
GRANT SELECT, UPDATE ON public.bookings TO authenticated;
GRANT ALL ON public.bookings TO service_role;

CREATE INDEX IF NOT EXISTS bookings_room_occupied_dates_idx
ON public.bookings (room_id, check_in, check_out)
WHERE status <> 'cancelled';

CREATE OR REPLACE FUNCTION public.create_booking(
  p_room_id uuid,
  p_check_in date,
  p_check_out date,
  p_guests integer,
  p_guest_name text,
  p_guest_email text
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_room public.rooms%ROWTYPE;
  v_booking public.bookings%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'É necessário iniciar sessão para reservar'
      USING ERRCODE = '42501';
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

  -- Bloqueia o quarto durante a transação para evitar reservas
  -- sobrepostas criadas simultaneamente.
  SELECT r.*
  INTO v_room
  FROM public.rooms r
  JOIN public.hotels h ON h.id = r.hotel_id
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
    FROM public.bookings b
    WHERE b.room_id = p_room_id
      AND b.status <> 'cancelled'
      AND p_check_in < b.check_out
      AND p_check_out > b.check_in
  ) THEN
    RAISE EXCEPTION 'O quarto já está ocupado nas datas selecionadas';
  END IF;

  INSERT INTO public.bookings (
    hotel_id,
    room_id,
    user_id,
    guest_name,
    guest_email,
    check_in,
    check_out,
    guests,
    total_amount,
    status
  )
  VALUES (
    v_room.hotel_id,
    v_room.id,
    auth.uid(),
    btrim(p_guest_name),
    btrim(p_guest_email),
    p_check_in,
    p_check_out,
    p_guests,
    (p_check_out - p_check_in) * v_room.price_per_night,
    'pending'
  )
  RETURNING * INTO v_booking;

  RETURN v_booking;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_booking(
  uuid, date, date, integer, text, text
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.create_booking(
  uuid, date, date, integer, text, text
) TO authenticated;

-- 4. Disponibilidade pública sem dados pessoais
CREATE OR REPLACE FUNCTION public.get_room_unavailable_ranges(
  p_room_id uuid
)
RETURNS TABLE (
  check_in date,
  check_out date
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT b.check_in, b.check_out
  FROM public.bookings b
  JOIN public.rooms r ON r.id = b.room_id
  JOIN public.hotels h ON h.id = r.hotel_id
  WHERE b.room_id = p_room_id
    AND b.status <> 'cancelled'
    AND h.approved = true
    AND h.paused = false
  ORDER BY b.check_in, b.check_out;
$function$;

REVOKE ALL ON FUNCTION public.get_room_unavailable_ranges(uuid)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_room_unavailable_ranges(uuid)
TO anon, authenticated;

-- 5. Atualização controlada das reservas
DROP POLICY IF EXISTS bookings_guest_cancel ON public.bookings;
DROP POLICY IF EXISTS bookings_hotel_owner_update_status ON public.bookings;
DROP POLICY IF EXISTS bookings_super_admin_update ON public.bookings;

CREATE POLICY bookings_guest_cancel
ON public.bookings
FOR UPDATE
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (
  user_id = auth.uid()
  AND status = 'cancelled'
);

CREATE POLICY bookings_hotel_owner_update_status
ON public.bookings
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.hotels h
    WHERE h.id = bookings.hotel_id
      AND h.owner_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.hotels h
    WHERE h.id = bookings.hotel_id
      AND h.owner_id = auth.uid()
  )
);

CREATE POLICY bookings_super_admin_update
ON public.bookings
FOR UPDATE
TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

CREATE OR REPLACE FUNCTION public.protect_booking_update_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  -- O administrador geral pode alterar qualquer coluna.
  IF public.is_super_admin() THEN
    RETURN NEW;
  END IF;

  -- O dono do hotel só pode alterar o estado.
  IF EXISTS (
    SELECT 1
    FROM public.hotels h
    WHERE h.id = OLD.hotel_id
      AND h.owner_id = auth.uid()
  ) THEN
    IF to_jsonb(NEW) - 'status'
       IS DISTINCT FROM to_jsonb(OLD) - 'status' THEN
      RAISE EXCEPTION 'O dono do hotel só pode alterar o estado da reserva';
    END IF;

    RETURN NEW;
  END IF;

  -- O hóspede só pode cancelar a própria reserva.
  IF OLD.user_id = auth.uid() THEN
    IF NEW.status IS DISTINCT FROM 'cancelled'
       OR to_jsonb(NEW) - 'status'
          IS DISTINCT FROM to_jsonb(OLD) - 'status' THEN
      RAISE EXCEPTION 'O hóspede só pode cancelar a própria reserva';
    END IF;

    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Não tem permissão para alterar esta reserva'
    USING ERRCODE = '42501';
END;
$function$;

REVOKE ALL ON FUNCTION public.protect_booking_update_fields()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.protect_booking_update_fields()
TO service_role;

DROP TRIGGER IF EXISTS protect_booking_update_fields_trigger
ON public.bookings;

CREATE TRIGGER protect_booking_update_fields_trigger
BEFORE UPDATE ON public.bookings
FOR EACH ROW
EXECUTE FUNCTION public.protect_booking_update_fields();

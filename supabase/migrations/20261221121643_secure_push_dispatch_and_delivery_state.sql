
CREATE TABLE IF NOT EXISTS public.push_delivery_state (
  notification_id uuid PRIMARY KEY REFERENCES public.notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  claimed_at timestamptz,
  sent_at timestamptz,
  last_error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.push_delivery_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.push_delivery_state FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.push_delivery_state TO service_role;

CREATE OR REPLACE FUNCTION public.claim_push_delivery(p_notification_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_claimed uuid;
BEGIN
  SELECT n.user_id INTO v_user_id
  FROM public.notifications AS n
  WHERE n.id = p_notification_id;

  IF v_user_id IS NULL THEN
    RETURN false;
  END IF;

  INSERT INTO public.push_delivery_state(notification_id, user_id)
  VALUES (p_notification_id, v_user_id)
  ON CONFLICT (notification_id) DO NOTHING;

  UPDATE public.push_delivery_state
  SET claimed_at = now(),
      attempts = attempts + 1,
      updated_at = now(),
      last_error = NULL
  WHERE notification_id = p_notification_id
    AND sent_at IS NULL
    AND (claimed_at IS NULL OR claimed_at < now() - interval '3 minutes')
  RETURNING notification_id INTO v_claimed;

  RETURN v_claimed IS NOT NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_push_delivery(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_push_delivery(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.dispatch_push_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_secret text;
BEGIN
  SELECT s.decrypted_secret
  INTO v_secret
  FROM vault.decrypted_secrets AS s
  WHERE s.name = 'push_dispatch_secret'
  LIMIT 1;

  IF v_secret IS NULL OR v_secret = '' THEN
    RAISE WARNING 'dispatch_push_notification: falta o segredo push_dispatch_secret no Vault';
    RETURN NEW;
  END IF;

  PERFORM net.http_post(
    url := 'https://junhilxlstoqmksyxqhl.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-dispatch-secret', v_secret
    ),
    body := jsonb_build_object('notification_id', NEW.id),
    timeout_milliseconds := 5000
  );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'dispatch_push_notification falhou: %', SQLERRM;
  RETURN NEW;
END;
$function$;

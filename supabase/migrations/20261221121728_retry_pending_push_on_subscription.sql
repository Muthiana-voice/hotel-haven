
CREATE OR REPLACE FUNCTION public.dispatch_pending_push_for_subscriber()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_secret text;
  v_notification_id uuid;
BEGIN
  SELECT s.decrypted_secret INTO v_secret
  FROM vault.decrypted_secrets AS s
  WHERE s.name = 'push_dispatch_secret'
  LIMIT 1;

  IF v_secret IS NULL OR v_secret = '' THEN
    RAISE WARNING 'dispatch_pending_push_for_subscriber: falta o segredo push_dispatch_secret no Vault';
    RETURN NEW;
  END IF;

  FOR v_notification_id IN
    SELECT n.id
    FROM public.notifications AS n
    WHERE n.user_id = NEW.user_id
      AND n.push_sent_at IS NULL
      AND n.created_at >= now() - interval '30 days'
    ORDER BY n.created_at DESC
    LIMIT 50
  LOOP
    PERFORM net.http_post(
      url := 'https://junhilxlstoqmksyxqhl.supabase.co/functions/v1/send-push',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-push-dispatch-secret', v_secret
      ),
      body := jsonb_build_object('notification_id', v_notification_id),
      timeout_milliseconds := 5000
    );
  END LOOP;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'dispatch_pending_push_for_subscriber falhou: %', SQLERRM;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS push_subscription_dispatch_pending ON public.push_subscriptions;
CREATE TRIGGER push_subscription_dispatch_pending
AFTER INSERT ON public.push_subscriptions
FOR EACH ROW
EXECUTE FUNCTION public.dispatch_pending_push_for_subscriber();

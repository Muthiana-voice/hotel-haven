alter table public.notifications add column if not exists push_sent_at timestamptz;

create extension if not exists pg_net with schema extensions;

create or replace function public.dispatch_push_notification()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform net.http_post(
    url := 'https://junhilxlstoqmksyxqhl.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('notification_id', new.id),
    timeout_milliseconds := 5000
  );
  return new;
exception when others then
  -- Uma falha no push nunca pode impedir a criação da notificação nem da reserva.
  raise warning 'dispatch_push_notification falhou: %', sqlerrm;
  return new;
end;
$$;

revoke execute on function public.dispatch_push_notification() from public, anon, authenticated;

drop trigger if exists notifications_dispatch_push on public.notifications;
create trigger notifications_dispatch_push
after insert on public.notifications
for each row execute function public.dispatch_push_notification();
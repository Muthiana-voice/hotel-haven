-- Subscrições de notificações push (Web Push). Só o dono gere as suas subscrições.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists push_subscriptions_own on public.push_subscriptions;
create policy push_subscriptions_own on public.push_subscriptions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

create or replace function public.touch_push_subscription()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists touch_push_subscription_trigger on public.push_subscriptions;
create trigger touch_push_subscription_trigger
  before update on public.push_subscriptions
  for each row execute function public.touch_push_subscription();

-- Quando outra pessoa entra no mesmo navegador, o mesmo endpoint passa para a conta
-- actual, para que as notificações de uma conta nunca cheguem ao dispositivo de outra.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if auth.uid() is null then
    raise exception 'É necessário iniciar sessão' using errcode = '42501';
  end if;
  if nullif(btrim(p_endpoint), '') is null or nullif(btrim(p_p256dh), '') is null or nullif(btrim(p_auth), '') is null
     or char_length(p_endpoint) > 2000 then
    raise exception 'Subscrição inválida';
  end if;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), btrim(p_endpoint), btrim(p_p256dh), btrim(p_auth))
  on conflict (endpoint) do update
    set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth, updated_at = now();
end;
$$;

revoke all on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

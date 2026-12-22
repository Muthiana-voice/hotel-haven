drop function if exists public.issue_phone_code(uuid);
drop function if exists public.mark_phone_code_sent(uuid, boolean);
drop function if exists public.verify_phone_code(text);

create table if not exists public.site_settings (
  key text primary key check (key in ('whatsapp_business_number')),
  value text not null check (value ~ '^\+[0-9]{8,15}$'),
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;
revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;

drop policy if exists site_settings_read on public.site_settings;
create policy site_settings_read on public.site_settings for select to anon, authenticated using (true);

drop policy if exists site_settings_admin_write on public.site_settings;
create policy site_settings_admin_write on public.site_settings
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

create or replace function public.start_whatsapp_verification()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := auth.uid();
  v_business text;
  v_phone text;
  v_status text;
  v_verified timestamptz;
  v_bytes bytea;
  v_code text;
  v_salt text;
begin
  if v_user is null then
    raise exception 'whatsapp_code:not_authenticated';
  end if;

  select value into v_business from public.site_settings where key = 'whatsapp_business_number';
  if v_business is null then
    return jsonb_build_object('status', 'not_configured');
  end if;

  select p.phone, p.account_status, p.phone_verified_at into v_phone, v_status, v_verified
  from public.profiles p where p.id = v_user for update;

  if not found or v_phone is null or v_phone !~ '^\+258[0-9]{9}$' then
    return jsonb_build_object('status', 'no_phone');
  end if;
  if v_status is distinct from 'active' then
    return jsonb_build_object('status', 'account_inactive');
  end if;
  if v_verified is not null then
    return jsonb_build_object('status', 'already_verified');
  end if;

  delete from public.phone_verifications where created_at < now() - interval '7 days';

  if exists (select 1 from public.phone_verifications v where v.user_id = v_user and v.created_at > now() - interval '10 seconds') then
    return jsonb_build_object('status', 'cooldown', 'retry_after', 10);
  end if;
  if (select count(*) from public.phone_verifications v where v.user_id = v_user and v.created_at > now() - interval '1 hour') >= 10
     or (select count(*) from public.phone_verifications v where v.phone = v_phone and v.created_at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('status', 'too_many');
  end if;

  update public.phone_verifications v set consumed_at = now() where v.user_id = v_user and v.consumed_at is null;

  v_bytes := gen_random_bytes(4);
  v_code := lpad((((get_byte(v_bytes, 0)::bigint << 24) | (get_byte(v_bytes, 1)::bigint << 16) | (get_byte(v_bytes, 2)::bigint << 8) | get_byte(v_bytes, 3)::bigint) % 1000000)::text, 6, '0');
  v_salt := encode(gen_random_bytes(16), 'hex');

  insert into public.phone_verifications (user_id, phone, salt, code_hash, send_status, expires_at)
  values (v_user, v_phone, v_salt, encode(digest(v_salt || ':' || v_code, 'sha256'), 'hex'), 'sent', now() + interval '15 minutes');

  return jsonb_build_object('status', 'ok', 'code', v_code, 'business_number', v_business, 'expires_in', 900);
end;
$$;

revoke all on function public.start_whatsapp_verification() from public, anon;
grant execute on function public.start_whatsapp_verification() to authenticated;

create or replace function public.confirm_phone_from_whatsapp(p_from text, p_text text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_from text := '+' || regexp_replace(coalesce(p_from, ''), '\D', '', 'g');
  v_candidates text[];
  v_candidate text;
  v_row record;
  v_any boolean := false;
  v_expired boolean := false;
begin
  if v_from !~ '^\+258[0-9]{9}$' then
    return 'ignored';
  end if;

  v_candidates := array(
    select (m)[1] from regexp_matches(coalesce(p_text, ''), '(?<![0-9])([0-9]{6})(?![0-9])', 'g') as m limit 3
  );

  for v_row in
    select * from public.phone_verifications pv
    where pv.phone = v_from and pv.consumed_at is null and pv.send_status = 'sent'
    order by pv.created_at desc
    limit 3
    for update
  loop
    v_any := true;

    if v_row.expires_at < now() then
      update public.phone_verifications set consumed_at = now() where id = v_row.id;
      v_expired := true;
      continue;
    end if;
    if v_row.attempts >= 5 then
      update public.phone_verifications set consumed_at = now() where id = v_row.id;
      continue;
    end if;

    foreach v_candidate in array v_candidates loop
      if encode(digest(v_row.salt || ':' || v_candidate, 'sha256'), 'hex') = v_row.code_hash then
        if exists (select 1 from public.profiles p where p.id = v_row.user_id and p.phone = v_from and p.account_status = 'active') then
          perform set_config('app.verifying_phone', 'on', true);
          update public.profiles set phone_verified_at = now() where id = v_row.user_id and phone_verified_at is null;
          perform set_config('app.verifying_phone', 'off', true);
          update public.phone_verifications set consumed_at = now() where id = v_row.id;
          return 'verified';
        end if;
      end if;
    end loop;

    update public.phone_verifications
    set attempts = attempts + 1,
        consumed_at = case when attempts + 1 >= 5 then now() else null end
    where id = v_row.id;
  end loop;

  if not v_any then
    return 'no_pending';
  end if;
  if v_expired then
    return 'expired';
  end if;
  return 'wrong_code';
end;
$$;

revoke all on function public.confirm_phone_from_whatsapp(text, text) from public, anon, authenticated;
grant execute on function public.confirm_phone_from_whatsapp(text, text) to service_role;
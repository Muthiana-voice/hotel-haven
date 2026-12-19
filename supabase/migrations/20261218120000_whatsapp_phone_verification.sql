-- Confirmação do WhatsApp por código de 6 dígitos.
-- O código nunca é guardado em claro (só um resumo com sal), vale 10 minutos, admite 5 tentativas
-- e tem limites de pedidos por pessoa e por número. Quem gera o código e o envia é a função
-- "send-whatsapp-code" (service_role); a pessoa só o confirma com verify_phone_code.

alter table public.profiles add column if not exists phone_verified_at timestamptz;

create table if not exists public.phone_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  phone text not null check (phone ~ '^\+258[0-9]{9}$'),
  salt text not null,
  code_hash text not null,
  attempts smallint not null default 0,
  send_status text not null default 'pending' check (send_status in ('pending', 'sent', 'failed')),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists phone_verifications_user_idx on public.phone_verifications (user_id, created_at desc);
create index if not exists phone_verifications_phone_idx on public.phone_verifications (phone, created_at desc);

alter table public.phone_verifications enable row level security;
revoke all on public.phone_verifications from anon, authenticated;
-- Sem políticas de propósito: ninguém lê nem escreve na tabela por fora das funções abaixo.

-- A pessoa não pode marcar o próprio número como confirmado, e mudar o número retira a confirmação.
create or replace function public.protect_phone_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.phone is distinct from old.phone then
    new.phone_verified_at := null;
  end if;

  if new.phone_verified_at is not null
     and new.phone_verified_at is distinct from old.phone_verified_at
     and coalesce(current_setting('app.verifying_phone', true), '') <> 'on'
     and auth.uid() is not null
     and not public.is_super_admin() then
    raise exception 'O WhatsApp só pode ser confirmado com o código enviado';
  end if;

  return new;
end;
$$;

drop trigger if exists protect_phone_verification_trigger on public.profiles;
create trigger protect_phone_verification_trigger
before update on public.profiles
for each row execute procedure public.protect_phone_verification();

revoke all on function public.protect_phone_verification() from public, anon, authenticated;

-- Gera um código para o número que a conta tem no perfil e devolve-o UMA vez, para ser enviado.
-- Só a função de envio (service_role) a pode chamar. Os erros são "whatsapp_code:<motivo>".
create or replace function public.issue_phone_code(p_user uuid)
returns table (verification_id uuid, phone text, code text, expires_at timestamptz)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_phone text;
  v_status text;
  v_verified timestamptz;
  v_bytes bytea;
  v_code text;
  v_salt text;
  v_id uuid := gen_random_uuid();
  v_expires timestamptz := now() + interval '10 minutes';
begin
  select p.phone, p.account_status, p.phone_verified_at
    into v_phone, v_status, v_verified
  from public.profiles p
  where p.id = p_user
  for update;

  if not found or v_phone is null or v_phone !~ '^\+258[0-9]{9}$' then
    raise exception 'whatsapp_code:no_phone';
  end if;
  if v_status is distinct from 'active' then
    raise exception 'whatsapp_code:account_inactive';
  end if;
  if v_verified is not null then
    raise exception 'whatsapp_code:already_verified';
  end if;

  delete from public.phone_verifications where created_at < now() - interval '7 days';

  if exists (
    select 1 from public.phone_verifications v
    where v.user_id = p_user and v.send_status <> 'failed' and v.created_at > now() - interval '60 seconds'
  ) then
    raise exception 'whatsapp_code:cooldown';
  end if;

  if (select count(*) from public.phone_verifications v where v.user_id = p_user and v.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'whatsapp_code:too_many';
  end if;
  if (select count(*) from public.phone_verifications v where v.phone = v_phone and v.created_at > now() - interval '1 hour') >= 3
     or (select count(*) from public.phone_verifications v where v.phone = v_phone and v.created_at > now() - interval '1 day') >= 8 then
    raise exception 'whatsapp_code:too_many';
  end if;

  update public.phone_verifications v set consumed_at = now() where v.user_id = p_user and v.consumed_at is null;

  v_bytes := gen_random_bytes(4);
  v_code := lpad((((get_byte(v_bytes, 0)::bigint << 24) | (get_byte(v_bytes, 1)::bigint << 16) | (get_byte(v_bytes, 2)::bigint << 8) | get_byte(v_bytes, 3)::bigint) % 1000000)::text, 6, '0');
  v_salt := encode(gen_random_bytes(16), 'hex');

  insert into public.phone_verifications (id, user_id, phone, salt, code_hash, expires_at)
  values (v_id, p_user, v_phone, v_salt, encode(digest(v_salt || ':' || v_code, 'sha256'), 'hex'), v_expires);

  return query select v_id, v_phone, v_code, v_expires;
end;
$$;

revoke all on function public.issue_phone_code(uuid) from public, anon, authenticated;
grant execute on function public.issue_phone_code(uuid) to service_role;

-- A função de envio regista se a mensagem seguiu. Um envio falhado deixa de contar para o intervalo de 60 s.
create or replace function public.mark_phone_code_sent(p_id uuid, p_ok boolean)
returns void
language sql
security definer
set search_path = public
as $$
  update public.phone_verifications
  set send_status = case when p_ok then 'sent' else 'failed' end,
      consumed_at = case when p_ok then consumed_at else now() end
  where id = p_id and send_status = 'pending';
$$;

revoke all on function public.mark_phone_code_sent(uuid, boolean) from public, anon, authenticated;
grant execute on function public.mark_phone_code_sent(uuid, boolean) to service_role;

-- A pessoa confirma o código. Devolve sempre um estado (não levanta erro) para que as tentativas
-- falhadas fiquem registadas: verified, wrong_code, expired, too_many_attempts, no_active_code,
-- invalid_format ou already_verified.
create or replace function public.verify_phone_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := auth.uid();
  v_code text := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
  v_profile_phone text;
  v_verified timestamptz;
  v record;
  v_attempts smallint;
begin
  if v_user is null then
    raise exception 'whatsapp_code:not_authenticated';
  end if;

  select p.phone, p.phone_verified_at into v_profile_phone, v_verified
  from public.profiles p where p.id = v_user for update;

  if v_verified is not null then
    return jsonb_build_object('status', 'already_verified');
  end if;
  if length(v_code) <> 6 then
    return jsonb_build_object('status', 'invalid_format');
  end if;

  select * into v
  from public.phone_verifications pv
  where pv.user_id = v_user and pv.consumed_at is null and pv.send_status = 'sent'
  order by pv.created_at desc
  limit 1
  for update;

  if not found then
    return jsonb_build_object('status', 'no_active_code');
  end if;

  if v.phone is distinct from v_profile_phone then
    update public.phone_verifications set consumed_at = now() where id = v.id;
    return jsonb_build_object('status', 'no_active_code');
  end if;

  if v.expires_at < now() then
    update public.phone_verifications set consumed_at = now() where id = v.id;
    return jsonb_build_object('status', 'expired');
  end if;

  if v.attempts >= 5 then
    update public.phone_verifications set consumed_at = now() where id = v.id;
    return jsonb_build_object('status', 'too_many_attempts');
  end if;

  if encode(digest(v.salt || ':' || v_code, 'sha256'), 'hex') = v.code_hash then
    perform set_config('app.verifying_phone', 'on', true);
    update public.profiles set phone_verified_at = now() where id = v_user;
    perform set_config('app.verifying_phone', 'off', true);
    update public.phone_verifications set consumed_at = now() where id = v.id;
    return jsonb_build_object('status', 'verified');
  end if;

  v_attempts := v.attempts + 1;
  update public.phone_verifications
  set attempts = v_attempts,
      consumed_at = case when v_attempts >= 5 then now() else null end
  where id = v.id;

  if v_attempts >= 5 then
    return jsonb_build_object('status', 'too_many_attempts');
  end if;
  return jsonb_build_object('status', 'wrong_code', 'attempts_left', 5 - v_attempts);
end;
$$;

revoke all on function public.verify_phone_code(text) from public, anon;
grant execute on function public.verify_phone_code(text) to authenticated;

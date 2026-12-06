-- Convites de cargo: so o super_admin cria convites; o cargo e aplicado quando o e-mail convidado
-- tem conta confirmada (registo com e-mail confirmado ou Google).
create table if not exists public.role_invites (
  email text primary key check (email = lower(email)),
  role text not null default 'hotel_admin' check (role in ('hotel_admin')),
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz
);

alter table public.role_invites enable row level security;
revoke all on public.role_invites from anon, authenticated;
grant select, insert, update, delete on public.role_invites to authenticated;

drop policy if exists "role_invites_super_admin_all" on public.role_invites;
create policy "role_invites_super_admin_all" on public.role_invites
for all to authenticated
using (public.is_super_admin())
with check (public.is_super_admin());

-- O gatilho de protecao deixa passar a promocao feita por convite (flag local a transacao).
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and coalesce(current_setting('app.role_invite', true), '') <> '1'
     and not public.is_super_admin() then
    raise exception 'Only a super administrator can change account roles';
  end if;
  return new;
end;
$$;

create or replace function public.apply_role_invite(p_user uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_role text;
begin
  select role into v_role from public.role_invites
  where email = lower(p_email) and accepted_at is null;
  if v_role is null then return; end if;
  perform set_config('app.role_invite', '1', true);
  update public.profiles set role = v_role where id = p_user and role = 'cliente';
  update public.role_invites set accepted_at = now() where email = lower(p_email);
  perform set_config('app.role_invite', '', true);
exception when others then
  -- Nunca bloquear o registo ou a confirmacao de e-mail por causa de um convite.
  perform set_config('app.role_invite', '', true);
  raise warning 'apply_role_invite falhou: %', sqlerrm;
end;
$$;
revoke execute on function public.apply_role_invite(uuid, text) from public, anon, authenticated;

-- Registo publico: sempre 'cliente'; convite so se o e-mail ja estiver confirmado (ex.: Google).
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.email,
    'cliente'
  )
  on conflict (id) do nothing;

  if new.email_confirmed_at is not null then
    perform public.apply_role_invite(new.id, new.email);
  end if;
  return new;
end;
$$;

-- Registo por e-mail/senha: o convite aplica-se quando o e-mail for confirmado.
create or replace function public.handle_auth_user_confirmed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.apply_role_invite(new.id, new.email);
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_confirmed on auth.users;
create trigger on_auth_user_email_confirmed
after update of email_confirmed_at on auth.users
for each row
when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
execute procedure public.handle_auth_user_confirmed();

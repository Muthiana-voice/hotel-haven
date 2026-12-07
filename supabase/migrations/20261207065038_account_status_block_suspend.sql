-- Estado da conta: ativa, suspensa ou bloqueada (só o administrador geral altera).

alter table public.profiles add column if not exists account_status text not null default 'active';
alter table public.profiles drop constraint if exists profiles_account_status_check;
alter table public.profiles
  add constraint profiles_account_status_check
  check (account_status in ('active', 'suspended', 'blocked'));

-- O cargo, o estado da conta e o e-mail do perfil só mudam pelo administrador geral
-- (contexto de servidor, com auth.uid() nulo, e o convite de cargo continuam permitidos).
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if auth.uid() is not null and not public.is_super_admin() then
    if new.role is distinct from old.role
       and coalesce(current_setting('app.role_invite', true), '') <> '1' then
      raise exception 'Only a super administrator can change account roles';
    end if;
    if new.account_status is distinct from old.account_status then
      raise exception 'Apenas o administrador geral pode alterar o estado da conta';
    end if;
    if new.email is distinct from old.email then
      raise exception 'O e-mail do perfil não pode ser alterado aqui';
    end if;
  end if;
  return new;
end;
$$;

-- Alterar o estado: suspende/bloqueia/reativa e impede (ou volta a permitir) novos inícios de sessão.
create or replace function public.set_account_status(p_user uuid, p_status text)
returns public.profiles
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_target public.profiles;
begin
  if not public.is_super_admin() then
    raise exception 'Apenas o administrador geral pode alterar o estado das contas' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('active', 'suspended', 'blocked') then
    raise exception 'Estado inválido';
  end if;
  if p_user = auth.uid() then
    raise exception 'Não pode alterar o estado da sua própria conta';
  end if;

  select * into v_target from public.profiles where id = p_user for update;
  if not found then
    raise exception 'Utilizador não encontrado';
  end if;
  if v_target.role = 'super_admin' then
    raise exception 'Não pode suspender nem bloquear outro administrador geral';
  end if;

  update public.profiles set account_status = p_status where id = p_user returning * into v_target;

  update auth.users
     set banned_until = case when p_status = 'active' then null else now() + interval '100 years' end
   where id = p_user;

  return v_target;
end;
$$;

revoke all on function public.set_account_status(uuid, text) from public;
grant execute on function public.set_account_status(uuid, text) to authenticated;

-- Contas suspensas ou bloqueadas não criam reservas (além de não conseguirem entrar).
create or replace function public.block_inactive_booker()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_status text;
begin
  select p.account_status into v_status from public.profiles p where p.id = new.user_id;
  if v_status is not null and v_status <> 'active' then
    raise exception 'A sua conta está suspensa ou bloqueada. Contacte o suporte.';
  end if;
  return new;
end;
$$;

drop trigger if exists block_inactive_booker_trigger on public.bookings;
create trigger block_inactive_booker_trigger
  before insert on public.bookings
  for each row execute function public.block_inactive_booker();

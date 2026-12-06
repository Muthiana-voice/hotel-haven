-- Impede que um utilizador autenticado altere o proprio cargo (escalada para super_admin).
-- Alteracoes feitas pelo backend (service_role / SQL Editor, auth.uid() nulo) continuam permitidas.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_super_admin() then
    raise exception 'Only a super administrator can change account roles';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_role_trigger on public.profiles;
create trigger protect_profile_role_trigger
before update on public.profiles
for each row execute procedure public.protect_profile_role();

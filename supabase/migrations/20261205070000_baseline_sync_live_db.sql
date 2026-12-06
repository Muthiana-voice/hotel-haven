-- Baseline de sincronização (Parte 3)
--
-- O repositório e a base real divergiam: houve correções feitas diretamente na base.
-- Esta migração fecha as diferenças entre o que as migrações anteriores produzem
-- e a base real (verificada a 6 dez 2026). É idempotente e inofensiva se aplicada
-- à base atual (já foi validada numa transação com rollback).
--
-- Ordem de replay (base vazia):
--   20261119090455  tabelas hotels e rooms
--   20261121000100  perfis, reservas, políticas (contém versões inseguras, corrigidas abaixo
--                   e nas migrações seguintes)
--   20261123213003  protect_profile_role
--   20261123213324  role_invites e registo sempre como cliente
--   20261205065649  reservas só por create_booking, políticas de UPDATE
--   20261205070000  ESTA (reconciliação)
--   20261206055358  endurecimento da Parte 2
--
-- Nota: a coluna profiles.updated_at criada por 20261121000100 não existe na base real.
-- Fica como resíduo inofensivo num replay: nenhum código ou gatilho a usa.

-- 1) Restos legados e inseguros de 20261121000100
--    (políticas permissivas combinam-se com OR: tinham de sair)
drop policy if exists "Public can view active hotels" on public.hotels;
drop policy if exists "Public can view rooms of active hotels" on public.rooms;
drop policy if exists bookings_guest_create on public.bookings;
revoke insert on public.bookings from anon, authenticated;

-- 2) Gatilho de criação de perfil com o nome da base real.
--    O gatilho antigo (on_auth_user_created_profile) saía de uma versão
--    da função que aceitava o cargo vindo dos metadados do registo.
drop trigger if exists on_auth_user_created_profile on auth.users;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- 3) Valor por omissão de approved como na base real.
--    Quem não é super_admin nunca consegue criar um hotel aprovado:
--    o gatilho protect_hotel_moderation_fields força approved = false.
alter table public.hotels alter column approved set default true;

-- 4) Política de atualização de hotéis como na base real
drop policy if exists hotels_owner_update on public.hotels;
create policy hotels_owner_update on public.hotels
  for update to authenticated
  using (owner_id = auth.uid() or public.is_super_admin())
  with check (owner_id = auth.uid() or public.is_super_admin());

-- 5) Nome da restrição de datas como na base real (cosmético)
do $$
begin
  if exists (select 1 from pg_constraint
             where conname = 'bookings_dates_valid' and conrelid = 'public.bookings'::regclass)
     and not exists (select 1 from pg_constraint
             where conname = 'bookings_check' and conrelid = 'public.bookings'::regclass) then
    alter table public.bookings rename constraint bookings_dates_valid to bookings_check;
  end if;
end
$$;

-- 6) Permissões de execução como na base real
revoke all on function public.create_booking(uuid, date, date, integer, text, text) from public, anon;
grant execute on function public.create_booking(uuid, date, date, integer, text, text) to authenticated, service_role;

-- 7) RLS ligado em todas as tabelas públicas
alter table public.profiles enable row level security;
alter table public.hotels enable row level security;
alter table public.rooms enable row level security;
alter table public.bookings enable row level security;
alter table public.role_invites enable row level security;

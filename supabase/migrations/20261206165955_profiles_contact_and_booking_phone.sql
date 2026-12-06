-- Parte 6A: contacto obrigatório (nome, apelido, WhatsApp) para reservar

-- 1) Perfis: nome, apelido e WhatsApp (formato internacional de Moçambique)
alter table public.profiles
  add column if not exists first_name text,
  add column if not exists last_name text,
  add column if not exists phone text;

alter table public.profiles drop constraint if exists profiles_phone_format;
alter table public.profiles
  add constraint profiles_phone_format
  check (phone is null or phone ~ '^\+258(8[2-7])[0-9]{7}$');

-- 2) Reservas: guarda o WhatsApp do hóspede para o hotel o contactar
alter table public.bookings add column if not exists guest_phone text;

-- 3) Novo registo: preenche nome, apelido e WhatsApp a partir dos metadados.
--    Nunca falha por causa de um telefone inválido (fica nulo e é pedido depois).
--    Google envia given_name/family_name. O cargo é sempre 'cliente'.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_first text := left(nullif(btrim(coalesce(new.raw_user_meta_data ->> 'first_name', new.raw_user_meta_data ->> 'given_name', '')), ''), 60);
  v_last  text := left(nullif(btrim(coalesce(new.raw_user_meta_data ->> 'last_name', new.raw_user_meta_data ->> 'family_name', '')), ''), 60);
  v_phone text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'phone', '')), '');
  v_full  text;
begin
  if v_phone is not null and v_phone !~ '^\+258(8[2-7])[0-9]{7}$' then
    v_phone := null;
  end if;

  v_full := coalesce(
    nullif(btrim(concat_ws(' ', v_first, v_last)), ''),
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    split_part(new.email, '@', 1)
  );

  insert into public.profiles (id, full_name, first_name, last_name, phone, email, role)
  values (new.id, v_full, v_first, v_last, v_phone, new.email, 'cliente')
  on conflict (id) do nothing;

  if new.email_confirmed_at is not null then
    perform public.apply_role_invite(new.id, new.email);
  end if;

  return new;
end;
$$;

-- 4) create_booking: exige WhatsApp no perfil e guarda-o na reserva
create or replace function public.create_booking(
  p_room_id uuid, p_check_in date, p_check_out date, p_guests integer,
  p_guest_name text, p_guest_email text)
returns public.bookings
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_room public.rooms%rowtype;
  v_booking public.bookings%rowtype;
  v_phone text;
begin
  if auth.uid() is null then
    raise exception 'É necessário iniciar sessão para reservar' using errcode = '42501';
  end if;

  select p.phone into v_phone from public.profiles p where p.id = auth.uid();
  if v_phone is null then
    raise exception 'Complete o seu perfil com o contacto de WhatsApp antes de reservar';
  end if;

  if p_check_in is null or p_check_in < current_date then
    raise exception 'O check-in deve ser hoje ou uma data futura';
  end if;

  if p_check_out is null or p_check_out <= p_check_in then
    raise exception 'O check-out deve ser posterior ao check-in';
  end if;

  if p_guests is null or p_guests < 1 then
    raise exception 'Indique pelo menos um hóspede';
  end if;

  if nullif(btrim(p_guest_name), '') is null
     or nullif(btrim(p_guest_email), '') is null then
    raise exception 'Indique o nome e o e-mail do hóspede';
  end if;

  -- Bloqueia o quarto durante a transação para evitar reservas sobrepostas.
  select r.*
  into v_room
  from public.rooms r
  join public.hotels h on h.id = r.hotel_id
  where r.id = p_room_id
    and h.approved = true
    and h.paused = false
  for update of r;

  if not found then
    raise exception 'Quarto indisponível ou hotel não aprovado';
  end if;

  if p_guests > v_room.capacity then
    raise exception 'O número de hóspedes excede a capacidade do quarto';
  end if;

  if exists (
    select 1
    from public.bookings b
    where b.room_id = p_room_id
      and b.status <> 'cancelled'
      and p_check_in < b.check_out
      and p_check_out > b.check_in
  ) then
    raise exception 'O quarto já está ocupado nas datas selecionadas';
  end if;

  insert into public.bookings (
    hotel_id, room_id, user_id, guest_name, guest_email, guest_phone,
    check_in, check_out, guests, total_amount, status
  )
  values (
    v_room.hotel_id, v_room.id, auth.uid(), btrim(p_guest_name), btrim(p_guest_email), v_phone,
    p_check_in, p_check_out, p_guests,
    (p_check_out - p_check_in) * v_room.price_per_night, 'pending'
  )
  returning * into v_booking;

  return v_booking;
end;
$$;

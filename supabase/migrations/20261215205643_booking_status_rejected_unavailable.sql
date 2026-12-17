-- Novos estados: "rejected" (recusada pelo hotel) e "unavailable" (hotel sem disponibilidade).
-- "cancelled" continua a ser o cancelamento pelo cliente (e o cancelamento de uma reserva já aceite).
alter table public.bookings drop constraint if exists bookings_status_check;
alter table public.bookings
  add constraint bookings_status_check
  check (status = any (array['pending', 'confirmed', 'completed', 'cancelled', 'rejected', 'unavailable']::text[]));

-- Só o gestor do hotel ou o administrador geral decidem; o hóspede só cancela.
create or replace function public.protect_booking_update_fields()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  -- Contexto de servidor (SQL editor / service role)
  if auth.uid() is null then
    return new;
  end if;

  -- O administrador geral pode alterar qualquer coluna.
  if public.is_super_admin() then
    return new;
  end if;

  -- O gestor do hotel só pode alterar o estado, com transições válidas.
  if exists (
    select 1 from public.hotels h
    where h.id = old.hotel_id and h.owner_id = auth.uid()
  ) then
    if to_jsonb(new) - 'status' is distinct from to_jsonb(old) - 'status' then
      raise exception 'O dono do hotel só pode alterar o estado da reserva';
    end if;
    if new.status is distinct from old.status and not (
         (old.status = 'pending'   and new.status in ('confirmed', 'cancelled', 'rejected', 'unavailable'))
      or (old.status = 'confirmed' and new.status in ('completed', 'cancelled', 'unavailable'))
    ) then
      raise exception 'Transição de estado inválida: % para %', old.status, new.status;
    end if;
    return new;
  end if;

  -- O hóspede só pode cancelar a própria reserva, se ainda estiver ativa.
  if old.user_id = auth.uid() then
    if new.status is distinct from 'cancelled'
       or to_jsonb(new) - 'status' is distinct from to_jsonb(old) - 'status' then
      raise exception 'O hóspede só pode cancelar a própria reserva';
    end if;
    if old.status not in ('pending', 'confirmed') then
      raise exception 'Esta reserva já não pode ser cancelada';
    end if;
    return new;
  end if;

  raise exception 'Não tem permissão para alterar esta reserva'
    using errcode = '42501';
end;
$$;

-- Reservas canceladas, recusadas ou sem disponibilidade deixam de ocupar o quarto.
create or replace function public.create_booking(p_room_id uuid, p_check_in date, p_check_out date, p_guests integer, p_guest_name text, p_guest_email text)
returns bookings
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
      and b.status not in ('cancelled', 'rejected', 'unavailable')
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

create or replace function public.get_available_room_ids(p_check_in date, p_check_out date, p_guests integer default 1)
returns table(available_room_id uuid, available_hotel_id uuid)
language sql
stable
security definer
set search_path to 'public'
as $$
  select r.id, r.hotel_id
  from public.rooms r
  join public.hotels h on h.id = r.hotel_id
  where h.approved = true
    and h.paused = false
    and p_check_in is not null
    and p_check_out is not null
    and p_check_out > p_check_in
    and r.capacity >= greatest(coalesce(p_guests, 1), 1)
    and not exists (
      select 1
      from public.bookings b
      where b.room_id = r.id
        and b.status not in ('cancelled', 'rejected', 'unavailable')
        and p_check_in < b.check_out
        and p_check_out > b.check_in
    );
$$;

create or replace function public.get_room_unavailable_ranges(p_room_id uuid)
returns table(check_in date, check_out date)
language sql
stable
security definer
set search_path to 'public'
as $$
  select b.check_in, b.check_out
  from public.bookings b
  join public.rooms r on r.id = b.room_id
  join public.hotels h on h.id = r.hotel_id
  where b.room_id = p_room_id
    and b.status not in ('cancelled', 'rejected', 'unavailable')
    and h.approved = true
    and h.paused = false
  order by b.check_in, b.check_out;
$$;

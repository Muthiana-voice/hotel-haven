-- 1) Ninguém altera o próprio cargo por atualização direta, nem o administrador geral.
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

  if auth.uid() is not null
     and new.role is distinct from old.role
     and old.id = auth.uid()
     and coalesce(current_setting('app.role_invite', true), '') <> '1' then
    raise exception 'Não pode alterar o seu próprio cargo';
  end if;

  return new;
end;
$$;

-- 2) Atribuir (ou convidar) o gestor de um hotel, numa só operação transacional.
create or replace function public.assign_hotel_manager(p_hotel_id uuid, p_user_id uuid default null, p_email text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_hotel public.hotels%rowtype;
  v_target public.profiles%rowtype;
  v_previous uuid;
  v_changed boolean := false;
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Apenas o administrador geral pode atribuir gestores de hotel' using errcode = '42501';
  end if;
  if p_hotel_id is null then
    raise exception 'Indique o hotel';
  end if;
  if (p_user_id is null) = (v_email is null) then
    raise exception 'Indique o utilizador ou o e-mail, mas não os dois';
  end if;

  select * into v_hotel from public.hotels where id = p_hotel_id for update;
  if not found then
    raise exception 'Hotel não encontrado';
  end if;

  if p_user_id is not null then
    select * into v_target from public.profiles where id = p_user_id for update;
    if not found then
      raise exception 'Utilizador não encontrado';
    end if;
  else
    select * into v_target from public.profiles where lower(email) = v_email for update;
    if not found then
      -- Ainda não tem conta: fica convidado e o hotel é associado quando aceitar o convite.
      insert into public.role_invites (email, role, invited_by, hotel_id, accepted_at)
      values (v_email, 'hotel_admin', auth.uid(), p_hotel_id, null)
      on conflict (email) do update
        set role = 'hotel_admin', invited_by = auth.uid(), hotel_id = p_hotel_id,
            accepted_at = null, created_at = now();
      return jsonb_build_object('status', 'invited', 'email', v_email, 'hotel_id', p_hotel_id);
    end if;
  end if;

  if v_target.account_status <> 'active' then
    raise exception 'A conta deste utilizador está suspensa ou bloqueada';
  end if;

  -- Só clientes passam a gestores; administradores gerais e gestores mantêm o cargo.
  if v_target.role = 'cliente' then
    update public.profiles set role = 'hotel_admin' where id = v_target.id;
    v_changed := true;
  end if;

  v_previous := v_hotel.owner_id;
  if v_previous is distinct from v_target.id then
    update public.hotels set owner_id = v_target.id where id = p_hotel_id;
    v_changed := true;
  end if;

  if v_changed then
    insert into public.notifications (user_id, hotel_id, type, title, message)
    values (v_target.id, p_hotel_id, 'manager_assigned', 'Foi nomeado gestor de um hotel',
            'Passou a gerir o hotel ' || v_hotel.name || '.');

    if v_previous is not null and v_previous is distinct from v_target.id then
      insert into public.notifications (user_id, hotel_id, type, title, message)
      values (v_previous, p_hotel_id, 'manager_removed', 'Deixou de gerir um hotel',
              'Já não é o gestor do hotel ' || v_hotel.name || '.');
    end if;
  end if;

  return jsonb_build_object(
    'status', case when v_changed then 'assigned' else 'unchanged' end,
    'user_id', v_target.id,
    'hotel_id', p_hotel_id,
    'previous_owner_id', v_previous
  );
end;
$$;

revoke all on function public.assign_hotel_manager(uuid, uuid, text) from public, anon;
grant execute on function public.assign_hotel_manager(uuid, uuid, text) to authenticated;

-- 3) Ao aceitar o convite, aplica também o hotel indicado nele.
create or replace function public.apply_role_invite(p_user uuid, p_email text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_role text;
  v_hotel uuid;
  v_current text;
  v_applied boolean := false;
  v_hotel_name text;
  v_updated integer;
begin
  select role, hotel_id
  into v_role, v_hotel
  from public.role_invites
  where email = lower(p_email)
    and accepted_at is null;

  if v_role is null then
    return;
  end if;

  select role into v_current from public.profiles where id = p_user;
  if v_current is null then
    return;
  end if;

  perform set_config('app.role_invite', '1', true);

  if v_current = 'cliente' then
    update public.profiles set role = v_role where id = p_user and role = 'cliente';
    get diagnostics v_updated = row_count;
    v_applied := v_updated = 1;
  elsif v_current = v_role then
    v_applied := true;
  end if;

  if v_applied then
    if v_hotel is not null then
      update public.hotels set owner_id = p_user where id = v_hotel returning name into v_hotel_name;
    end if;

    update public.role_invites
    set accepted_at = now()
    where email = lower(p_email)
      and accepted_at is null;

    insert into public.notifications (user_id, hotel_id, type, title, message)
    values (
      p_user, v_hotel, 'manager_assigned', 'Foi nomeado gestor de um hotel',
      case when v_hotel_name is not null then 'Passou a gerir o hotel ' || v_hotel_name || '.'
           else 'A sua conta passou a ter acesso de gestor de hotel.' end
    );
  end if;

  perform set_config('app.role_invite', '', true);
exception
  when others then
    perform set_config('app.role_invite', '', true);
    raise warning 'apply_role_invite falhou: %', sqlerrm;
end;
$$;

-- 4) Notificações das reservas: o hotel é avisado de pedidos novos; o hóspede, das decisões.
create or replace function public.notify_booking_events()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_owner uuid;
  v_name text;
  v_period text := to_char(new.check_in, 'DD/MM/YYYY') || ' a ' || to_char(new.check_out, 'DD/MM/YYYY');
begin
  select owner_id, name into v_owner, v_name from public.hotels where id = new.hotel_id;

  if tg_op = 'INSERT' then
    if v_owner is not null then
      insert into public.notifications (user_id, booking_id, hotel_id, type, title, message)
      values (v_owner, new.id, new.hotel_id, 'booking_created', 'Nova reserva pendente',
              new.guest_name || ' pediu uma reserva em ' || v_name || ' de ' || v_period || '.');
    end if;
  elsif new.status is distinct from old.status then
    if new.status = 'cancelled' and new.user_id is not distinct from auth.uid() then
      -- Cancelamento feito pelo próprio cliente: avisa o hotel.
      if v_owner is not null then
        insert into public.notifications (user_id, booking_id, hotel_id, type, title, message)
        values (v_owner, new.id, new.hotel_id, 'booking_cancelled_by_guest', 'Reserva cancelada pelo cliente',
                new.guest_name || ' cancelou a reserva em ' || v_name || ' de ' || v_period || '.');
      end if;
    elsif new.user_id is not null and new.status in ('confirmed', 'rejected', 'unavailable', 'cancelled') then
      insert into public.notifications (user_id, booking_id, hotel_id, type, title, message)
      values (
        new.user_id, new.id, new.hotel_id, 'booking_' || new.status,
        case new.status
          when 'confirmed' then 'Reserva confirmada'
          when 'rejected' then 'Reserva recusada'
          when 'unavailable' then 'Sem disponibilidade'
          else 'Reserva cancelada pelo hotel'
        end,
        case new.status
          when 'confirmed' then 'O hotel ' || v_name || ' confirmou a sua reserva de ' || v_period || '.'
          when 'rejected' then 'O hotel ' || v_name || ' recusou a sua reserva de ' || v_period || '.'
          when 'unavailable' then 'O hotel ' || v_name || ' não tem disponibilidade para ' || v_period || '.'
          else 'O hotel ' || v_name || ' cancelou a sua reserva de ' || v_period || '.'
        end
      );
    end if;
  end if;

  return new;
exception
  when others then
    -- Uma falha nas notificações nunca pode impedir uma reserva.
    raise warning 'notify_booking_events falhou: %', sqlerrm;
    return new;
end;
$$;

revoke all on function public.notify_booking_events() from public, anon, authenticated;

drop trigger if exists notify_booking_insert_trigger on public.bookings;
create trigger notify_booking_insert_trigger
  after insert on public.bookings
  for each row execute function public.notify_booking_events();

drop trigger if exists notify_booking_status_trigger on public.bookings;
create trigger notify_booking_status_trigger
  after update of status on public.bookings
  for each row
  when (old.status is distinct from new.status)
  execute function public.notify_booking_events();


create or replace function public.assign_hotel_manager(
  p_hotel_id uuid,
  p_user_id uuid default null,
  p_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_hotel public.hotels%rowtype;
  v_target public.profiles%rowtype;
  v_previous uuid;
  v_changed boolean := false;
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Apenas o administrador geral pode atribuir gestores de hotel'
      using errcode = '42501';
  end if;

  if p_hotel_id is null then
    raise exception 'Indique o hotel';
  end if;

  if (p_user_id is null) = (v_email is null) then
    raise exception 'Indique o utilizador ou o e-mail, mas não os dois';
  end if;

  select * into v_hotel
  from public.hotels
  where id = p_hotel_id
  for update;

  if not found then
    raise exception 'Hotel não encontrado';
  end if;

  if p_user_id is not null then
    select * into v_target
    from public.profiles
    where id = p_user_id
    for update;
  else
    select * into v_target
    from public.profiles
    where lower(email) = v_email
    for update;
  end if;

  if not found and v_email is not null then
    insert into public.role_invites (email, role, invited_by, hotel_id, accepted_at)
    values (v_email, 'hotel_admin', auth.uid(), p_hotel_id, null)
    on conflict (email) do update
      set role = 'hotel_admin',
          invited_by = auth.uid(),
          hotel_id = excluded.hotel_id,
          accepted_at = null,
          created_at = now();

    return jsonb_build_object(
      'status', 'invited',
      'email', v_email,
      'hotel_id', p_hotel_id
    );
  elsif not found then
    raise exception 'Utilizador não encontrado';
  end if;

  if v_target.account_status <> 'active' then
    raise exception 'A conta deste utilizador está suspensa ou bloqueada';
  end if;

  if v_target.role not in ('cliente', 'hotel_admin') then
    raise exception 'Uma conta de administrador geral não pode ser atribuída como gestor de hotel';
  end if;

  if v_target.role = 'cliente' then
    perform set_config('app.role_invite', '1', true);
    update public.profiles
       set role = 'hotel_admin'
     where id = v_target.id
       and role = 'cliente';
    v_changed := true;
  end if;

  v_previous := v_hotel.owner_id;
  if v_previous is distinct from v_target.id then
    update public.hotels
       set owner_id = v_target.id
     where id = p_hotel_id;
    v_changed := true;
  end if;

  if v_changed then
    insert into public.notifications (user_id, hotel_id, type, title, message)
    values (
      v_target.id, p_hotel_id, 'manager_assigned',
      'Foi nomeado gestor de um hotel',
      'Passou a gerir o hotel ' || v_hotel.name || '.'
    );

    if v_previous is not null and v_previous is distinct from v_target.id then
      insert into public.notifications (user_id, hotel_id, type, title, message)
      values (
        v_previous, p_hotel_id, 'manager_removed',
        'Deixou de gerir um hotel',
        'Já não é o gestor do hotel ' || v_hotel.name || '.'
      );
    end if;
  end if;

  return jsonb_build_object(
    'status', case when v_changed then 'assigned' else 'unchanged' end,
    'user_id', v_target.id,
    'hotel_id', p_hotel_id,
    'previous_owner_id', v_previous
  );
end;
$function$;

create or replace function public.apply_role_invite(p_user uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_email text;
  v_role text;
  v_hotel uuid;
  v_hotel_name text;
  v_owner uuid;
  v_current text;
  v_applied boolean := false;
  v_updated integer := 0;
begin
  select lower(u.email) into v_email
  from auth.users u
  where u.id = p_user;

  if v_email is null or v_email <> lower(coalesce(p_email, '')) then
    return;
  end if;

  select ri.role, ri.hotel_id
    into v_role, v_hotel
  from public.role_invites ri
  where ri.email = v_email
    and ri.accepted_at is null
  for update;

  if not found or v_role <> 'hotel_admin' then
    return;
  end if;

  if v_hotel is not null then
    select h.owner_id, h.name
      into v_owner, v_hotel_name
    from public.hotels h
    where h.id = v_hotel
    for update;

    if not found or (v_owner is not null and v_owner <> p_user) then
      return;
    end if;
  end if;

  select p.role into v_current
  from public.profiles p
  where p.id = p_user
  for update;

  if not found then
    return;
  end if;

  if v_current = 'cliente' then
    perform set_config('app.role_invite', '1', true);
    update public.profiles
       set role = 'hotel_admin'
     where id = p_user and role = 'cliente';
    get diagnostics v_updated = row_count;
    v_applied := v_updated = 1;
  elsif v_current = 'hotel_admin' then
    v_applied := true;
  else
    return;
  end if;

  if not v_applied then
    return;
  end if;

  if v_hotel is not null then
    update public.hotels
       set owner_id = p_user
     where id = v_hotel
       and (owner_id is null or owner_id = p_user);
    get diagnostics v_updated = row_count;

    if v_updated <> 1 then
      raise exception 'O hotel já está associado a outro gestor';
    end if;
  end if;

  update public.role_invites
     set accepted_at = now()
   where email = v_email and accepted_at is null;

  insert into public.notifications (user_id, hotel_id, type, title, message)
  values (
    p_user, v_hotel, 'manager_assigned',
    'Foi nomeado gestor de um hotel',
    case
      when v_hotel_name is not null then 'Passou a gerir o hotel ' || v_hotel_name || '.'
      else 'A sua conta passou a ter acesso de gestor de hotel.'
    end
  );
end;
$function$;

create index if not exists notifications_booking_id_idx
  on public.notifications (booking_id)
  where booking_id is not null;

create index if not exists notifications_hotel_id_idx
  on public.notifications (hotel_id)
  where hotel_id is not null;

revoke execute on function public.assign_hotel_manager(uuid, uuid, text) from public, anon;
grant execute on function public.assign_hotel_manager(uuid, uuid, text) to authenticated;
revoke execute on function public.apply_role_invite(uuid, text) from public, anon, authenticated;
revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

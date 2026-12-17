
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
  select lower(u.email)
    into v_email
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
      -- Convite antigo não pode substituir um gestor entretanto nomeado.
      return;
    end if;
  end if;

  select p.role
    into v_current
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
      raise warning 'Convite de gestor não aplicado: hotel já atribuído a outro utilizador';
      return;
    end if;
  end if;

  update public.role_invites
     set accepted_at = now()
   where email = v_email
     and accepted_at is null;

  insert into public.notifications (user_id, hotel_id, type, title, message)
  values (
    p_user,
    v_hotel,
    'manager_assigned',
    'Foi nomeado gestor de um hotel',
    case
      when v_hotel_name is not null then 'Passou a gerir o hotel ' || v_hotel_name || '.'
      else 'A sua conta passou a ter acesso de gestor de hotel.'
    end
  );

  perform set_config('app.role_invite', '', true);
exception
  when others then
    perform set_config('app.role_invite', '', true);
    raise warning 'apply_role_invite falhou: %', sqlerrm;
end;
$function$;

create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text
)
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_rows integer;
begin
  if auth.uid() is null then
    raise exception 'É necessário iniciar sessão' using errcode = '42501';
  end if;

  if nullif(btrim(p_endpoint), '') is null
     or nullif(btrim(p_p256dh), '') is null
     or nullif(btrim(p_auth), '') is null
     or char_length(p_endpoint) > 2000 then
    raise exception 'Subscrição inválida';
  end if;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), btrim(p_endpoint), btrim(p_p256dh), btrim(p_auth))
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh,
        auth = excluded.auth,
        updated_at = now()
    where public.push_subscriptions.user_id = auth.uid();

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'Este endpoint já está associado a outra conta' using errcode = '42501';
  end if;
end;
$function$;

revoke execute on function public.block_inactive_booker() from public, anon, authenticated;
revoke execute on function public.protect_hotel_moderation_fields() from public, anon, authenticated;
revoke execute on function public.protect_profile_role() from public, anon, authenticated;
revoke execute on function public.touch_push_subscription() from public, anon, authenticated;
revoke execute on function public.protect_booking_update_fields() from public, anon, authenticated;
revoke execute on function public.notify_booking_events() from public, anon, authenticated;
revoke execute on function public.guard_hero_featured() from public, anon, authenticated;
revoke execute on function public.protect_profile_avatar() from public, anon, authenticated;

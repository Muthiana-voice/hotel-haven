-- Parte 2: endurecimento incremental (idempotente, sem apagar dados)

-- 1) Bucket de imagens: limite de tamanho e tipos aceites no servidor
update storage.buckets
set file_size_limit = 8388608,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'hotel-images';

-- 2) Upload de imagens só para gestores de hotel e super admin
drop policy if exists hotel_images_owner_upload on storage.objects;
create policy hotel_images_owner_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'hotel-images'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.current_profile_role() in ('hotel_admin', 'super_admin')
  );

-- 3) Hotéis: só o super admin altera aprovação, suspensão, nota e proprietário.
--    Contexto de servidor (auth.uid() nulo: SQL editor / service role) é confiável.
create or replace function public.protect_hotel_moderation_fields()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if auth.uid() is not null and not public.is_super_admin() then
    if tg_op = 'INSERT' then
      new.approved := false;
      new.paused := false;
      new.rating := 0;
      new.status := 'active';
    else
      if new.approved is distinct from old.approved
         or new.paused is distinct from old.paused then
        raise exception 'Apenas o administrador geral pode aprovar ou suspender hotéis';
      end if;
      if new.rating is distinct from old.rating
         or new.owner_id is distinct from old.owner_id then
        raise exception 'Apenas o administrador geral pode alterar a nota ou o proprietário do hotel';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- 4) Reservas: estados válidos e transições controladas
alter table public.bookings drop constraint if exists bookings_status_check;
alter table public.bookings
  add constraint bookings_status_check
  check (status in ('pending', 'confirmed', 'completed', 'cancelled'));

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

  -- O dono do hotel só pode alterar o estado, com transições válidas.
  if exists (
    select 1 from public.hotels h
    where h.id = old.hotel_id and h.owner_id = auth.uid()
  ) then
    if to_jsonb(new) - 'status' is distinct from to_jsonb(old) - 'status' then
      raise exception 'O dono do hotel só pode alterar o estado da reserva';
    end if;
    if new.status is distinct from old.status and not (
         (old.status = 'pending'   and new.status in ('confirmed', 'cancelled'))
      or (old.status = 'confirmed' and new.status in ('completed', 'cancelled'))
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

-- 5) Quartos: valores sensatos (NOT VALID: não revalida linhas existentes)
alter table public.rooms drop constraint if exists rooms_capacity_check;
alter table public.rooms add constraint rooms_capacity_check check (capacity >= 1) not valid;
alter table public.rooms drop constraint if exists rooms_price_check;
alter table public.rooms add constraint rooms_price_check check (price_per_night >= 0) not valid;

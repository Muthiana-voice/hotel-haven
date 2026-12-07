-- Pesquisa por datas: quartos de hotéis visíveis, com capacidade suficiente e sem reservas
-- sobrepostas (reservas canceladas não contam). Só devolve ids, nunca dados de hóspedes.
create or replace function public.get_available_room_ids(
  p_check_in date,
  p_check_out date,
  p_guests integer default 1
)
returns table (available_room_id uuid, available_hotel_id uuid)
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
        and b.status <> 'cancelled'
        and p_check_in < b.check_out
        and p_check_out > b.check_in
    );
$$;

revoke all on function public.get_available_room_ids(date, date, integer) from public;
grant execute on function public.get_available_room_ids(date, date, integer) to anon, authenticated;

-- Convites de gestor passam a poder indicar o hotel que o novo gestor vai administrar.
alter table public.role_invites add column if not exists hotel_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'role_invites_hotel_id_fkey') then
    alter table public.role_invites
      add constraint role_invites_hotel_id_fkey
      foreign key (hotel_id) references public.hotels(id) on delete cascade;
  end if;
end $$;

create index if not exists role_invites_hotel_id_idx on public.role_invites (hotel_id);

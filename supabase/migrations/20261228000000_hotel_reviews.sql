create table public.hotel_reviews (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.hotels(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name text,
  rating smallint not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 500),
  created_at timestamptz not null default now(),
  unique (hotel_id, user_id)
);
alter table public.hotel_reviews enable row level security;

create policy reviews_read on public.hotel_reviews for select using (true);
create policy reviews_insert on public.hotel_reviews for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.hotels h
    where h.id = hotel_id and h.approved and not h.paused and h.owner_id is distinct from auth.uid()));
create policy reviews_update on public.hotel_reviews for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.hotels h
    where h.id = hotel_id and h.approved and not h.paused and h.owner_id is distinct from auth.uid()));
create policy reviews_delete on public.hotel_reviews for delete to authenticated
  using (user_id = auth.uid() or public.is_super_admin());

create function public.set_review_author() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.author_name := coalesce((select nullif(trim(first_name), '') from profiles where id = new.user_id), 'Hóspede');
  new.created_at := now();
  return new;
end $$;
create trigger hotel_reviews_author before insert or update on public.hotel_reviews
  for each row execute function public.set_review_author();

create function public.refresh_hotel_rating() returns trigger
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if tg_op = 'DELETE' then hid := old.hotel_id; else hid := new.hotel_id; end if;
  update hotels set rating = coalesce((select round(avg(rating), 1) from hotel_reviews where hotel_id = hid), 0) where id = hid;
  return null;
end $$;
create trigger hotel_reviews_rating after insert or update or delete on public.hotel_reviews
  for each row execute function public.refresh_hotel_rating();

-- A nota continua protegida contra alterações directas; só o cálculo das avaliações (trigger encadeado) a muda.
create or replace function public.protect_hotel_moderation_fields() returns trigger
language plpgsql security definer set search_path = public as $$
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
      if (new.rating is distinct from old.rating and pg_trigger_depth() = 1)
         or new.owner_id is distinct from old.owner_id then
        raise exception 'Apenas o administrador geral pode alterar a nota ou o proprietário do hotel';
      end if;
    end if;
  end if;
  return new;
end $$;

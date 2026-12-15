-- Fotos do cartão de destaque da página inicial: escolhidas pelo super_admin em /admin/geral.
-- (Já aplicada no projeto HOTEL; este ficheiro regista a alteração no repositório.)
alter table public.hotels
  add column if not exists hero_featured boolean not null default false,
  add column if not exists hero_order integer;

create index if not exists hotels_hero_featured_idx on public.hotels (hero_featured) where hero_featured;

-- Só o super_admin pode alterar estas duas colunas, mesmo que o dono do hotel possa editar o resto.
create or replace function public.guard_hero_featured()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if not public.is_super_admin() then
      new.hero_featured := false;
      new.hero_order := null;
    end if;
  elsif (new.hero_featured is distinct from old.hero_featured
      or new.hero_order is distinct from old.hero_order)
     and not public.is_super_admin() then
    new.hero_featured := old.hero_featured;
    new.hero_order := old.hero_order;
  end if;
  return new;
end;
$$;

drop trigger if exists hotels_guard_hero_featured on public.hotels;
create trigger hotels_guard_hero_featured
before insert or update on public.hotels
for each row execute function public.guard_hero_featured();

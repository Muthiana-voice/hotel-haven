-- Foto de perfil: o perfil guarda só o caminho do ficheiro (<id da conta>/<nome>), nunca um endereço
-- externo. As imagens ficam num bucket próprio, onde cada pessoa só mexe na sua pasta.

alter table public.profiles add column if not exists avatar_path text;

alter table public.profiles drop constraint if exists profiles_avatar_path_format;
alter table public.profiles
  add constraint profiles_avatar_path_format
  check (avatar_path is null or avatar_path ~ '^[0-9a-fA-F-]{36}/[A-Za-z0-9._-]{1,80}$');

-- Ninguém (a não ser o administrador geral) pode apontar a sua foto para a pasta de outra conta.
create or replace function public.protect_profile_avatar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.avatar_path is distinct from old.avatar_path
     and new.avatar_path is not null
     and auth.uid() is not null
     and not public.is_super_admin()
     and split_part(new.avatar_path, '/', 1) <> auth.uid()::text then
    raise exception 'A foto de perfil tem de estar na pasta da própria conta';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_avatar_trigger on public.profiles;
create trigger protect_profile_avatar_trigger
before update on public.profiles
for each row execute procedure public.protect_profile_avatar();

-- Bucket público (as fotos aparecem na lista de utilizadores), com limite de 2 MB e só JPG, PNG e WebP.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = true,
    file_size_limit = 2097152,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- Cada pessoa só envia, vê (para poder trocar), altera e apaga ficheiros da sua própria pasta.
drop policy if exists avatars_own_select on storage.objects;
create policy avatars_own_select on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatars_own_insert on storage.objects;
create policy avatars_own_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatars_own_update on storage.objects;
create policy avatars_own_update on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatars_own_delete on storage.objects;
create policy avatars_own_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- Função de gatilho: ninguém precisa de a chamar directamente.
revoke all on function public.protect_profile_avatar() from public, anon, authenticated;

-- Visualizações do site: guarda só a página, a hora e um identificador anónimo de sessão
-- (sem IP nem dados pessoais). Ninguém lê nem escreve na tabela directamente; só as funções abaixo.

create table if not exists public.site_views (
  id bigint generated always as identity primary key,
  session_id text not null check (char_length(session_id) between 8 and 64),
  page_kind text not null check (page_kind in ('home', 'province', 'hotel')),
  page_key text check (page_key is null or char_length(page_key) <= 80),
  created_at timestamptz not null default now()
);

create index if not exists site_views_created_at_idx on public.site_views (created_at desc);
create index if not exists site_views_dedupe_idx on public.site_views (session_id, page_kind, page_key, created_at desc);

alter table public.site_views enable row level security;
revoke all on public.site_views from anon, authenticated;
-- Sem políticas de propósito: com a segurança por linhas activa, ninguém acede à tabela por fora das funções.

-- Regista uma visita. Não conta administradores com sessão iniciada, repete no máximo uma vez
-- por página e por sessão a cada 30 minutos e limita cada sessão a 120 visitas por hora.
create or replace function public.record_site_view(p_session text, p_kind text, p_key text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text := nullif(left(coalesce(p_key, ''), 80), '');
begin
  if p_kind is null or p_kind not in ('home', 'province', 'hotel') then return; end if;
  if p_session is null or char_length(p_session) not between 8 and 64 then return; end if;

  if auth.uid() is not null and public.current_profile_role() in ('super_admin', 'hotel_admin') then
    return;
  end if;

  if exists (
    select 1 from public.site_views
    where session_id = p_session and page_kind = p_kind and page_key is not distinct from v_key
      and created_at > now() - interval '30 minutes'
  ) then
    return;
  end if;

  if (select count(*) from public.site_views where session_id = p_session and created_at > now() - interval '1 hour') >= 120 then
    return;
  end if;

  insert into public.site_views (session_id, page_kind, page_key) values (p_session, p_kind, v_key);
end;
$$;

revoke all on function public.record_site_view(text, text, text) from public;
grant execute on function public.record_site_view(text, text, text) to anon, authenticated;

-- Totais para o painel: só o administrador geral os pode pedir.
-- "Hoje" conta desde as 00:00 em Maputo; 7 e 30 dias são os últimos dias corridos.
create or replace function public.site_view_totals()
returns table (today bigint, last_7_days bigint, last_30_days bigint, all_time bigint)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_start_of_day timestamptz := date_trunc('day', now() at time zone 'Africa/Maputo') at time zone 'Africa/Maputo';
begin
  if not public.is_super_admin() then
    raise exception 'Apenas o administrador geral pode ver as visualizações';
  end if;

  return query
  select
    count(*) filter (where created_at >= v_start_of_day),
    count(*) filter (where created_at >= now() - interval '7 days'),
    count(*) filter (where created_at >= now() - interval '30 days'),
    count(*)
  from public.site_views;
end;
$$;

revoke all on function public.site_view_totals() from public;
grant execute on function public.site_view_totals() to authenticated;

-- O Supabase dá por defeito permissão de execução a anónimos; só quem regista visitas a precisa.
revoke execute on function public.site_view_totals() from anon;

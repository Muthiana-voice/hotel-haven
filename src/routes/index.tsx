import { useEffect, useMemo, useRef, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Building2, Heart, List, Map as MapIcon, ShieldCheck, SlidersHorizontal, Wallet, Banknote } from 'lucide-react';
import { z } from 'zod';
import { zodValidator } from '@tanstack/zod-adapter';
import { toast } from 'sonner';
import { SearchBar } from '@/components/SearchBar';
import { HotelCard } from '@/components/HotelCard';
import { HotelsMapView } from '@/components/HotelsMapView';
import { ImagePlaceholder } from '@/components/ImagePlaceholder';
import { DestinationTiles } from '@/components/DestinationTiles';
import { FiltersSheet, DEFAULT_FILTERS, countActiveFilters, type Filters } from '@/components/FiltersSheet';
import { RouteError, friendlyErrorMessage } from '@/components/RouteError';
import { hotelsQuery } from '@/lib/hotels';
import { availableRoomsQuery, formatDatePt, validStay } from '@/lib/availability';
import { NEARBY_KM, getAvailableRoomPrices, hasAmenity, isBeach, matchesPriceRange, normalizeText, toHotelView } from '@/lib/hotel-utils';
import { formatMZN } from '@/lib/format';
import { useFavorites } from '@/lib/favorites';
import { getCurrentLocation } from '@/lib/route';
import { cn } from '@/lib/utils';
import { MOZAMBIQUE_PROVINCES, nearestProvince } from '@/lib/provinces';

const searchSchema = z.object({
  city: z.string().optional(),
  checkin: z.string().optional(),
  checkout: z.string().optional(),
  guests: z.coerce.number().int().min(1).optional(),
  maxPrice: z.coerce.number().int().min(500).max(100000).optional(),
});

type Sort = 'relevance' | 'price' | 'rating' | 'near';

const SORTS: { id: Sort; label: string }[] = [
  { id: 'relevance', label: 'Relevantes' },
  { id: 'price', label: 'Menor preço' },
  { id: 'rating', label: 'Melhor nota' },
  { id: 'near', label: 'Mais perto' },
];

const chip = (active: boolean, tone: 'primary' | 'success' | 'rose' = 'primary') =>
  cn(
    'inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition',
    active
      ? tone === 'success'
        ? 'border-success bg-success-soft text-success-ink'
        : tone === 'rose'
          ? 'border-rose-300 bg-rose-50 text-rose-700'
          : 'border-primary bg-primary text-primary-foreground shadow-soft'
      : 'bg-card text-foreground hover:bg-muted',
  );

export const Route = createFileRoute('/')({
  validateSearch: zodValidator(searchSchema),
  // A página nunca deve ficar presa se o servidor não conseguir falar com o Supabase.
  // Tentamos pré-carregar os hotéis; se falhar, a página abre na mesma e o
  // navegador volta a tentar (ver useQuery em Home).
  loader: async ({ context }) => {
    try {
      await context.queryClient.ensureQueryData(hotelsQuery());
    } catch (e) {
      console.error('[hotels] pré-carregamento falhou no servidor:', e);
    }
  },
  head: () => ({
    meta: [
      { title: 'LUV CONECT — O mundo mais perto de si' },
      { name: 'description', content: 'Encontre, compare e reserve hotéis em Moçambique. Reserve em segundos e pague no hotel.' },
      { property: 'og:title', content: 'LUV CONECT — O mundo mais perto de si' },
      { property: 'og:description', content: 'Encontre, compare e reserve hotéis em Moçambique, com preços em MZN.' },
    ],
  }),
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
  notFoundComponent: () => <p className='p-8'>Nada encontrado.</p>,
  component: Home,
});

function Home() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { data, isPending, isError, error: loadError, refetch, isFetching } = useQuery(hotelsQuery());
  const favorites = useFavorites();

  // Datas válidas na pesquisa: mostra só hotéis com pelo menos um quarto livre nesse período.
  const stay = validStay(search.checkin, search.checkout);
  const availability = useQuery({ ...availableRoomsQuery(stay?.checkIn ?? '', stay?.checkOut ?? '', search.guests ?? 1), enabled: !!stay });

  const [userPos, setUserPos] = useState<[number, number] | null>(null);
  const [userAccuracy, setUserAccuracy] = useState<number | null>(null);
  const [city, setCity] = useState<string | undefined>(search.city);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<Sort>('relevance');
  const [view, setView] = useState<'list' | 'map'>('list');
  const [mapFocus, setMapFocus] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [provinceNotice, setProvinceNotice] = useState('Para mostrar os hotéis perto de si');
  const manualProvinceRef = useRef(false);

  const patch = (change: Partial<Filters>) => setFilters((current) => ({ ...current, ...change }));

  // A província fica guardada no browser. Só na primeira visita pedimos localização;
  // a selecção manual passa sempre a ter prioridade sobre a sugestão automática.
  useEffect(() => {
    let cancelled = false;
    const storageKey = 'luvconect:province-selection';
    const save = (province: string, source: 'manual' | 'auto' | 'fallback') => {
      try { window.localStorage.setItem(storageKey, JSON.stringify({ province, source })); } catch { /* armazenamento opcional */ }
    };
    const fallback = () => {
      if (cancelled || manualProvinceRef.current) return;
      setFilters((current) => ({ ...current, province: '' }));
      setProvinceNotice('Localização indisponível. A mostrar Todo o país.');
      save('Todo o país', 'fallback');
    };

    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const saved = JSON.parse(raw) as { province?: string; source?: string };
        const valid = saved.province === 'Todo o país' || MOZAMBIQUE_PROVINCES.includes(saved.province as (typeof MOZAMBIQUE_PROVINCES)[number]);
        if (valid) {
          manualProvinceRef.current = saved.source === 'manual';
          setFilters((current) => ({ ...current, province: saved.province === 'Todo o país' ? '' : saved.province! }));
          setProvinceNotice(saved.source === 'auto' && saved.province !== 'Todo o país' ? `Mostrando hotéis em ${saved.province}. Alterar` : '');
          return;
        }
      }
    } catch { /* modo privado ou valor inválido: tentar localização sem bloquear */ }

    if (!navigator.geolocation) { fallback(); return; }
    navigator.geolocation.getCurrentPosition((position) => {
      if (cancelled || manualProvinceRef.current) return;
      const coords: [number, number] = [position.coords.latitude, position.coords.longitude];
      const nearest = nearestProvince(coords);
      setUserPos(coords);
      setUserAccuracy(position.coords.accuracy || null);
      setFilters((current) => ({ ...current, province: nearest }));
      setProvinceNotice(`Mostrando hotéis em ${nearest}. Alterar`);
      save(nearest, 'auto');
    }, fallback, { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 });
    return () => { cancelled = true; };
  }, []);

  // A pesquisa digitada (URL) continua a filtrar por cidade, independentemente da província.
  useEffect(() => {
    if (search.city !== undefined) setCity(search.city);
  }, [search.city]);

  const views = useMemo(() => (data ?? []).map((h) => toHotelView(h, userPos)), [data, userPos]);
  const provinces = useMemo(
    () => Array.from(new Set(views.map((h) => h.province).filter((p): p is string => !!p))).sort((a, b) => a.localeCompare(b, 'pt')),
    [views],
  );
  const heroPhotos = useMemo(() => views.filter((h) => !!h.image_url).slice(0, 3), [views]);

  const visible = useMemo(() => {
    // Com datas seleccionadas, preço e filtro usam os mesmos quartos que a consulta confirmou livres.
    const list = views.map((hotel) => {
      const prices = availability.data
        ? getAvailableRoomPrices(hotel.roomPrices, availability.data.roomIds)
        : hotel.prices;
      return {
        ...hotel,
        prices,
        minPrice: prices.length > 0 ? (prices[0] ?? null) : null,
      };
    }).filter((h) => {
      if (city && !normalizeText(h.city + ' ' + (h.province ?? '')).includes(normalizeText(city))) return false;
      if (filters.province && h.province !== filters.province) return false;
      if (!matchesPriceRange(h.prices, filters.minPrice, filters.maxPrice)) return false;
      if (search.maxPrice && !matchesPriceRange(h.prices, 0, search.maxPrice)) return false;
      if (filters.minRating && h.rating < filters.minRating) return false;
      if (filters.maxDistance && (h.distanceKm == null || h.distanceKm > filters.maxDistance)) return false;
      if (filters.payOnly && !h.payAtHotel) return false;
      if (filters.beachOnly && !isBeach(h)) return false;
      if (filters.nearby && (h.distanceKm == null || h.distanceKm > NEARBY_KM)) return false;
      if (filters.favoritesOnly && !favorites.includes(h.id)) return false;
      if (filters.amenities.length > 0 && !filters.amenities.every((id) => hasAmenity(h, id))) return false;
      if (availability.data && !availability.data.hotelIds.includes(h.id)) return false;
      return true;
    });
    const byNumber = (get: (h: (typeof views)[number]) => number | null, dir: 1 | -1) => (a: (typeof views)[number], b: (typeof views)[number]) => {
      const x = get(a); const y = get(b);
      if (x === null && y === null) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      return (x - y) * dir;
    };
    if (sort === 'price') list.sort(byNumber((h) => h.minPrice, 1));
    else if (sort === 'rating' || sort === 'relevance') list.sort(byNumber((h) => h.rating, -1));
    else if (sort === 'near') list.sort(byNumber((h) => h.distanceKm, 1));
    return list;
  }, [views, city, filters, sort, favorites, availability.data, search.maxPrice]);

  const activeCount = countActiveFilters(filters);
  const priceFilterActive = !!search.maxPrice || filters.minPrice > 0 || filters.maxPrice > 0;
  const priceSummary = [
    search.maxPrice ? 'Até ' + formatMZN(search.maxPrice) : '',
    filters.minPrice > 0 && filters.maxPrice > 0
      ? formatMZN(filters.minPrice) + ' a ' + formatMZN(filters.maxPrice)
      : filters.minPrice > 0
        ? 'Desde ' + formatMZN(filters.minPrice)
        : filters.maxPrice > 0 ? 'Até ' + formatMZN(filters.maxPrice) : '',
  ].filter(Boolean).join(' · ');
  const filtersActive = activeCount > 0 || !!city || !!search.maxPrice;

  function chooseProvince(value: string) {
    manualProvinceRef.current = true;
    const next = value === 'Todo o país' ? '' : value;
    setFilters((current) => ({ ...current, province: next }));
    setProvinceNotice('');
    try { window.localStorage.setItem('luvconect:province-selection', JSON.stringify({ province: value, source: 'manual' })); } catch { /* armazenamento opcional */ }
  }

  function changeFilters(next: Filters) {
    if (next.province !== filters.province) {
      manualProvinceRef.current = true;
      const value = next.province || 'Todo o país';
      setProvinceNotice('');
      try { window.localStorage.setItem('luvconect:province-selection', JSON.stringify({ province: value, source: 'manual' })); } catch { /* armazenamento opcional */ }
    }
    setFilters(next);
  }

  function resetAll() {
    setCity(undefined);
    chooseProvince('Todo o país');
    setFilters(DEFAULT_FILTERS);
    setSort('relevance');
    setMessage('A mostrar todos os hotéis.');
    void navigate({ to: '/', search: (current) => ({ ...current, city: undefined, maxPrice: undefined }) });
  }

  function pickCity(name: string) {
    setCity((current) => (current && normalizeText(current) === normalizeText(name) ? undefined : name));
    setTimeout(() => document.getElementById('hoteis')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  async function toggleNearby() {
    if (filters.nearby) { patch({ nearby: false }); return; }
    try {
      const current = await getCurrentLocation();
      const pos = current.position;
      setUserPos(pos);
      setUserAccuracy(current.accuracy);
      if (!current.accuracy) {
        toast.warning('Localização encontrada, mas o dispositivo não indicou a margem de precisão.');
      } else if (current.accuracy > 300) {
        toast.warning('A precisão indicada é de ±' + Math.round(current.accuracy) + ' m. Active o GPS para melhorar a leitura.');
      }
      setCity(undefined);
      cityTouched.current = true;
      patch({ nearby: true });
      setSort('near');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível obter a sua localização.');
    }
  }

  function showOnMap(id: string) {
    setMapFocus(id);
    setView('map');
  }

  const loaded = !isPending && !isError;

  return (
    <main className='pb-28 md:pb-12'>
      <section className='mx-auto w-full max-w-[1440px] px-4 pt-5 md:px-8' aria-label='Escolha da província'>
        <div className='flex flex-col gap-2 rounded-2xl border bg-card p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between'>
          <div className='min-w-0'>
            <label htmlFor='province-select' className='block text-sm font-extrabold'>Explore hotéis por província</label>
            <p className='mt-0.5 text-xs text-muted-foreground' aria-live='polite'>
              {provinceNotice.startsWith('Mostrando hotéis em ') ? <>{provinceNotice.replace('. Alterar', '. ')}<button type='button' className='font-bold text-primary underline underline-offset-2' onClick={() => document.getElementById('province-select')?.focus()}>Alterar</button></> : provinceNotice || 'Escolha uma província ou explore todo o país.'}
            </p>
          </div>
          <select id='province-select' value={filters.province || 'Todo o país'} onChange={(event) => chooseProvince(event.target.value)} className='h-12 w-full rounded-xl border bg-background px-3 text-sm font-semibold text-foreground shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 sm:max-w-xs'>
            <option value='Todo o país'>Todo o país</option>
            {MOZAMBIQUE_PROVINCES.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
      </section>
      {/* Topo: título à esquerda, colagem de fotos reais à direita. A pesquisa "flutua" por baixo. */}
      <section className='relative isolate overflow-hidden bg-hero px-4 pb-20 pt-8 md:px-6 md:pb-24 md:pt-12'>
        <div aria-hidden='true' className='pointer-events-none absolute -right-24 top-0 size-80 rounded-full bg-primary/10 blur-3xl' />
        <div aria-hidden='true' className='pointer-events-none absolute -bottom-32 left-1/3 size-96 rounded-full bg-violet/10 blur-3xl' />
        <div className='relative mx-auto grid max-w-[1440px] gap-7 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:gap-12'>
          <div className='max-w-2xl py-2 sm:py-5'>
            <span className='inline-flex items-center gap-2 rounded-full border border-primary/15 bg-card/85 px-3.5 py-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-primary shadow-soft'>
              LUV CONECT <span className='h-1 w-1 rounded-full bg-violet' /> Moçambique
            </span>
            <h1 className='mt-5 max-w-2xl font-display text-[2.55rem] font-extrabold leading-[1.04] tracking-[-0.045em] text-foreground sm:text-5xl lg:text-[3.7rem]'>
              A sua próxima estadia começa <span className='text-primary'>aqui.</span>
            </h1>
            <p className='mt-4 max-w-xl text-sm leading-7 text-muted-foreground sm:text-base'>
              Encontre hotéis, compare quartos e escolha onde ficar. Pesquise com confiança e faça a reserva directamente na plataforma.
            </p>
            <div className='mt-6 flex flex-wrap gap-2.5'>
              <span className='inline-flex h-10 items-center gap-2 rounded-full border border-success/15 bg-success-soft px-4 text-xs font-bold text-success-ink'>
                <Banknote className='size-4' />Pague no hotel
              </span>
              <span className='inline-flex h-10 items-center gap-2 rounded-full border bg-card/80 px-4 text-xs font-bold text-foreground shadow-sm'>
                <Wallet className='size-4 text-primary' />Preços em MZN
              </span>
              <span className='inline-flex h-10 items-center gap-2 rounded-full border bg-card/80 px-4 text-xs font-bold text-foreground shadow-sm'>
                <ShieldCheck className='size-4 text-violet' />Hotéis aprovados
              </span>
            </div>
          </div>

          <div className='relative mx-auto grid w-full max-w-2xl grid-cols-[1.12fr_0.88fr] gap-3 lg:max-w-none' aria-label='Fotografias de alojamentos disponíveis'>
            <div className='relative row-span-2 min-h-[235px] overflow-hidden rounded-[1.75rem] border border-white/70 bg-secondary shadow-lift sm:min-h-[340px] lg:min-h-[440px]'>
              {heroPhotos[0]?.image_url ? (
                <ImagePlaceholder src={heroPhotos[0].image_url} alt='Alojamento em destaque em Moçambique' width={900} eager className='absolute inset-0 size-full' />
              ) : (
                <div className='absolute inset-0 bg-gradient-to-br from-primary/35 via-secondary to-violet/25' />
              )}
              <div className='absolute inset-0 bg-gradient-to-t from-[#111C3B]/75 via-transparent to-transparent' />
              <div className='absolute inset-x-0 bottom-0 p-4 text-white sm:p-5'>
                <span className='text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/75'>Descubra Moçambique</span>
                <p className='mt-1 font-display text-lg font-extrabold sm:text-2xl'>Encontre o seu lugar.</p>
              </div>
            </div>
            <div className='relative min-h-[110px] overflow-hidden rounded-[1.5rem] border border-white/70 bg-secondary shadow-soft sm:min-h-[160px] lg:min-h-[210px]'>
              {heroPhotos[1]?.image_url ? <ImagePlaceholder src={heroPhotos[1].image_url} alt='Hotel disponível para reserva' width={560} className='absolute inset-0 size-full' /> : <div className='absolute inset-0 bg-gradient-to-br from-violet/20 to-primary/25' />}
              <div className='absolute inset-0 bg-gradient-to-t from-[#111C3B]/45 to-transparent' />
            </div>
            <div className='relative min-h-[110px] overflow-hidden rounded-[1.5rem] border border-white/70 bg-secondary shadow-soft sm:min-h-[160px] lg:min-h-[210px]'>
              {heroPhotos[2]?.image_url ? <ImagePlaceholder src={heroPhotos[2].image_url} alt='Quarto de hotel disponível' width={560} className='absolute inset-0 size-full' /> : <div className='absolute inset-0 bg-gradient-to-br from-success/20 to-primary/25' />}
              <div className='absolute inset-0 bg-gradient-to-t from-[#111C3B]/45 to-transparent' />
            </div>
            <span className='absolute -bottom-3 right-3 rounded-full border border-white/70 bg-card px-3.5 py-2 text-[11px] font-extrabold text-primary shadow-lift sm:right-5 sm:text-xs'>Reservas simples · Sem complicações</span>
          </div>
        </div>
      </section>

      <div className='relative z-10 mx-auto -mt-12 max-w-5xl px-4 md:-mt-14 md:px-6'>
        <SearchBar initial={search} />
      </div>

      <div className='mx-auto mt-10 max-w-[1440px] space-y-10 px-4 md:px-8'>
        {loaded && <DestinationTiles hotels={views} active={city} onPick={pickCity} />}

        <section id='hoteis' className='scroll-mt-20 space-y-5'>
          {/* Filtros rápidos em fila; os restantes ficam na gaveta. */}
          <div className='-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0'>
            <button type='button' className={chip(filters.nearby)} aria-pressed={filters.nearby} onClick={() => void toggleNearby()}>Perto de si</button>
            <button type='button' className={chip(filters.payOnly, 'success')} aria-pressed={filters.payOnly} onClick={() => patch({ payOnly: !filters.payOnly })}>Pagar no hotel</button>
            <button type='button' className={chip(filters.beachOnly)} aria-pressed={filters.beachOnly} onClick={() => patch({ beachOnly: !filters.beachOnly })}>Praia</button>
            <button type='button' className={chip(priceFilterActive)} aria-pressed={priceFilterActive} onClick={() => setFiltersOpen(true)}>Preço{priceFilterActive ? ' · ' + priceSummary : ''}</button>
            <button type='button' className={chip(filters.favoritesOnly, 'rose')} aria-pressed={filters.favoritesOnly} onClick={() => patch({ favoritesOnly: !filters.favoritesOnly })}>
              <Heart className={cn('size-4', filters.favoritesOnly && 'fill-rose-500 text-rose-500')} />Favoritos{favorites.length > 0 ? ' (' + favorites.length + ')' : ''}
            </button>
            <button type='button' className={cn(chip(activeCount > 0), 'ml-auto')} onClick={() => setFiltersOpen(true)}>
              <SlidersHorizontal className='size-4' />Filtros{activeCount > 0 ? ' (' + activeCount + ')' : ''}
            </button>
          </div>

          {loaded && (
            <div className='flex flex-wrap items-end justify-between gap-3'>
              <div className='min-w-0'>
                <h2 className='font-display text-xl font-extrabold tracking-tight md:text-2xl'>{city ? 'Hotéis em ' + city : 'Todos os hotéis'}</h2>
                <p className='mt-0.5 text-sm text-muted-foreground' aria-live='polite'>
                  <span className='font-semibold text-foreground'>{visible.length} resultado(s)</span>
                  {stay && availability.isPending ? ' · A verificar disponibilidade…' : ''}
                  {stay && availability.data ? ' · Com vaga de ' + formatDatePt(stay.checkIn) + ' a ' + formatDatePt(stay.checkOut) : ''}
                  {stay && availability.isError ? ' · Não foi possível verificar a disponibilidade; a mostrar todos.' : ''}
                  {message ? ' · ' + message : ''}
                </p>
                {filtersActive && <button type='button' onClick={resetAll} className='mt-1 text-sm font-semibold text-primary underline'>Limpar filtros</button>}
              </div>
              <div className='flex max-w-full flex-wrap items-center justify-end gap-2'>
                <div role='group' aria-label='Modo de visualização' className='flex shrink-0 gap-1 rounded-full border bg-card p-1 shadow-soft'>
                  <button type='button' aria-pressed={view === 'list'} onClick={() => setView('list')} className={cn('inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition', view === 'list' ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground')}>
                    <List className='size-4' />Lista
                  </button>
                  <button type='button' aria-pressed={view === 'map'} onClick={() => setView('map')} className={cn('inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition', view === 'map' ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground')}>
                    <MapIcon className='size-4' />Mapa
                  </button>
                </div>
                <div role='group' aria-label='Ordenar' className='flex max-w-full gap-1 overflow-x-auto rounded-full border bg-card p-1 shadow-soft'>
                  {SORTS.map((s) => (
                    <button
                      key={s.id}
                      type='button'
                      aria-pressed={sort === s.id}
                      disabled={s.id === 'near' && !userPos}
                      title={s.id === 'near' && !userPos ? 'Toque em "Perto de si" para ativar a localização' : undefined}
                      onClick={() => setSort(s.id)}
                      className={cn(
                        'h-9 shrink-0 rounded-full px-3.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40',
                        sort === s.id ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {isPending ? (
            <div role='status' aria-live='polite' className='grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4'>
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className='h-72 animate-pulse rounded-3xl border bg-muted/50' />
              ))}
              <span className='sr-only'>A carregar hotéis…</span>
            </div>
          ) : isError ? (
            <div role='alert' className='grid place-items-center gap-3 rounded-3xl border border-dashed py-16 text-center'>
              <Building2 className='size-10 text-muted-foreground' />
              <p className='max-w-md text-muted-foreground'>{friendlyErrorMessage(loadError)}</p>
              <button
                type='button'
                disabled={isFetching}
                onClick={() => void refetch()}
                className='inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground disabled:opacity-60'
              >
                {isFetching ? 'A tentar…' : 'Tentar novamente'}
              </button>
            </div>
          ) : view === 'map' ? (
            <HotelsMapView hotels={visible} focusId={mapFocus} userPos={userPos} userAccuracy={userAccuracy} className='h-[calc(100dvh-12rem)] min-h-[480px]' />
          ) : visible.length === 0 ? (
            <div className='grid place-items-center gap-3 rounded-3xl border border-dashed py-20 text-center text-muted-foreground'>
              <Building2 className='size-10' />
              <p>Nenhum hotel encontrado com estes filtros.</p>
              <button type='button' onClick={resetAll} className='text-sm font-semibold text-primary underline'>Ver todos os hotéis</button>
            </div>
          ) : (
            <div className='grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4'>
              {visible.map((h) => <HotelCard key={h.id} hotel={h} search={search} onShowMap={showOnMap} />)}
            </div>
          )}
        </section>
      </div>

      <FiltersSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        filters={filters}
        onChange={changeFilters}
        provinces={provinces}
        hasPosition={!!userPos}
        resultCount={visible.length}
      />
    </main>
  );
}

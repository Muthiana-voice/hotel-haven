import { useEffect, useMemo, useRef, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Building2, ChevronLeft, ChevronRight, Compass, Heart, List, Map as MapIcon, MapPin, ShieldCheck, SlidersHorizontal, Wallet, Banknote } from 'lucide-react';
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
import { provinceSlug } from '@/lib/province-page';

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
        ? 'border-[var(--luv-ocean)] bg-[#EAF3F1] text-[var(--luv-ocean-deep)]'
        : tone === 'rose'
          ? 'border-[#F2D2C7] bg-[#FFF0EA] text-[#9B4D39]'
          : 'border-[var(--luv-ocean)] bg-[var(--luv-ocean)] text-white shadow-soft'
      : 'border-[var(--luv-line)] bg-white text-[var(--luv-ink)] hover:bg-[#F7F8F4]',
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
  const [heroSlide, setHeroSlide] = useState(0);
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
  const heroPhoto = heroPhotos[heroSlide]?.image_url ?? heroPhotos[0]?.image_url;

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setTimeout(() => setHeroSlide((current) => (current + 1) % 2), 7000);
    return () => window.clearTimeout(timer);
  }, [heroSlide]);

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
    // Escolher uma província leva à página própria dessa província. "Todo o país" fica aqui.
    if (next) void navigate({ to: '/provincia/$slug', params: { slug: provinceSlug(next) } });
  }

  function changeFilters(next: Filters) {
    if (next.province !== filters.province) {
      manualProvinceRef.current = true;
      const value = next.province || 'Todo o país';
      setProvinceNotice('');
      try { window.localStorage.setItem('luvconect:province-selection', JSON.stringify({ province: value, source: 'manual' })); } catch { /* armazenamento opcional */ }
      if (next.province) { void navigate({ to: '/provincia/$slug', params: { slug: provinceSlug(next.province) } }); return; }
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
    <main className='luv-home pb-28 md:pb-12'>
      <section className='mx-auto w-full max-w-[1440px] px-4 pt-4 md:px-8' aria-label='Destino e localização'>
        <div className='flex flex-col gap-3 rounded-2xl border border-[var(--luv-line)] bg-white/90 p-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-5'>
          <div className='flex min-w-0 items-center gap-3'>
            <span className='grid size-10 shrink-0 place-items-center rounded-full bg-[#EAF3F1] text-[var(--luv-ocean)]'><MapPin className='luv-icon' /></span>
            <div className='min-w-0'>
              <label htmlFor='province-select' className='block text-sm font-extrabold text-[var(--luv-ink)]'>Onde pretende ficar?</label>
              <p className='truncate text-xs text-[var(--luv-muted)]' aria-live='polite'>
                {provinceNotice.startsWith('Mostrando hotéis em ') ? provinceNotice.replace('. Alterar', '') : provinceNotice || 'Escolha uma província ou explore todo o país.'}
              </p>
            </div>
          </div>
          <div className='flex flex-col gap-2 sm:flex-row sm:items-center'>
            <select id='province-select' value={filters.province || 'Todo o país'} onChange={(event) => chooseProvince(event.target.value)} className='luv-field w-full sm:min-w-56'>
              <option value='Todo o país'>Todo o país</option>
              {MOZAMBIQUE_PROVINCES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <button type='button' onClick={() => void toggleNearby()} className='luv-button-secondary w-full sm:w-auto'>
              <Compass className='luv-icon' /> Perto de mim
            </button>
          </div>
        </div>
      </section>
      <section className='px-4 pb-2 pt-5 md:px-8 md:pt-7' aria-label='Destaques LUV CONECT'>
        <div className='relative mx-auto min-h-[390px] max-w-[1440px] overflow-hidden rounded-[2rem] bg-[var(--luv-ocean-deep)] shadow-[0_24px_60px_-28px_rgba(8,75,84,0.55)] sm:min-h-[440px]'>
          {heroPhoto ? (
            <ImagePlaceholder src={heroPhoto} alt={heroSlide === 0 ? 'Alojamento em destaque em Moçambique' : 'Hotel e serviços de alojamento disponíveis'} width={1600} eager className='absolute inset-0 size-full object-cover' />
          ) : (
            <div className='absolute inset-0 bg-gradient-to-br from-[#0B6570] via-[#0C5961] to-[#193C40]' />
          )}
          <div className='absolute inset-0 bg-gradient-to-r from-[#082F35]/95 via-[#082F35]/75 to-[#082F35]/15' />
          <div className='relative flex min-h-[390px] flex-col justify-between p-6 text-white sm:min-h-[440px] sm:p-10 lg:p-14'>
            <div className='max-w-2xl'>
              <span className='inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/90 backdrop-blur-sm'>
                LUV CONECT <span className='size-1 rounded-full bg-[var(--luv-coral)]' /> O mundo mais perto de si
              </span>
              {heroSlide === 0 ? (
                <>
                  <h1 className='mt-6 max-w-xl font-display text-4xl font-extrabold leading-[1.04] tracking-[-0.04em] sm:text-5xl lg:text-6xl'>
                    Descubra Moçambique. <span className='text-[#FFC0A9]'>Fique onde importa.</span>
                  </h1>
                  <p className='mt-4 max-w-lg text-sm leading-6 text-white/85 sm:text-base'>
                    Encontre e reserve o seu próximo alojamento num só lugar.
                  </p>
                </>
              ) : (
                <>
                  <h1 className='mt-6 max-w-xl font-display text-4xl font-extrabold leading-[1.04] tracking-[-0.04em] sm:text-5xl lg:text-6xl'>
                    Tudo para uma estadia <span className='text-[#FFC0A9]'>sem complicações.</span>
                  </h1>
                  <p className='mt-4 max-w-lg text-sm leading-6 text-white/85 sm:text-base'>
                    Compare hotéis e quartos, consulte preços e escolha como reservar.
                  </p>
                </>
              )}
              <div className='mt-7 flex flex-wrap items-center gap-2.5'>
                <a href='#hoteis' className='inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-extrabold text-[var(--luv-ocean-deep)] shadow-lg transition hover:-translate-y-0.5 hover:bg-[#FFF4EE]'>
                  Explorar hotéis <ChevronRight className='luv-icon' />
                </a>
                <span className='inline-flex h-10 items-center rounded-full border border-white/20 bg-white/10 px-3.5 text-xs font-bold text-white/95 backdrop-blur-sm'>
                  <Banknote className='mr-1.5 size-4' /> Pague no hotel
                </span>
                <span className='inline-flex h-10 items-center rounded-full border border-white/20 bg-white/10 px-3.5 text-xs font-bold text-white/95 backdrop-blur-sm'>
                  <Wallet className='mr-1.5 size-4' /> Preços em MZN
                </span>
                {heroSlide === 1 && (
                  <span className='inline-flex h-10 items-center rounded-full border border-white/20 bg-white/10 px-3.5 text-xs font-bold text-white/95 backdrop-blur-sm'>
                    <ShieldCheck className='mr-1.5 size-4' /> Hotéis aprovados
                  </span>
                )}
              </div>
            </div>
            <div className='mt-8 flex items-center justify-between'>
              <div className='flex items-center gap-2' aria-label='Navegação dos destaques'>
                {[0, 1].map((slide) => (
                  <button key={slide} type='button' aria-label={'Ver slide ' + (slide + 1)} aria-pressed={heroSlide === slide} onClick={() => setHeroSlide(slide)} className={cn('h-2.5 rounded-full transition-all', heroSlide === slide ? 'w-9 bg-white' : 'w-2.5 bg-white/45 hover:bg-white/75')} />
                ))}
                <span className='ml-2 text-xs font-semibold text-white/75'>{heroSlide + 1} / 2</span>
              </div>
              <div className='flex gap-2'>
                <button type='button' aria-label='Slide anterior' onClick={() => setHeroSlide((current) => (current + 1) % 2)} className='grid size-10 place-items-center rounded-full border border-white/35 bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20'>
                  <ChevronLeft className='luv-icon' />
                </button>
                <button type='button' aria-label='Slide seguinte' onClick={() => setHeroSlide((current) => (current + 1) % 2)} className='grid size-10 place-items-center rounded-full border border-white/35 bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20'>
                  <ChevronRight className='luv-icon' />
                </button>
              </div>
            </div>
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
              <Heart className={cn('luv-icon', filters.favoritesOnly && 'fill-rose-500 text-rose-500')} />Favoritos{favorites.length > 0 ? ' (' + favorites.length + ')' : ''}
            </button>
            <button type='button' className={cn(chip(activeCount > 0), 'ml-auto')} onClick={() => setFiltersOpen(true)}>
              <SlidersHorizontal className='luv-icon' />Filtros{activeCount > 0 ? ' (' + activeCount + ')' : ''}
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
                  <button type='button' aria-pressed={view === 'list'} onClick={() => setView('list')} className={cn('inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition', view === 'list' ? 'bg-[var(--luv-ocean)] text-white' : 'text-muted-foreground hover:text-foreground')}>
                    <List className='luv-icon' />Lista
                  </button>
                  <button type='button' aria-pressed={view === 'map'} onClick={() => setView('map')} className={cn('inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition', view === 'map' ? 'bg-[var(--luv-ocean)] text-white' : 'text-muted-foreground hover:text-foreground')}>
                    <MapIcon className='luv-icon' />Mapa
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
                        sort === s.id ? 'bg-[var(--luv-ocean)] text-white' : 'text-muted-foreground hover:text-foreground',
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

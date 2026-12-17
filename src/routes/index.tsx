import { useEffect, useMemo, useRef, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Building2, ChevronLeft, ChevronRight, Heart, List, Map as MapIcon, ShieldCheck, SlidersHorizontal, Wallet, Banknote } from 'lucide-react';
import { z } from 'zod';
import { zodValidator } from '@tanstack/zod-adapter';
import { toast } from 'sonner';
import { SearchBar } from '@/components/SearchBar';
import { HotelCard } from '@/components/HotelCard';
import { HotelsMapView } from '@/components/HotelsMapView';
import { ImagePlaceholder } from '@/components/ImagePlaceholder';
import { FiltersSheet, DEFAULT_FILTERS, countActiveFilters, type Filters } from '@/components/FiltersSheet';
import { RouteError, friendlyErrorMessage } from '@/components/RouteError';
import { hotelsQuery } from '@/lib/hotels';
import { availableRoomsQuery, formatDatePt, validStay } from '@/lib/availability';
import { NEARBY_KM, getAvailableRoomPrices, hasAmenity, isBeach, matchesPriceRange, normalizeText, toHotelView } from '@/lib/hotel-utils';
import { formatMZN } from '@/lib/format';
import { useFavorites } from '@/lib/favorites';
import { getCurrentLocation } from '@/lib/route';
import { cn } from '@/lib/utils';
import { nearestProvince } from '@/lib/provinces';
import { provinceSlug } from '@/lib/province-page';
import { buildHeroSlides, type HeroBadge } from '@/lib/hero-slides';
import { readProvinceSelection, saveProvinceSelection } from '@/lib/province-preference';

const searchSchema = z.object({
  city: z.string().optional(),
  checkin: z.string().optional(),
  checkout: z.string().optional(),
  guests: z.coerce.number().int().min(1).optional(),
  minPrice: z.coerce.number().int().min(1).max(100000).optional(),
  maxPrice: z.coerce.number().int().min(500).max(100000).optional(),
});

type Sort = 'relevance' | 'price' | 'rating' | 'near';

const SORTS: { id: Sort; label: string }[] = [
  { id: 'relevance', label: 'Relevantes' },
  { id: 'price', label: 'Menor preço' },
  { id: 'rating', label: 'Melhor nota' },
  { id: 'near', label: 'Mais perto' },
];

const BADGE: Record<HeroBadge, { label: string; Icon: typeof Banknote }> = {
  pay: { label: 'Pague no hotel', Icon: Banknote },
  price: { label: 'Preços em MZN', Icon: Wallet },
  approved: { label: 'Hotéis aprovados', Icon: ShieldCheck },
};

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
  const manualProvinceRef = useRef(false);

  const patch = (change: Partial<Filters>) => setFilters((current) => ({ ...current, ...change }));

  // A província vem da localização do dispositivo: ao entrar, o navegador pede autorização
  // e o site escolhe sozinho a província mais próxima. Só uma escolha manual (feita no perfil)
  // tem prioridade sobre a localização. Se a pessoa recusar, o site mostra todo o país.
  useEffect(() => {
    let cancelled = false;
    const saved = readProvinceSelection();
    if (saved?.source === 'manual') {
      manualProvinceRef.current = true;
      setFilters((current) => ({ ...current, province: saved.province }));
      return;
    }
    // Última província detectada: aparece logo, enquanto a posição actual é confirmada.
    if (saved?.province) setFilters((current) => ({ ...current, province: saved.province }));
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (cancelled || manualProvinceRef.current) return;
        const coords: [number, number] = [position.coords.latitude, position.coords.longitude];
        const nearest = nearestProvince(coords);
        setUserPos(coords);
        setUserAccuracy(position.coords.accuracy || null);
        setFilters((current) => ({ ...current, province: nearest }));
        saveProvinceSelection({ province: nearest, source: 'auto' });
      },
      () => { /* sem autorização ou sem sinal: mantém o que já está a mostrar */ },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
    );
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
  // Fotos do topo: as escolhidas em "Fotos de destaque" (área de administração), pela ordem definida;
  // se forem menos de 5, completam-se com fotos de outros hotéis.
  const heroSlides = useMemo(() => {
    const rows = data ?? [];
    const featured = rows
      .filter((h) => h.hero_featured && h.image_url)
      .sort((x, y) => (x.hero_order ?? 999) - (y.hero_order ?? 999))
      .map((h) => h.image_url as string);
    const others = rows.filter((h) => !h.hero_featured && h.image_url).map((h) => h.image_url as string);
    return buildHeroSlides(featured, others);
  }, [data]);
  const touchStartX = useRef<number | null>(null);
  const goHero = (delta: number) => setHeroSlide((current) => (current + delta + heroSlides.length) % heroSlides.length);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setTimeout(() => setHeroSlide((current) => (current + 1) % heroSlides.length), 4500);
    return () => window.clearTimeout(timer);
  }, [heroSlide, heroSlides.length]);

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
      // Quem escreve um destino procura nesse sítio, mesmo que seja de outra província.
      if (filters.province && !city && h.province !== filters.province) return false;
      if (!matchesPriceRange(h.prices, filters.minPrice, filters.maxPrice)) return false;
      if (search.maxPrice && !matchesPriceRange(h.prices, 0, search.maxPrice)) return false;
      if (search.minPrice && !matchesPriceRange(h.prices, search.minPrice, 0)) return false;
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
  }, [views, city, filters, sort, favorites, availability.data, search.maxPrice, search.minPrice]);

  const activeCount = countActiveFilters(filters);
  const priceFilterActive = !!search.maxPrice || !!search.minPrice || filters.minPrice > 0 || filters.maxPrice > 0;
  const priceSummary = [
    search.maxPrice ? 'Até ' + formatMZN(search.maxPrice) : '',
    search.minPrice ? 'Desde ' + formatMZN(search.minPrice) : '',
    filters.minPrice > 0 && filters.maxPrice > 0
      ? formatMZN(filters.minPrice) + ' a ' + formatMZN(filters.maxPrice)
      : filters.minPrice > 0
        ? 'Desde ' + formatMZN(filters.minPrice)
        : filters.maxPrice > 0 ? 'Até ' + formatMZN(filters.maxPrice) : '',
  ].filter(Boolean).join(' · ');
  const filtersActive = activeCount > 0 || !!city || !!search.maxPrice || !!search.minPrice;

  // Mudar a província na gaveta de filtros leva à página dessa província.
  function changeFilters(next: Filters) {
    if (next.province !== filters.province && next.province) {
      saveProvinceSelection({ province: next.province, source: 'manual' });
      void navigate({ to: '/provincia/$slug', params: { slug: provinceSlug(next.province) } });
      return;
    }
    setFilters(next);
  }

  function resetAll() {
    setCity(undefined);
    setFilters(DEFAULT_FILTERS);
    setSort('relevance');
    setMessage('A mostrar todos os hotéis.');
    void navigate({ to: '/', search: (current) => ({ ...current, city: undefined, minPrice: undefined, maxPrice: undefined }) });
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
    <main className='luv-home luv-home-page pb-28 md:pb-12'>
      <section className='px-4 pb-2 pt-3 md:px-8 md:pt-7' aria-label='Destaques LUV CONECT'>
        <div
          className='relative mx-auto min-h-[250px] max-w-[1440px] overflow-hidden rounded-[1.5rem] bg-[var(--luv-ocean-deep)] shadow-[0_24px_60px_-28px_rgba(8,75,84,0.55)] sm:min-h-[400px] sm:rounded-[2rem]'
          onTouchStart={(event) => { touchStartX.current = event.touches[0]?.clientX ?? null; }}
          onTouchEnd={(event) => {
            const start = touchStartX.current;
            touchStartX.current = null;
            const end = event.changedTouches[0]?.clientX;
            if (start == null || end == null || Math.abs(end - start) < 40) return;
            goHero(end < start ? 1 : -1);
          }}
        >
          <div className='absolute inset-0 bg-gradient-to-br from-[#0B6570] via-[#0C5961] to-[#193C40]' />
          {heroSlides.map((slide, index) => slide.image && (
            <ImagePlaceholder
              key={slide.id}
              src={slide.image}
              alt=''
              width={1200}
              eager={index === 0}
              className={cn('absolute inset-0 size-full object-cover transition-all duration-700 ease-out motion-reduce:transition-none', index === heroSlide ? 'scale-105 opacity-100' : 'scale-100 opacity-0')}
            />
          ))}
          <div className='absolute inset-0 bg-gradient-to-r from-[#082F35]/95 via-[#082F35]/70 to-[#082F35]/15' />
          <div className='relative flex min-h-[250px] flex-col justify-between p-5 pb-10 text-white sm:min-h-[400px] sm:p-10 sm:pb-12 lg:p-14 lg:pb-14'>
            {heroSlides.map((slide, index) => index === heroSlide && (
              <div key={slide.id} className='max-w-2xl animate-in fade-in slide-in-from-bottom-3 duration-500 motion-reduce:animate-none'>
                <span className='hidden items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/90 backdrop-blur-sm sm:inline-flex'>
                  LUV CONECT <span className='size-1 rounded-full bg-[var(--luv-coral)]' /> O mundo mais perto de si
                </span>
                <h1 className='max-w-xl font-display text-[1.7rem] font-extrabold leading-[1.08] tracking-[-0.03em] sm:mt-6 sm:text-5xl lg:text-6xl'>
                  {slide.title} <span className='text-[#FFC0A9]'>{slide.accent}</span>
                </h1>
                <p className='mt-2 max-w-lg text-sm leading-5 text-white/85 sm:mt-4 sm:text-base sm:leading-6'>{slide.text}</p>
                <div className='mt-4 flex flex-wrap items-center gap-2 sm:mt-7 sm:gap-2.5'>
                  <a href='#hoteis' className='inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-sm font-extrabold text-[var(--luv-ocean-deep)] shadow-lg transition hover:-translate-y-0.5 hover:bg-[#FFF4EE] sm:h-12 sm:gap-2 sm:px-5'>
                    Explorar hotéis <ChevronRight className='luv-icon' />
                  </a>
                  <span className='hidden h-10 items-center rounded-full border border-white/20 bg-white/10 px-3.5 text-xs font-bold text-white/95 backdrop-blur-sm sm:inline-flex'>
                    {(() => { const { Icon, label } = BADGE[slide.badge]; return <><Icon className='mr-1.5 size-4' />{label}</>; })()}
                  </span>
                </div>
              </div>
            ))}
            <div className='absolute inset-x-5 bottom-3 flex items-center justify-between sm:inset-x-10 sm:bottom-5 lg:inset-x-14'>
              <div className='flex items-center gap-1.5' aria-label='Navegação dos destaques'>
                {heroSlides.map((slide, index) => (
                  <button key={slide.id} type='button' aria-label={'Ver slide ' + (index + 1)} aria-pressed={heroSlide === index} onClick={() => setHeroSlide(index)} className={cn('h-2 rounded-full transition-all duration-300', heroSlide === index ? 'w-7 bg-white' : 'w-2 bg-white/45 hover:bg-white/75')} />
                ))}
              </div>
              <div className='hidden gap-2 sm:flex'>
                <button type='button' aria-label='Slide anterior' onClick={() => goHero(-1)} className='grid size-10 place-items-center rounded-full border border-white/35 bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20'>
                  <ChevronLeft className='luv-icon' />
                </button>
                <button type='button' aria-label='Slide seguinte' onClick={() => goHero(1)} className='grid size-10 place-items-center rounded-full border border-white/35 bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20'>
                  <ChevronRight className='luv-icon' />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className='luv-search-wrap relative z-10 mx-auto -mt-6 max-w-5xl px-4 md:-mt-14 md:px-6'>
        <SearchBar initial={search} />
      </div>

      <div className='luv-results-wrap mx-auto mt-10 max-w-[1440px] space-y-10 px-4 md:px-8'>
        <section id='hoteis' className='luv-results-section scroll-mt-20 space-y-5'>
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
                <h2 className='font-display text-xl font-extrabold tracking-tight md:text-2xl'>{city ? 'Hotéis em ' + city : filters.province ? 'Hotéis em ' + filters.province : 'Todos os hotéis'}</h2>
                <p className='mt-0.5 text-sm text-muted-foreground' aria-live='polite'>
                  <span className='font-semibold text-foreground'>{visible.length} resultado(s)</span>
                  {stay && availability.isPending ? ' · A verificar disponibilidade…' : ''}
                  {stay && availability.data ? ' · Com vaga de ' + formatDatePt(stay.checkIn) + ' a ' + formatDatePt(stay.checkOut) : ''}
                  {stay && availability.isError ? ' · Não foi possível verificar a disponibilidade; a mostrar todos.' : ''}
                  {message ? ' · ' + message : ''}
                </p>
                {filtersActive && <button type='button' onClick={resetAll} className='mt-1 text-sm font-semibold text-primary underline'>Limpar filtros</button>}
                {filters.province && !city && <button type='button' onClick={() => void navigate({ to: '/provincia/$slug', params: { slug: provinceSlug(filters.province) } })} className='mt-1 block text-sm font-semibold text-primary underline'>Abrir a página de {filters.province}</button>}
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

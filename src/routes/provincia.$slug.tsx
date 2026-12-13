import { useEffect, useMemo, useState } from 'react';
import { Link, createFileRoute, notFound, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Building2, ChevronLeft, Compass, Info, List, Map as MapIcon, MapPin, Scale } from 'lucide-react';
import { z } from 'zod';
import { zodValidator } from '@tanstack/zod-adapter';
import { toast } from 'sonner';
import { HotelCard } from '@/components/HotelCard';
import { HotelsMapView } from '@/components/HotelsMapView';
import { RouteError, friendlyErrorMessage } from '@/components/RouteError';
import { hotelsQuery } from '@/lib/hotels';
import { formatMZN } from '@/lib/format';
import { formatKm, formatRating, joinAddress, toHotelView, type HotelView } from '@/lib/hotel-utils';
import { MOZAMBIQUE_PROVINCES } from '@/lib/provinces';
import {
  PROVINCE_TABS,
  PROVINCE_TAB_IDS,
  hotelsForTab,
  hotelsInProvince,
  parsePriceInput,
  provinceFromSlug,
  provinceSlug,
  type ProvinceTab,
} from '@/lib/province-page';
import { getCurrentLocation } from '@/lib/route';
import { readProvinceSelection, saveProvinceSelection } from '@/lib/province-preference';
import { cn } from '@/lib/utils';

const searchSchema = z.object({ tab: z.enum(PROVINCE_TAB_IDS).optional() });

const MAX_COMPARE_HOTELS = 3;

export const Route = createFileRoute('/provincia/$slug')({
  validateSearch: zodValidator(searchSchema),
  loader: async ({ params, context }) => {
    const province = provinceFromSlug(params.slug);
    if (!province) throw notFound();
    // A página abre mesmo que o servidor não consiga falar com o Supabase; o browser tenta de novo.
    try {
      await context.queryClient.ensureQueryData(hotelsQuery());
    } catch (e) {
      console.error('[provincia] pré-carregamento falhou no servidor:', e);
    }
    return { province };
  },
  head: ({ loaderData }) => {
    const name = loaderData?.province ?? 'Moçambique';
    return {
      meta: [
        { title: 'Hotéis em ' + name + ' — LUV CONECT' },
        { name: 'description', content: 'Veja hotéis em ' + name + ', compare preços em MZN e reserve com pagamento no hotel.' },
      ],
    };
  },
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
  notFoundComponent: ProvinceNotFound,
  component: ProvincePage,
});

function ProvinceNotFound() {
  return (
    <main className='mx-auto grid max-w-xl place-items-center gap-4 px-4 py-24 text-center'>
      <MapPin className='size-10 text-muted-foreground' />
      <h1 className='font-display text-2xl font-extrabold'>Província não encontrada</h1>
      <p className='text-muted-foreground'>Este endereço não corresponde a nenhuma província de Moçambique.</p>
      <Link to='/' search={{}} className='luv-button-primary'>Ver todo o país</Link>
    </main>
  );
}

const chip = (active: boolean) =>
  cn(
    'inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition',
    active
      ? 'border-[var(--luv-ocean)] bg-[var(--luv-ocean)] text-white shadow-soft'
      : 'border-[var(--luv-line)] bg-white text-[var(--luv-ink)] hover:bg-[#F7F8F4]',
  );

const PRICE_PRESETS: { label: string; min: number; max: number }[] = [
  { label: 'Até 3.000', min: 0, max: 3000 },
  { label: '3.000 a 8.000', min: 3000, max: 8000 },
  { label: 'Mais de 8.000', min: 8000, max: 0 },
];

function ProvincePage() {
  const { slug } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const province = provinceFromSlug(slug);
  const tab: ProvinceTab = search.tab ?? 'hoteis';

  const { data, isPending, isError, error: loadError, refetch, isFetching } = useQuery(hotelsQuery());
  const [userPos, setUserPos] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);
  const [minText, setMinText] = useState('');
  const [maxText, setMaxText] = useState('');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [mapFocus, setMapFocus] = useState<string | null>(null);

  // Abrir a página de uma província guarda essa escolha, a não ser que seja a que a localização
  // já detectou (assim a detecção automática continua a funcionar nas visitas seguintes).
  useEffect(() => {
    if (!province) return;
    const saved = readProvinceSelection();
    if (saved?.source === 'auto' && saved.province === province) return;
    saveProvinceSelection({ province, source: 'manual' });
  }, [province]);

  // Trocar de província limpa o que era específico da anterior.
  useEffect(() => {
    setCompareIds([]);
    setMinText('');
    setMaxText('');
    setMapFocus(null);
    setView('list');
  }, [province]);

  const minPrice = parsePriceInput(minText);
  const maxPrice = parsePriceInput(maxText);
  const invalidRange = minPrice > 0 && maxPrice > 0 && minPrice > maxPrice;

  // Só hotéis desta província: o filtro é aplicado aqui, antes de qualquer aba.
  const provinceHotels = useMemo<HotelView[]>(() => {
    if (!province) return [];
    return hotelsInProvince((data ?? []).map((h) => toHotelView(h, userPos)), province);
  }, [data, province, userPos]);

  const visible = useMemo(
    () => (invalidRange ? [] : hotelsForTab(provinceHotels, tab, { minPrice, maxPrice })),
    [provinceHotels, tab, minPrice, maxPrice, invalidRange],
  );

  if (!province) return <ProvinceNotFound />;

  function goToTab(next: ProvinceTab) {
    void navigate({ to: '/provincia/$slug', params: { slug }, search: { tab: next }, replace: true });
  }

  function changeProvince(value: string) {
    if (value === 'Todo o país') {
      saveProvinceSelection({ province: '', source: 'manual' });
      void navigate({ to: '/', search: {} });
      return;
    }
    void navigate({ to: '/provincia/$slug', params: { slug: provinceSlug(value) } });
  }

  async function locateMe() {
    setLocating(true);
    try {
      const current = await getCurrentLocation();
      setUserPos(current.position);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível obter a sua localização.');
    } finally {
      setLocating(false);
    }
  }

  // O mapa fica dentro da província: só mostra os hotéis desta página, nunca os do resto do país.
  function showOnMap(id: string) {
    setMapFocus(id);
    setView('map');
  }

  function toggleCompare(id: string) {
    setCompareIds((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= MAX_COMPARE_HOTELS) {
        toast.error('Pode comparar até ' + MAX_COMPARE_HOTELS + ' hotéis.');
        return current;
      }
      return [...current, id];
    });
  }

  const loaded = !isPending && !isError;
  const compared = compareIds
    .map((id) => provinceHotels.find((hotel) => hotel.id === id))
    .filter((hotel): hotel is HotelView => !!hotel);

  return (
    <main className='mx-auto max-w-[1440px] space-y-6 px-4 pb-28 pt-5 md:px-8 md:pb-12'>
      <header className='space-y-4'>
        <Link to='/' search={{}} className='inline-flex items-center gap-1 text-sm font-semibold text-[var(--luv-muted)] hover:text-[var(--luv-ink)]'>
          <ChevronLeft className='luv-icon' /> Todo o país
        </Link>
        <div className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'>
          <div className='min-w-0'>
            <h1 className='font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl'>{province}</h1>
            <p className='mt-1 text-sm text-[var(--luv-muted)]' aria-live='polite'>
              {loaded ? provinceHotels.length + ' alojamento(s) nesta província' : 'A carregar alojamentos…'}
            </p>
          </div>
          <div className='sm:w-64'>
            <label htmlFor='province-switch' className='sr-only'>Mudar de província</label>
            <select id='province-switch' value={province} onChange={(event) => changeProvince(event.target.value)} className='luv-field w-full'>
              <option value='Todo o país'>Todo o país</option>
              {MOZAMBIQUE_PROVINCES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
        </div>
      </header>

      <nav aria-label={'Secções de ' + province} className='-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0'>
        {PROVINCE_TABS.map((item) => (
          <button key={item.id} type='button' aria-pressed={tab === item.id} onClick={() => goToTab(item.id)} className={chip(tab === item.id)}>
            {item.id === 'perto' && <Compass className='luv-icon' />}
            {item.id === 'comparar' && <Scale className='luv-icon' />}
            {item.label}
          </button>
        ))}
      </nav>

      {tab === 'perto' && (
        <section className='luv-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between' aria-label='Perto de mim'>
          <p className='text-sm text-[var(--luv-muted)]'>
            {userPos ? 'Hotéis desta província ordenados do mais perto para o mais longe.' : 'Active a localização para ver a distância até cada hotel desta província.'}
          </p>
          <button type='button' onClick={() => void locateMe()} disabled={locating} className='luv-button-secondary w-full sm:w-auto'>
            <Compass className='luv-icon' /> {locating ? 'A localizar…' : userPos ? 'Atualizar localização' : 'Usar a minha localização'}
          </button>
        </section>
      )}

      {tab === 'pagar' && (
        <p className='luv-card p-4 text-sm text-[var(--luv-muted)]'>Hotéis de {province} onde pode reservar e pagar diretamente no hotel.</p>
      )}

      {tab === 'precos' && (
        <section className='luv-card space-y-4 p-4' aria-label='Filtrar por preço'>
          <div className='grid gap-3 sm:grid-cols-2'>
            <div>
              <label htmlFor='preco-min' className='block text-sm font-extrabold'>Preço mínimo por noite (MZN)</label>
              <input id='preco-min' inputMode='numeric' placeholder='Sem mínimo' value={minText} onChange={(event) => setMinText(event.target.value)} className='luv-field mt-1.5 w-full' />
            </div>
            <div>
              <label htmlFor='preco-max' className='block text-sm font-extrabold'>Preço máximo por noite (MZN)</label>
              <input id='preco-max' inputMode='numeric' placeholder='Sem máximo' value={maxText} onChange={(event) => setMaxText(event.target.value)} className='luv-field mt-1.5 w-full' />
            </div>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            {PRICE_PRESETS.map((preset) => {
              const active = minPrice === preset.min && maxPrice === preset.max;
              return (
                <button key={preset.label} type='button' aria-pressed={active} className={chip(active)} onClick={() => { setMinText(preset.min ? String(preset.min) : ''); setMaxText(preset.max ? String(preset.max) : ''); }}>
                  {preset.label}
                </button>
              );
            })}
            {(minPrice > 0 || maxPrice > 0) && (
              <button type='button' onClick={() => { setMinText(''); setMaxText(''); }} className='text-sm font-semibold text-primary underline'>Limpar preço</button>
            )}
          </div>
          {invalidRange && <p role='alert' className='text-sm font-semibold text-destructive'>O preço mínimo é maior do que o máximo.</p>}
        </section>
      )}

      {tab === 'comparar' && loaded && (
        <ComparePanel hotels={provinceHotels} selected={compareIds} compared={compared} onToggle={toggleCompare} />
      )}

      {tab !== 'comparar' && (
        <section aria-label={'Hotéis em ' + province} className='space-y-4'>
          {isPending ? (
            <div role='status' aria-live='polite' className='grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4'>
              {Array.from({ length: 4 }).map((_, i) => <div key={i} className='h-72 animate-pulse rounded-3xl border bg-muted/50' />)}
              <span className='sr-only'>A carregar hotéis…</span>
            </div>
          ) : isError ? (
            <div role='alert' className='grid place-items-center gap-3 rounded-3xl border border-dashed py-16 text-center'>
              <Building2 className='size-10 text-muted-foreground' />
              <p className='max-w-md text-muted-foreground'>{friendlyErrorMessage(loadError)}</p>
              <button type='button' disabled={isFetching} onClick={() => void refetch()} className='luv-button-primary'>
                {isFetching ? 'A tentar…' : 'Tentar novamente'}
              </button>
            </div>
          ) : visible.length === 0 ? (
            <div className='grid place-items-center gap-3 rounded-3xl border border-dashed py-16 text-center text-muted-foreground'>
              <Building2 className='size-10' />
              <p>{provinceHotels.length === 0 ? 'Ainda não há hotéis em ' + province + '.' : 'Nenhum hotel de ' + province + ' corresponde a esta secção.'}</p>
              {provinceHotels.length > 0 && <button type='button' onClick={() => goToTab('hoteis')} className='text-sm font-semibold text-primary underline'>Ver todos os hotéis de {province}</button>}
            </div>
          ) : (
            <>
              <div className='flex items-center justify-between gap-3'>
                <p className='text-sm font-semibold' aria-live='polite'>{visible.length} resultado(s)</p>
                <div role='group' aria-label='Modo de visualização' className='flex shrink-0 gap-1 rounded-full border bg-card p-1 shadow-soft'>
                  <button type='button' aria-pressed={view === 'list'} onClick={() => setView('list')} className={cn('inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition', view === 'list' ? 'bg-[var(--luv-ocean)] text-white' : 'text-muted-foreground hover:text-foreground')}>
                    <List className='luv-icon' />Lista
                  </button>
                  <button type='button' aria-pressed={view === 'map'} onClick={() => setView('map')} className={cn('inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition', view === 'map' ? 'bg-[var(--luv-ocean)] text-white' : 'text-muted-foreground hover:text-foreground')}>
                    <MapIcon className='luv-icon' />Mapa
                  </button>
                </div>
              </div>
              {view === 'map' ? (
                <HotelsMapView hotels={visible} focusId={mapFocus} userPos={userPos} className='h-[calc(100dvh-14rem)] min-h-[420px]' />
              ) : (
                <div className='grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4'>
                  {visible.map((hotel) => <HotelCard key={hotel.id} hotel={hotel} search={{}} onShowMap={showOnMap} />)}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Espaço preparado: ainda não existe fonte de dados para esta informação. */}
      <aside className='luv-card flex items-start gap-3 p-4' aria-label={'Informação para visitantes de ' + province}>
        <span className='grid size-10 shrink-0 place-items-center rounded-full bg-[#EAF3F1] text-[var(--luv-ocean)]'><Info className='luv-icon' /></span>
        <div>
          <h2 className='text-sm font-extrabold'>Informação para visitantes de {province}</h2>
          <p className='mt-0.5 text-sm text-[var(--luv-muted)]'>Em breve: o que visitar, como chegar e dicas úteis para a sua estadia.</p>
        </div>
      </aside>
    </main>
  );
}

function ComparePanel({
  hotels,
  selected,
  compared,
  onToggle,
}: {
  hotels: HotelView[];
  selected: string[];
  compared: HotelView[];
  onToggle: (id: string) => void;
}) {
  const rows: { label: string; value: (hotel: HotelView) => string }[] = [
    { label: 'Preço desde', value: (h) => (h.minPrice != null ? formatMZN(h.minPrice) + ' / noite' : 'Sob consulta') },
    { label: 'Nota', value: (h) => (h.rating > 0 ? formatRating(h.rating) : 'Sem avaliações') },
    { label: 'Pagamento', value: (h) => (h.payAtHotel ? 'Pagar no hotel' : 'Não disponível no hotel') },
    { label: 'Localização', value: (h) => joinAddress([h.address, h.city, h.province]) || h.city },
    { label: 'Pequeno-almoço', value: (h) => (h.breakfast ? 'Sim' : 'Não indicado') },
    { label: 'Comodidades', value: (h) => (h.amenities.length > 0 ? h.amenities.join(', ') : 'Não indicadas') },
    { label: 'Distância', value: (h) => formatKm(h.distanceKm) ?? '—' },
  ];

  return (
    <section className='space-y-4' aria-label='Comparar hotéis'>
      <p className='text-sm text-[var(--luv-muted)]'>Escolha 2 a {MAX_COMPARE_HOTELS} hotéis da mesma província para ver lado a lado.</p>
      {hotels.length === 0 ? (
        <p className='luv-card p-4 text-sm text-[var(--luv-muted)]'>Ainda não há hotéis para comparar nesta província.</p>
      ) : (
        <ul className='grid gap-2 sm:grid-cols-2 lg:grid-cols-3'>
          {hotels.map((hotel) => {
            const active = selected.includes(hotel.id);
            return (
              <li key={hotel.id}>
                <button type='button' aria-pressed={active} onClick={() => onToggle(hotel.id)} className={cn('flex w-full items-center justify-between gap-3 rounded-2xl border p-3 text-left transition', active ? 'border-[var(--luv-ocean)] bg-[#EAF3F1]' : 'border-[var(--luv-line)] bg-white hover:bg-[#F7F8F4]')}>
                  <span className='min-w-0'>
                    <span className='block truncate text-sm font-extrabold'>{hotel.name}</span>
                    <span className='block truncate text-xs text-[var(--luv-muted)]'>{hotel.city}{hotel.minPrice != null ? ' · desde ' + formatMZN(hotel.minPrice) : ''}</span>
                  </span>
                  <span className={cn('shrink-0 rounded-full px-3 py-1 text-xs font-bold', active ? 'bg-[var(--luv-ocean)] text-white' : 'border border-[var(--luv-line)]')}>{active ? 'Escolhido' : 'Comparar'}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {compared.length < 2 ? (
        <p className='luv-card p-4 text-sm text-[var(--luv-muted)]' aria-live='polite'>
          {compared.length === 0 ? 'Ainda não escolheu nenhum hotel.' : 'Escolha mais um hotel para comparar.'}
        </p>
      ) : (
        <div className='luv-card overflow-x-auto'>
          <table className='w-full min-w-[34rem] border-collapse text-left text-sm'>
            <thead>
              <tr className='border-b border-[var(--luv-line)]'>
                <th scope='col' className='w-36 p-3 text-xs font-extrabold uppercase tracking-wide text-[var(--luv-muted)]'>Hotel</th>
                {compared.map((hotel) => (
                  <th key={hotel.id} scope='col' className='p-3 align-top'>
                    <span className='block font-extrabold'>{hotel.name}</span>
                    <Link to='/hotel/$id' params={{ id: hotel.id }} search={{}} className='text-xs font-semibold text-primary underline'>Ver quartos</Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className='border-b border-[var(--luv-line)] last:border-0'>
                  <th scope='row' className='p-3 align-top text-xs font-extrabold uppercase tracking-wide text-[var(--luv-muted)]'>{row.label}</th>
                  {compared.map((hotel) => <td key={hotel.id} className='p-3 align-top'>{row.value(hotel)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

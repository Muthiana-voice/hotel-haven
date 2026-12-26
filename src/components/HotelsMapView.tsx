import { useEffect, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { LocateFixed, Loader2, MapPin, Star } from 'lucide-react';
import { toast } from 'sonner';
import { PriceMap } from '@/components/PriceMap';
import { Button } from '@/components/ui/button';
import { formatMZN } from '@/lib/format';
import { formatRating, type HotelView } from '@/lib/hotel-utils';
import { getCurrentLocation } from '@/lib/route';
import { directionsUrl } from '@/lib/directions';
import { cn } from '@/lib/utils';

type Props = {
  hotels: HotelView[];
  focusId?: string | null;
  userPos?: [number, number] | null;
  userAccuracy?: number | null;
  className?: string;
};

export function HotelsMapView({ hotels, focusId = null, userPos = null, userAccuracy = null, className = '' }: Props) {
  const mappable = useMemo(() => hotels.filter((hotel) =>
    hotel.latitude != null && hotel.longitude != null &&
    Number.isFinite(hotel.latitude) && Number.isFinite(hotel.longitude) &&
    hotel.latitude >= -90 && hotel.latitude <= 90 &&
    hotel.longitude >= -180 && hotel.longitude <= 180
  ), [hotels]);
  const [selectedId, setSelectedId] = useState<string | null>(focusId);
  const [me, setMe] = useState<[number, number] | null>(userPos);
  const [accuracy, setAccuracy] = useState<number | null>(userAccuracy);
  const [focusUser, setFocusUser] = useState(false);
  const [locating, setLocating] = useState(false);
  const selectedIndex = mappable.findIndex((hotel) => hotel.id === selectedId);
  const selected = selectedIndex >= 0 ? mappable[selectedIndex] : null;
  const nextHotel = mappable.length > 1 ? mappable[(Math.max(0, selectedIndex) + 1) % mappable.length] : null;

  useEffect(() => { if (focusId) setSelectedId(focusId); }, [focusId]);
  useEffect(() => {
    if (!userPos) return;
    setMe(userPos);
    setAccuracy(userAccuracy);
  }, [userPos, userAccuracy]);

  // Mostra "Está aqui" ao abrir o mapa; se a pessoa recusar, o mapa continua a funcionar.
  useEffect(() => {
    if (userPos) return;
    getCurrentLocation().then((current) => { setMe(current.position); setAccuracy(current.accuracy); }).catch(() => {});
  }, []);

  async function locateMe() {
    setLocating(true);
    try {
      const current = await getCurrentLocation();
      setMe(current.position);
      setAccuracy(current.accuracy);
      setFocusUser(true);
      toast.success('Localização actualizada.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível obter a sua localização.');
    } finally {
      setLocating(false);
    }
  }

  return (
    <div className={cn('luv-discovery-map relative isolate overflow-hidden bg-[#e9e9e9]', className)}>
      <PriceMap
        className='absolute inset-0'
        hotels={mappable}
        selectedId={selectedId}
        onSelect={setSelectedId}
        userLocation={me}
        userAccuracy={accuracy}
        focusUser={focusUser}
      />

      <div className='absolute right-3 top-4 z-[1000] flex flex-col overflow-hidden rounded-[1.4rem] border border-white/80 bg-white/90 shadow-xl backdrop-blur-md'>
        <button type='button' aria-label='Aumentar zoom' onClick={() => window.dispatchEvent(new CustomEvent('luv-map-zoom-in'))} className='grid size-12 place-items-center text-2xl font-light text-neutral-800 hover:bg-white'>+</button>
        <span className='mx-2 border-t border-neutral-200' />
        <button type='button' aria-label='Diminuir zoom' onClick={() => window.dispatchEvent(new CustomEvent('luv-map-zoom-out'))} className='grid size-12 place-items-center text-2xl font-light text-neutral-800 hover:bg-white'>−</button>
        <span className='mx-2 border-t border-neutral-200' />
        <button type='button' aria-label='Encontrar a minha localização' onClick={() => void locateMe()} disabled={locating} className='grid size-12 place-items-center text-neutral-800 hover:bg-white disabled:opacity-50'>
          {locating ? <Loader2 className='size-5 animate-spin' /> : <LocateFixed className='size-5' />}
        </button>
      </div>

      {mappable.length === 0 && (
        <div className='absolute inset-x-4 top-20 z-[1000] rounded-2xl border bg-white/95 p-4 text-sm text-neutral-700 shadow-lg'>
          Ainda não existem hotéis com coordenadas registadas para apresentar no mapa.
        </div>
      )}

      {selected && (
        <div className='absolute inset-x-0 bottom-0 z-[1000] px-3 pb-4 sm:px-6 sm:pb-6'>
          <div className='mx-auto flex max-w-4xl gap-3 overflow-x-auto snap-x snap-mandatory pb-1'>
            <div className='relative flex min-w-[88%] max-w-[680px] shrink-0 snap-center flex-col gap-2 rounded-[1.8rem] border border-white/90 bg-white/95 p-3.5 shadow-[0_16px_50px_rgba(20,25,40,0.2)] backdrop-blur-xl sm:p-4'>
              <Link
                to='/hotel/$id'
                params={{ id: selected.id }}
                search={{}}
                aria-label={'Abrir perfil de ' + selected.name}
                className='group flex items-center gap-3 sm:gap-5'
              >
                <div className='size-[94px] shrink-0 overflow-hidden rounded-[1.25rem] bg-neutral-100 sm:size-[112px]'>
                  {selected.image_url ? <img src={selected.image_url} alt={selected.name} className='size-full object-cover transition duration-500 group-hover:scale-105' /> : <div className='grid size-full place-items-center text-3xl font-bold text-neutral-400'>{selected.name.slice(0, 1)}</div>}
                </div>
                <div className='min-w-0 flex-1'>
                  <div className='mb-1 flex flex-wrap items-center gap-2'>
                    <span className='rounded-full bg-neutral-100 px-2.5 py-1 text-[10px] font-bold text-neutral-700'>{selected.city || selected.province || 'Moçambique'}</span>
                  </div>
                  <h2 className='line-clamp-2 text-base font-extrabold leading-tight text-neutral-950 sm:text-xl'>{selected.name}</h2>
                  <p className='mt-1 flex items-center gap-1 text-xs text-neutral-500'><MapPin className='size-3.5 shrink-0' /><span className='truncate'>{[selected.address, selected.city].filter(Boolean).join(', ') || 'Localização no mapa'}</span></p>
                  <div className='mt-2 flex flex-wrap items-center gap-3'>
                    <span className='inline-flex items-center gap-1 text-xs font-bold text-neutral-700'><Star className='size-3.5 fill-amber-400 text-amber-500' />{formatRating(selected.rating)}</span>
                    <span className='text-sm font-extrabold text-neutral-950'>{selected.minPrice != null ? formatMZN(selected.minPrice) + ' / noite' : 'Consultar preço'}</span>
                  </div>
                </div>
              </Link>
              <div className='flex gap-2'>
                <Link to='/hotel/$id' params={{ id: selected.id }} search={{}} className='grid h-11 flex-1 place-items-center rounded-full border border-neutral-300 text-sm font-bold text-neutral-900'>Ver perfil</Link>
                <a href={directionsUrl(selected)} target='_blank' rel='noopener noreferrer' className='grid h-11 flex-1 place-items-center rounded-full bg-neutral-950 text-sm font-bold text-white'>Como chegar</a>
              </div>
            </div>
            {nextHotel && (
              <button
                type='button'
                onClick={() => setSelectedId(nextHotel.id)}
                aria-label={'Seleccionar ' + nextHotel.name}
                className='flex min-w-[88%] max-w-[420px] shrink-0 snap-center items-center gap-3 rounded-[1.8rem] border border-white/90 bg-white/75 p-3.5 text-left opacity-90 shadow-[0_16px_50px_rgba(20,25,40,0.14)] backdrop-blur-xl sm:gap-5 sm:p-4'
              >
                <div className='size-[94px] shrink-0 overflow-hidden rounded-[1.25rem] bg-neutral-100 sm:size-[112px]'>
                  {nextHotel.image_url ? <img src={nextHotel.image_url} alt='' className='size-full object-cover' /> : <div className='grid size-full place-items-center text-3xl font-bold text-neutral-400'>{nextHotel.name.slice(0, 1)}</div>}
                </div>
                <div className='min-w-0 flex-1'>
                  <span className='text-xs font-bold text-neutral-500'>Próximo hotel</span>
                  <h3 className='mt-1 line-clamp-2 text-base font-extrabold leading-tight text-neutral-900'>{nextHotel.name}</h3>
                  <p className='mt-1 truncate text-xs text-neutral-500'>{nextHotel.city || nextHotel.province || 'Moçambique'}</p>
                  <p className='mt-2 text-sm font-extrabold text-neutral-900'>{nextHotel.minPrice != null ? formatMZN(nextHotel.minPrice) + ' / noite' : 'Consultar preço'}</p>
                </div>
              </button>
            )}
          </div>
          <p className='mt-2 text-center text-[10px] font-semibold text-neutral-500 drop-shadow-sm'>{selectedIndex + 1} de {mappable.length} hotéis. Deslize para explorar</p>
        </div>
      )}
    </div>
  );
}

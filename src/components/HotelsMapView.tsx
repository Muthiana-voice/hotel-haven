import { useEffect, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ExternalLink, Loader2, LocateFixed, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ImagePlaceholder } from '@/components/ImagePlaceholder';
import { PriceMap } from '@/components/PriceMap';
import { formatMZN } from '@/lib/format';
import { formatDuration, formatKm, formatRating, haversineKm, type HotelView } from '@/lib/hotel-utils';
import { fetchDrivingRoute, getCurrentLocation, type RouteResult } from '@/lib/route';
import { cn } from '@/lib/utils';

type Mode = 'car' | 'walk' | 'taxi';

type Props = {
  hotels: HotelView[];
  focusId?: string | null;
  userPos?: [number, number] | null;
  userAccuracy?: number | null;
  className?: string;
};

/** Mapa interativo: pins de preço, cartão do hotel, rota desde a sua localização e atalhos. */
export function HotelsMapView({ hotels, focusId = null, userPos = null, userAccuracy = null, className = '' }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(focusId);
  const [me, setMe] = useState<[number, number] | null>(userPos);
  const [accuracy, setAccuracy] = useState<number | null>(userAccuracy);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [mode, setMode] = useState<Mode>('car');
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [focusUser, setFocusUser] = useState(false);

  useEffect(() => { if (focusId) setSelectedId(focusId); }, [focusId]);
  useEffect(() => {
    if (!userPos) return;
    setMe(userPos);
    setAccuracy(userAccuracy);
  }, [userPos, userAccuracy]);
  useEffect(() => { setRoute(null); setMode('car'); setFocusUser(false); }, [selectedId]);

  const selected = useMemo(() => hotels.find((h) => h.id === selectedId) ?? null, [hotels, selectedId]);
  const mappable = useMemo(() => hotels.filter((h) =>
    h.latitude != null && h.longitude != null &&
    Number.isFinite(h.latitude) && Number.isFinite(h.longitude) &&
    h.latitude >= -90 && h.latitude <= 90 && h.longitude >= -180 && h.longitude <= 180
  ), [hotels]);
  const hasTarget = selected != null &&
    selected.latitude != null && selected.longitude != null &&
    Number.isFinite(selected.latitude) && Number.isFinite(selected.longitude) &&
    selected.latitude >= -90 && selected.latitude <= 90 &&
    selected.longitude >= -180 && selected.longitude <= 180;

  const straightKm = me && hasTarget ? haversineKm(me, [selected.latitude as number, selected.longitude as number]) : null;
  const addressLine = selected ? [selected.address, selected.city].filter(Boolean).join(', ') : '';
  // Tempos estimados: carro vem da rota; a pé a 5 km/h; táxi = carro + espera.
  const carMin = route ? route.durationMin : null;
  const walkMin = route ? (route.distanceKm / 5) * 60 : null;
  const taxiMin = route ? route.durationMin * 1.1 + 1 : null;

  async function locateMe() {
    setLocating(true);
    try {
      const current = await getCurrentLocation();
      setMe(current.position);
      setAccuracy(current.accuracy);
      setFocusUser(true);
      setRoute(null);
      if (!current.accuracy) {
        toast.warning('Localização encontrada, mas o dispositivo não indicou a margem de precisão.');
      } else if (current.accuracy > 300) {
        toast.warning('Localização encontrada, mas o dispositivo indica uma margem de ±' + Math.round(current.accuracy) + ' m. Active o GPS ou tente junto a uma janela.');
      } else {
        toast.success('Localização actualizada. Precisão indicada: ±' + Math.round(current.accuracy) + ' m.');
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível obter a sua localização.');
    } finally {
      setLocating(false);
    }
  }

  async function traceRoute() {
    if (!selected || selected.latitude == null || selected.longitude == null) return;
    setLoading(true);
    try {
      const current = me
        ? { position: me, accuracy: accuracy ?? 0 }
        : await getCurrentLocation();
      setMe(current.position);
      setAccuracy(current.accuracy);
      setRoute(await fetchDrivingRoute(current.position, [selected.latitude, selected.longitude]));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível traçar a rota.');
    } finally {
      setLoading(false);
    }
  }

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(addressLine);
      toast.success('Morada copiada.');
    } catch {
      toast.error('Não foi possível copiar. Morada: ' + addressLine);
    }
  }

  const dest = hasTarget ? selected.latitude + ',' + selected.longitude : '';
  const googleUrl = 'https://www.google.com/maps/dir/?api=1&destination=' + dest + (me ? '&origin=' + me[0] + ',' + me[1] : '') + '&travelmode=' + (mode === 'walk' ? 'walking' : 'driving');
  const wazeUrl = 'https://waze.com/ul?ll=' + dest + '&navigate=yes';
  const whatsappUrl = selected
    ? 'https://wa.me/?text=' + encodeURIComponent(selected.name + (addressLine ? ' — ' + addressLine : '') + '\nhttps://www.google.com/maps/search/?api=1&query=' + dest)
    : '';

  const modeChip = (id: Mode, label: string, minutes: number | null) => (
    <button
      key={id}
      type='button'
      aria-pressed={mode === id}
      onClick={() => setMode(id)}
      className={cn('h-10 flex-1 rounded-full px-3 text-sm font-semibold transition', mode === id ? 'bg-secondary text-primary' : 'bg-muted text-foreground')}
    >
      {label}{minutes != null ? ' ' + formatDuration(minutes) : ''}
    </button>
  );

  return (
    <div className={cn('relative overflow-hidden rounded-3xl border bg-muted', className)}>
      <PriceMap
        className='absolute inset-0'
        hotels={hotels}
        selectedId={selectedId}
        onSelect={setSelectedId}
        userLocation={me}
        userAccuracy={accuracy}
        focusUser={focusUser}
        route={route?.points ?? null}
      />

      <Button
        type='button'
        variant='outline'
        onClick={() => void locateMe()}
        disabled={locating}
        aria-label='Obter a minha localização actual com GPS'
        className='absolute right-3 top-3 z-[1000] h-11 rounded-full border bg-card/95 px-4 font-bold shadow-soft backdrop-blur hover:bg-card'
      >
        {locating ? <Loader2 className='size-4 animate-spin' /> : <LocateFixed className='size-4' />}
        <span>{locating ? 'A localizar…' : 'Perto de mim'}</span>
      </Button>

      {me && (
        <div className='absolute left-3 top-3 z-[1000] max-w-[calc(100%-13rem)] rounded-2xl border bg-card/95 px-3 py-2 shadow-soft backdrop-blur' aria-live='polite'>
          <div className='flex items-center gap-2 text-xs font-extrabold text-foreground'>
            <span className='size-2.5 shrink-0 rounded-full border-2 border-white bg-violet shadow-sm' />
            Posição actual
          </div>
          <p className='mt-0.5 text-[11px] text-muted-foreground'>
            {accuracy && accuracy > 0 ? 'Precisão indicada: ±' + Math.round(accuracy) + ' m' : 'Precisão não indicada pelo dispositivo'}
          </p>
        </div>
      )}

      {mappable.length === 0 && (
        <p className='absolute inset-x-4 top-4 z-[1000] rounded-2xl border bg-card p-4 text-sm text-muted-foreground shadow-soft'>
          Nenhum hotel com coordenadas disponíveis para mostrar no mapa.
        </p>
      )}

      {selected && (
        <div className='absolute inset-x-3 bottom-3 z-[1000] max-h-[75%] space-y-3 overflow-y-auto rounded-3xl border bg-card p-4 shadow-lift'>
          <div className='flex gap-3'>
            <ImagePlaceholder src={selected.image_url} alt={selected.name} className='size-20 shrink-0 rounded-2xl' />
            <div className='min-w-0 flex-1'>
              <p className='truncate font-bold'>{selected.name}</p>
              <p className='truncate text-sm text-muted-foreground'>
                {selected.city}{formatKm(route ? route.distanceKm : straightKm) ? ' · ' + formatKm(route ? route.distanceKm : straightKm) + ' de si' : ''}
              </p>
              <p className='text-sm'>
                Nota {formatRating(selected.rating)}{selected.minPrice != null ? ' · Desde ' + formatMZN(selected.minPrice) + '/noite' : ' · Preço indisponível'}
              </p>
              {addressLine && <p className='truncate text-xs text-muted-foreground'>{addressLine}</p>}
            </div>
            <button type='button' aria-label='Fechar' onClick={() => setSelectedId(null)} className='h-fit rounded-full p-1.5 text-muted-foreground hover:bg-muted'>
              <X className='size-4' />
            </button>
          </div>

          {route && (
            <>
              <div className='flex gap-2'>
                {modeChip('car', 'Carro', carMin)}
                {modeChip('walk', 'A pé', walkMin)}
                {modeChip('taxi', 'Táxi', taxiMin)}
              </div>
              <p className='text-xs text-muted-foreground'>Tempos estimados a partir da sua localização.</p>
              <div className='grid grid-cols-2 gap-2'>
                <Button asChild variant='outline' className='h-11 rounded-full'>
                  <a href={googleUrl} target='_blank' rel='noopener noreferrer'>Abrir no Google Maps <ExternalLink className='size-3.5' /></a>
                </Button>
                <Button asChild variant='outline' className='h-11 rounded-full'>
                  <a href={wazeUrl} target='_blank' rel='noopener noreferrer'>Abrir no Waze <ExternalLink className='size-3.5' /></a>
                </Button>
                <Button type='button' variant='outline' className='h-11 rounded-full' disabled={!addressLine} onClick={() => void copyAddress()}>Copiar morada</Button>
                <Button asChild variant='ghost' className='h-11 rounded-full bg-success-soft font-bold text-success-ink hover:bg-success-soft/70'>
                  <a href={whatsappUrl} target='_blank' rel='noopener noreferrer'>Partilhar no WhatsApp</a>
                </Button>
              </div>
            </>
          )}

          <div className='grid grid-cols-2 gap-2'>
            <Button type='button' variant='outline' className='h-11 rounded-full' disabled={!hasTarget || loading} onClick={() => void traceRoute()}>
              {loading && <Loader2 className='animate-spin' />}{route ? 'Atualizar rota' : 'Como chegar'}
            </Button>
            <Button asChild className='h-11 rounded-full font-bold'>
              <Link to='/hotel/$id' params={{ id: selected.id }} search={{}}>Ver quartos</Link>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

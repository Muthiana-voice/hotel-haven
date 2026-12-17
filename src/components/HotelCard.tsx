import { Link } from '@tanstack/react-router';
import { Check, Heart, MapPin, Plus, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ImagePlaceholder } from '@/components/ImagePlaceholder';
import type { SearchValues } from '@/components/SearchBar';
import { compareStore, useCompare, MAX_COMPARE } from '@/lib/compare';
import { toggleFavorite, useFavorites } from '@/lib/favorites';
import { formatMZN } from '@/lib/format';
import { formatKm, formatRating, type HotelView } from '@/lib/hotel-utils';
import { cn } from '@/lib/utils';

/** Cartão responsivo com preço inicial, localização e acções sempre acessíveis. */
export function HotelCard({ hotel, search, onShowMap }: { hotel: HotelView; search: SearchValues; onShowMap: (id: string) => void }) {
  const items = useCompare();
  const favorites = useFavorites();
  const key = 'hotel-' + hotel.id;
  const selected = items.some((i) => i.key === key);
  const isFavorite = favorites.includes(hotel.id);
  const distance = formatKm(hotel.distanceKm);
  const visibleAmenities = hotel.amenities.slice(0, 2);
  const remainingAmenities = Math.max(0, hotel.amenities.length - visibleAmenities.length);

  function toggleCompare() {
    const ok = compareStore.toggle({
      key,
      kind: 'hotel',
      hotelId: hotel.id,
      name: hotel.name,
      subtitle: hotel.city,
      image: hotel.image_url,
      price: hotel.minPrice,
      rating: hotel.rating,
      distanceKm: hotel.distanceKm,
      payAtHotel: hotel.payAtHotel,
      breakfast: hotel.breakfast,
    });
    if (!ok) toast.error('Pode comparar até ' + MAX_COMPARE + ' hotéis.');
  }

  function onFavorite() {
    const nowFavorite = toggleFavorite(hotel.id);
    toast.success(nowFavorite ? 'Guardado nos favoritos.' : 'Removido dos favoritos.');
  }

  return (
    <article className='luv-card luv-hotel-card group flex min-w-0 flex-col overflow-hidden shadow-soft transition duration-300 hover:border-[var(--luv-ocean)]/30 md:hover:-translate-y-1 md:hover:shadow-lift'>
      <div className='relative isolate overflow-hidden bg-muted'>
        <Link to='/hotel/$id' params={{ id: hotel.id }} search={search} aria-label={'Ver ' + hotel.name} className='block'>
          <ImagePlaceholder
            src={hotel.image_url}
            alt={hotel.name}
            width={900}
            className='aspect-[4/3] w-full transition duration-500 md:group-hover:scale-[1.03]'
          />
          <div className='pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/80 via-black/20 to-transparent' />
        </Link>

        <span className='absolute left-3 top-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-white/95 px-3 text-xs font-extrabold text-[var(--luv-ink)] shadow-soft'>
          {hotel.rating > 0 ? (
            <><Star className='luv-icon fill-amber-400 text-amber-400' />{formatRating(hotel.rating)}</>
          ) : (
            'Sem avaliações'
          )}
        </span>

        <button
          type='button'
          onClick={onFavorite}
          aria-pressed={isFavorite}
          aria-label={isFavorite ? 'Remover ' + hotel.name + ' dos favoritos' : 'Guardar ' + hotel.name + ' nos favoritos'}
          title={isFavorite ? 'Remover dos favoritos' : 'Guardar nos favoritos'}
          className='absolute right-3 top-3 grid size-10 place-items-center rounded-full border border-white/30 bg-black/35 text-white shadow-soft backdrop-blur-sm transition hover:bg-black/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white'
        >
          <Heart className={cn('luv-icon', isFavorite && 'fill-rose-400 text-rose-400')} />
        </button>

        <div className='pointer-events-none absolute inset-x-0 bottom-0 p-3.5'>
          <span className='inline-flex min-h-9 items-center rounded-full border border-white/70 bg-white/95 px-3.5 text-xs font-extrabold text-[var(--luv-ocean-deep)] shadow-soft backdrop-blur-sm'>
            {hotel.minPrice != null ? <>Desde {formatMZN(hotel.minPrice)} <span className='ml-1 font-semibold text-[var(--luv-muted)]'>/ noite</span></> : 'Preço sob consulta'}
          </span>
        </div>
      </div>

      <div className='flex flex-1 flex-col gap-2.5 p-3.5 sm:gap-3.5 sm:p-5'>
        <div className='min-w-0'>
          <Link to='/hotel/$id' params={{ id: hotel.id }} search={search} className='line-clamp-1 text-base font-extrabold tracking-tight sm:text-lg transition-colors hover:text-primary'>
            {hotel.name}
          </Link>
          <div className='mt-1 flex min-w-0 flex-wrap items-center gap-2'>
            <p className='flex min-w-0 items-center gap-1.5 text-sm text-[var(--luv-muted)]'>
              <MapPin className='luv-icon shrink-0' />
              <span className='truncate'>{[hotel.city, hotel.province && hotel.province !== hotel.city ? hotel.province : null].filter(Boolean).join(', ') || 'Moçambique'}</span>
            </p>
            {distance && <span className='luv-badge'>{distance}</span>}
          </div>
        </div>

        <div className='flex min-h-7 flex-wrap items-center gap-1.5'>
          {hotel.payAtHotel && <span className='luv-badge luv-badge-accent'>Pagar no hotel</span>}
          {visibleAmenities.map((amenity) => (
            <span key={amenity} className='luv-badge max-w-[10rem] truncate'>{amenity}</span>
          ))}
          {remainingAmenities > 0 && <span className='luv-badge px-2.5 text-[var(--luv-muted)]'>+{remainingAmenities}</span>}
        </div>

        <div className='mt-auto grid grid-cols-2 gap-2 border-t pt-3'>
          <button
            type='button'
            onClick={toggleCompare}
            aria-pressed={selected}
            aria-label={selected ? 'Remover ' + hotel.name + ' da comparação' : 'Comparar ' + hotel.name}
            title={selected ? 'Na comparação' : 'Comparar hotel'}
            className={cn(
              'inline-flex h-10 min-w-0 items-center justify-center gap-1 rounded-xl border px-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-11 sm:gap-1.5 sm:rounded-full sm:px-3 sm:text-sm',
              selected ? 'border-violet bg-violet text-violet-foreground' : 'bg-card text-foreground hover:bg-muted',
            )}
          >
            {selected ? <Check className='luv-icon shrink-0' /> : <Plus className='luv-icon shrink-0' />}
            <span className='hidden sm:inline'>{selected ? 'Na comparação' : 'Comparar'}</span>
          </button>
          <button
            type='button'
            onClick={() => onShowMap(hotel.id)}
            aria-label={'Ver ' + hotel.name + ' no mapa'}
            title='Ver no mapa'
            className='inline-flex h-10 min-w-0 items-center justify-center gap-1 rounded-xl border bg-card px-2 text-xs font-semibold text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-11 sm:gap-1.5 sm:rounded-full sm:px-3 sm:text-sm'
          >
            <MapPin className='luv-icon shrink-0' />
            <span className='hidden min-[380px]:inline'>Mapa</span>
          </button>
          <Button asChild className='col-span-2 h-10 min-w-0 rounded-xl px-3 text-sm font-bold shadow-soft sm:h-11 sm:rounded-full'>
            <Link to='/hotel/$id' params={{ id: hotel.id }} search={search}>Ver quartos</Link>
          </Button>
        </div>
      </div>
    </article>
  );
}

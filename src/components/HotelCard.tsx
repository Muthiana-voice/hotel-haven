import { Link } from '@tanstack/react-router';
import { Check, Heart, MapPin, Plus, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ImagePlaceholder } from '@/components/ImagePlaceholder';
import type { SearchValues } from '@/components/SearchBar';
import { compareStore, useCompare, MAX_COMPARE } from '@/lib/compare';
import { toggleFavorite, useFavorites } from '@/lib/favorites';
import { formatMZN } from '@/lib/format';
import { formatKm, formatRating, nightsBetween, type HotelView } from '@/lib/hotel-utils';
import { cn } from '@/lib/utils';

/**
 * Cartão de hotel, foto primeiro: nota e coração por cima da foto, preço em destaque
 * em baixo na foto, e a ação principal ("Ver quartos") sempre à mão.
 */
export function HotelCard({ hotel, search, onShowMap }: { hotel: HotelView; search: SearchValues; onShowMap: (id: string) => void }) {
  const items = useCompare();
  const favorites = useFavorites();
  const key = 'hotel-' + hotel.id;
  const selected = items.some((i) => i.key === key);
  const isFavorite = favorites.includes(hotel.id);
  const distance = formatKm(hotel.distanceKm);
  const nights = nightsBetween(search.checkin, search.checkout);
  const total = hotel.minPrice != null && nights > 0 ? hotel.minPrice * nights : null;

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
    <article className='group flex flex-col overflow-hidden rounded-3xl border bg-card shadow-soft transition duration-300 hover:-translate-y-1 hover:shadow-lift'>
      <div className='relative overflow-hidden'>
        <Link to='/hotel/$id' params={{ id: hotel.id }} search={search} aria-label={'Ver ' + hotel.name}>
          <ImagePlaceholder src={hotel.image_url} alt={hotel.name} className='aspect-[4/3] w-full transition duration-500 group-hover:scale-105' />
          <div className='pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/75 via-black/25 to-transparent' />
        </Link>

        <span className='absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-extrabold text-foreground shadow-soft'>
          <Star className='size-3.5 fill-amber-400 text-amber-400' />{formatRating(hotel.rating)}
        </span>

        <button
          type='button'
          onClick={onFavorite}
          aria-pressed={isFavorite}
          aria-label={isFavorite ? 'Remover ' + hotel.name + ' dos favoritos' : 'Guardar ' + hotel.name + ' nos favoritos'}
          className='absolute right-2 top-2 grid size-11 place-items-center rounded-full text-white transition hover:scale-110'
        >
          <span className='grid size-9 place-items-center rounded-full bg-black/35 backdrop-blur-sm'>
            <Heart className={cn('size-5', isFavorite && 'fill-rose-500 text-rose-500')} />
          </span>
        </button>

        <div className='pointer-events-none absolute inset-x-0 bottom-0 p-3 text-white'>
          {hotel.minPrice != null ? (
            <>
              <p className='text-xl font-extrabold leading-none drop-shadow sm:text-2xl'>
                {formatMZN(hotel.minPrice)}<span className='ml-1 text-xs font-semibold text-white/85'>/ noite</span>
              </p>
              {total != null && (
                <p className='mt-1 text-xs font-semibold text-white/95'>{nights} {nights === 1 ? 'noite' : 'noites'}: {formatMZN(total)}</p>
              )}
            </>
          ) : (
            <p className='text-sm font-bold'>Preço sob consulta</p>
          )}
        </div>
      </div>

      <div className='flex flex-1 flex-col gap-2 p-3 sm:p-4'>
        <div>
          <Link to='/hotel/$id' params={{ id: hotel.id }} search={search} className='line-clamp-1 text-base font-extrabold hover:text-primary'>{hotel.name}</Link>
          <p className='mt-0.5 flex items-center gap-1 text-sm text-muted-foreground'>
            <MapPin className='size-3.5 shrink-0' />
            <span className='line-clamp-1'>{[hotel.city, hotel.province && hotel.province !== hotel.city ? hotel.province : null].filter(Boolean).join(', ')}{distance ? ' · ' + distance : ''}</span>
          </p>
        </div>

        <div className='flex flex-wrap gap-1.5'>
          {hotel.payAtHotel && <span className='rounded-full bg-success-soft px-2.5 py-1 text-xs font-bold text-success-ink'>Pagar no hotel</span>}
          {hotel.amenities.slice(0, 3).map((a, i) => (
            <span key={a} className={cn('line-clamp-1 max-w-[9rem] rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground', i === 2 && 'hidden sm:inline')}>{a}</span>
          ))}
        </div>

        <div className='mt-auto flex items-center gap-2 pt-2'>
          <button
            type='button'
            onClick={toggleCompare}
            aria-pressed={selected}
            aria-label={selected ? 'Remover ' + hotel.name + ' da comparação' : 'Comparar ' + hotel.name}
            className={cn('inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition', selected ? 'border-violet bg-violet text-violet-foreground' : 'bg-card text-foreground hover:bg-muted')}
          >
            {selected ? <Check className='size-4' /> : <Plus className='size-4' />}
            <span className='hidden sm:inline'>{selected ? 'Na comparação' : 'Comparar'}</span>
          </button>
          <button
            type='button'
            onClick={() => onShowMap(hotel.id)}
            aria-label={'Ver ' + hotel.name + ' no mapa'}
            className='hidden size-11 shrink-0 place-items-center rounded-full border bg-card text-foreground transition hover:bg-muted sm:grid'
          >
            <MapPin className='size-4' />
          </button>
          <Button asChild className='h-11 min-w-0 flex-1 rounded-full font-bold'>
            <Link to='/hotel/$id' params={{ id: hotel.id }} search={search}>Ver quartos</Link>
          </Button>
        </div>
      </div>
    </article>
  );
}

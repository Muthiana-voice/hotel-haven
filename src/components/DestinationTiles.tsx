import { MapPin } from 'lucide-react';
import { ImagePlaceholder } from '@/components/ImagePlaceholder';
import { formatMZN } from '@/lib/format';
import { normalizeText, type HotelView } from '@/lib/hotel-utils';
import { cn } from '@/lib/utils';

type Destination = { city: string; count: number; minPrice: number | null; image: string | null };

/** Agrupa os hotéis por cidade e ordena pelas cidades com mais hotéis. */
function destinationsOf(hotels: HotelView[]): Destination[] {
  const map = new Map<string, Destination>();
  for (const h of hotels) {
    const key = normalizeText(h.city);
    if (!key) continue;
    const current = map.get(key) ?? { city: h.city, count: 0, minPrice: null, image: null };
    current.count += 1;
    if (h.minPrice != null && (current.minPrice === null || h.minPrice < current.minPrice)) current.minPrice = h.minPrice;
    if (!current.image && h.image_url) current.image = h.image_url;
    map.set(key, current);
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count || a.city.localeCompare(b.city, 'pt')).slice(0, 6);
}

type Props = { hotels: HotelView[]; active: string | undefined; onPick: (city: string) => void };

/** Destinos em destaque, tirados dos hotéis que existem de verdade (nunca aparece um destino vazio). */
export function DestinationTiles({ hotels, active, onPick }: Props) {
  const destinations = destinationsOf(hotels);
  if (destinations.length === 0) return null;

  return (
    <section aria-labelledby='destinos-titulo'>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <div>
          <p className='text-[11px] font-extrabold uppercase tracking-[0.16em] text-primary'>Inspire-se</p>
          <h2 id='destinos-titulo' className='mt-1 font-display text-xl font-extrabold tracking-tight md:text-2xl'>Explore destinos em Moçambique</h2>
          <p className='mt-1 text-sm text-muted-foreground'>Escolha uma cidade e descubra os alojamentos disponíveis.</p>
        </div>
      </div>
      <div className='-mx-4 mt-5 flex snap-x gap-3 overflow-x-auto px-4 pb-3 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 xl:grid-cols-6'>
        {destinations.map((d) => {
          const selected = !!active && normalizeText(active) === normalizeText(d.city);
          return (
            <button
              key={d.city}
              type='button'
              onClick={() => onPick(d.city)}
              aria-pressed={selected}
              className={cn(
                'group relative aspect-[5/4] w-56 shrink-0 snap-start overflow-hidden rounded-[1.5rem] border text-left shadow-soft transition md:w-auto',
                selected ? 'ring-4 ring-primary/60' : 'hover:-translate-y-0.5 hover:shadow-lift',
              )}
            >
              {d.image ? (
                <ImagePlaceholder src={d.image} alt='' width={420} className='absolute inset-0 size-full transition duration-500 group-hover:scale-105' />
              ) : (
                <div className='absolute inset-0 bg-secondary' />
              )}
              <div className='absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent' />
              <div className='absolute inset-x-0 bottom-0 p-4 text-white'>
                <p className='flex items-center gap-1 text-base font-extrabold leading-tight'><MapPin className='size-3.5 shrink-0' />{d.city}</p>
                <p className='mt-0.5 text-xs font-medium text-white/85'>{d.count} {d.count === 1 ? 'hotel' : 'hotéis'}</p>
                {d.minPrice != null && <p className='text-xs font-semibold text-white/95'>desde {formatMZN(d.minPrice)}</p>}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

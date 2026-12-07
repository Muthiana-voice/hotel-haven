import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { AMENITY_FILTERS, RATING_FILTER_STEPS } from '@/lib/hotel-utils';
import { formatMZN } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Todos os filtros da página inicial num só objeto. */
export type Filters = {
  province: string;
  minPrice: number;
  maxPrice: number;
  minRating: number;
  maxDistance: number;
  payOnly: boolean;
  beachOnly: boolean;
  nearby: boolean;
  favoritesOnly: boolean;
  amenities: string[];
};

export const DEFAULT_FILTERS: Filters = {
  province: '',
  minPrice: 0,
  maxPrice: 0,
  minRating: 0,
  maxDistance: 0,
  payOnly: false,
  beachOnly: false,
  nearby: false,
  favoritesOnly: false,
  amenities: [],
};

/** Quantos filtros estão ativos (para o número no botão "Filtros"). */
export function countActiveFilters(f: Filters): number {
  return (
    (f.province ? 1 : 0) +
    (f.minPrice || f.maxPrice ? 1 : 0) +
    (f.minRating ? 1 : 0) +
    (f.maxDistance ? 1 : 0) +
    (f.payOnly ? 1 : 0) +
    (f.beachOnly ? 1 : 0) +
    (f.nearby ? 1 : 0) +
    (f.favoritesOnly ? 1 : 0) +
    f.amenities.length
  );
}

const DISTANCE_STEPS = [5, 10, 25, 50];

const pill = (active: boolean) =>
  cn(
    'inline-flex h-10 items-center rounded-full border px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50',
    active ? 'border-primary bg-primary text-primary-foreground shadow-soft' : 'bg-card text-foreground hover:bg-muted',
  );

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className='text-sm font-extrabold'>{title}</h3>
      {hint && <p className='mt-0.5 text-xs text-muted-foreground'>{hint}</p>}
      <div className='mt-3 flex flex-wrap gap-2'>{children}</div>
    </section>
  );
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filters: Filters;
  onChange: (next: Filters) => void;
  provinces: string[];
  hasPosition: boolean;
  resultCount: number;
};

export function FiltersSheet({ open, onOpenChange, filters, onChange, provinces, hasPosition, resultCount }: Props) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  const toggleAmenity = (id: string) =>
    set({ amenities: filters.amenities.includes(id) ? filters.amenities.filter((a) => a !== id) : [...filters.amenities, id] });
  const setPrice = (key: 'minPrice' | 'maxPrice', value: string) => {
    const parsed = value === '' ? 0 : Math.max(0, Math.floor(Number(value) || 0));
    set({ [key]: parsed });
  };
  const priceRangeInvalid = filters.maxPrice > 0 && filters.minPrice > filters.maxPrice;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side='right' className='flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-md'>
        <SheetHeader className='border-b px-6 py-5 text-left'>
          <SheetTitle className='font-display text-2xl font-extrabold'>Filtros</SheetTitle>
        </SheetHeader>

        <div className='flex-1 space-y-7 px-6 py-6'>
          <Group title='Preço por noite' hint='Mostra hotéis com pelo menos um quarto nesta faixa.'>
            <div className='grid w-full grid-cols-2 gap-3'>
              <label className='space-y-1 text-xs font-semibold text-muted-foreground'>
                Mínimo (MZN)
                <input type='number' inputMode='numeric' min={0} step={100} aria-label='Preço mínimo por noite em MZN' aria-invalid={priceRangeInvalid} value={filters.minPrice || ''} onChange={(e) => setPrice('minPrice', e.target.value)} placeholder='Sem mínimo' className='h-11 w-full rounded-xl border bg-background px-3 text-sm font-medium text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/20 aria-[invalid=true]:border-destructive' />
              </label>
              <label className='space-y-1 text-xs font-semibold text-muted-foreground'>
                Máximo (MZN)
                <input type='number' inputMode='numeric' min={0} step={100} aria-label='Preço máximo por noite em MZN' aria-invalid={priceRangeInvalid} value={filters.maxPrice || ''} onChange={(e) => setPrice('maxPrice', e.target.value)} placeholder='Sem máximo' className='h-11 w-full rounded-xl border bg-background px-3 text-sm font-medium text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/20 aria-[invalid=true]:border-destructive' />
              </label>
            </div>
            {priceRangeInvalid && <p role='alert' className='text-xs font-semibold text-destructive'>O preço mínimo não pode ser superior ao preço máximo.</p>}
            <button type='button' className={pill(filters.minPrice === 0 && filters.maxPrice === 0)} onClick={() => set({ minPrice: 0, maxPrice: 0 })}>Qualquer</button>
            <button type='button' className={pill(filters.minPrice === 0 && filters.maxPrice === 3000)} onClick={() => set({ minPrice: 0, maxPrice: 3000 })}>Até {formatMZN(3000)}</button>
            <button type='button' className={pill(filters.minPrice === 3000 && filters.maxPrice === 6000)} onClick={() => set({ minPrice: 3000, maxPrice: 6000 })}>{formatMZN(3000)} a {formatMZN(6000)}</button>
            <button type='button' className={pill(filters.minPrice === 6000 && filters.maxPrice === 10000)} onClick={() => set({ minPrice: 6000, maxPrice: 10000 })}>{formatMZN(6000)} a {formatMZN(10000)}</button>
            <button type='button' className={pill(filters.minPrice === 10001 && filters.maxPrice === 0)} onClick={() => set({ minPrice: 10001, maxPrice: 0 })}>Mais de {formatMZN(10000)}</button>
          </Group>

          <Group title='Nota dos hóspedes' hint='De 0 a 5'>
            <button type='button' className={pill(filters.minRating === 0)} onClick={() => set({ minRating: 0 })}>Qualquer</button>
            {RATING_FILTER_STEPS.map((r) => (
              <button key={r} type='button' className={pill(filters.minRating === r)} onClick={() => set({ minRating: r })}>{String(r).replace('.', ',')}+</button>
            ))}
          </Group>

          <Group title='Comodidades'>
            {AMENITY_FILTERS.map((a) => (
              <button key={a.id} type='button' aria-pressed={filters.amenities.includes(a.id)} className={pill(filters.amenities.includes(a.id))} onClick={() => toggleAmenity(a.id)}>{a.label}</button>
            ))}
          </Group>

          <Group title='Pagamento'>
            <button type='button' aria-pressed={filters.payOnly} className={pill(filters.payOnly)} onClick={() => set({ payOnly: !filters.payOnly })}>Pagar no hotel</button>
          </Group>

          {provinces.length > 0 && (
            <Group title='Província'>
              <button type='button' className={pill(filters.province === '')} onClick={() => set({ province: '' })}>Todas</button>
              {provinces.map((p) => (
                <button key={p} type='button' className={pill(filters.province === p)} onClick={() => set({ province: p })}>{p}</button>
              ))}
            </Group>
          )}

          <Group title='Distância de si' hint={hasPosition ? undefined : 'Toque em "Perto de si" para ativar a sua localização'}>
            <button type='button' disabled={!hasPosition} className={pill(filters.maxDistance === 0)} onClick={() => set({ maxDistance: 0 })}>Qualquer</button>
            {DISTANCE_STEPS.map((d) => (
              <button key={d} type='button' disabled={!hasPosition} className={pill(filters.maxDistance === d)} onClick={() => set({ maxDistance: d })}>Até {d} km</button>
            ))}
          </Group>
        </div>

        <div className='sticky bottom-0 flex items-center gap-3 border-t bg-background px-6 py-4'>
          <button type='button' className='h-12 rounded-full px-5 text-sm font-bold text-muted-foreground underline-offset-4 hover:underline' onClick={() => onChange({ ...DEFAULT_FILTERS })}>
            Limpar tudo
          </button>
          <button type='button' disabled={priceRangeInvalid} className='h-12 flex-1 rounded-full bg-primary text-base font-bold text-primary-foreground shadow-lift transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50' onClick={() => onOpenChange(false)}>
            Ver {resultCount} {resultCount === 1 ? 'hotel' : 'hotéis'}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { CalendarDays, Check, History, MapPin, Search, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { addRecentSearch, clearRecentSearches, describeSearch, useRecentSearches, type RecentSearch } from '@/lib/recent-searches';
import { MOZAMBIQUE_PROVINCES } from '@/lib/provinces';
import { normalizeText } from '@/lib/hotel-utils';
import { cn } from '@/lib/utils';

export type SearchValues = {
  city?: string | undefined;
  checkin?: string | undefined;
  checkout?: string | undefined;
  guests?: number | undefined;
  maxPrice?: number | undefined;
};

const label = 'flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--luv-ocean)]';
const input = 'w-full bg-transparent text-[15px] font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground';

function localToday(): string {
  const now = new Date();
  return toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
}

function parseLocalDate(value?: string): Date | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : undefined;
}

function toISODate(date: Date): string {
  return [String(date.getFullYear()).padStart(4, '0'), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function displayDate(value?: string): string {
  const date = parseLocalDate(value);
  return date ? date.toLocaleDateString('pt-MZ', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Escolher';
}

// Barra de pesquisa: destino, datas e hóspedes. O preço tem o seu próprio filtro (PriceFilter).
// O preço máximo já escolhido é mantido ao pesquisar, para não se perder.
export function SearchBar({ initial }: { initial: SearchValues }) {
  const navigate = useNavigate();
  const [v, setV] = useState<SearchValues & { guests: number }>({ ...initial, guests: initial.guests ?? 2 });
  const [checkinOpen, setCheckinOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [provincesOpen, setProvincesOpen] = useState(false);
  const recents = useRecentSearches();

  useEffect(() => {
    setV({
      city: initial.city,
      checkin: initial.checkin,
      checkout: initial.checkout,
      guests: initial.guests ?? 2,
      maxPrice: initial.maxPrice,
    });
  }, [initial.city, initial.checkin, initial.checkout, initial.guests, initial.maxPrice]);
  const today = localToday();
  const todayDate = parseLocalDate(today) ?? new Date();
  const checkinDate = parseLocalDate(v.checkin);
  const checkoutDate = parseLocalDate(v.checkout);
  const checkoutMin = checkinDate ? new Date(checkinDate.getFullYear(), checkinDate.getMonth(), checkinDate.getDate() + 1) : todayDate;
  const selectedProvince = MOZAMBIQUE_PROVINCES.find((p) => normalizeText(p) === normalizeText(v.city ?? ''));

  function go(values: SearchValues) {
    const next = {
      ...values,
      city: values.city?.trim() || undefined,
      guests: values.guests ?? 2,
      maxPrice: values.maxPrice && values.maxPrice > 0 ? values.maxPrice : undefined,
    };
    void navigate({ to: '/', search: next });
    addRecentSearch({
      city: next.city,
      checkin: next.checkin,
      checkout: next.checkout,
      guests: next.guests,
      maxPrice: next.maxPrice,
    } satisfies RecentSearch);
    setTimeout(() => document.getElementById('hoteis')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function applyRecent(r: RecentSearch) {
    const stale = !!r.checkin && r.checkin < today;
    const next: SearchValues = stale
      ? { city: r.city, guests: r.guests, maxPrice: r.maxPrice }
      : { city: r.city, checkin: r.checkin, checkout: r.checkout, guests: r.guests, maxPrice: r.maxPrice };
    setV({ ...next, guests: next.guests ?? 2 });
    go(next);
  }

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const start = parseLocalDate(v.checkin);
          const end = parseLocalDate(v.checkout);
          if ((v.checkin && !start) || (v.checkout && !end)) { toast.error('Seleccione datas válidas.'); return; }
          if (!!v.checkin !== !!v.checkout) { toast.error('Seleccione as datas de entrada e de saída.'); return; }
          if (start && v.checkin! < today) { toast.error('A data de entrada não pode ser no passado.'); return; }
          if (start && end && end <= start) { toast.error('A saída tem de ser depois da entrada.'); return; }
          go(v);
        }}
        className='luv-card grid grid-cols-2 gap-2.5 border-0 p-3 shadow-lift md:grid-cols-[1.3fr_1.6fr_0.6fr_auto] md:items-center md:gap-3 md:p-4'
      >
        <div className='col-span-2 flex flex-col gap-1 rounded-xl bg-[#F7F8F4] px-3.5 py-2.5 md:col-span-1 md:bg-transparent md:p-0'>
          <label htmlFor='search-destino' className={label}><MapPin className='luv-icon' />Destino</label>
          <div className='flex items-center gap-2'>
            <input
              id='search-destino'
              className={input}
              placeholder='Cidade ou província'
              value={v.city ?? ''}
              onChange={(e) => setV({ ...v, city: e.target.value })}
              autoComplete='off'
            />
            {/* Pontinho: abre a lista das províncias disponíveis. */}
            <Popover open={provincesOpen} onOpenChange={setProvincesOpen}>
              <PopoverTrigger asChild>
                <button
                  type='button'
                  aria-label='Escolher uma província'
                  title='Ver províncias'
                  className={cn(
                    'grid size-9 shrink-0 place-items-center rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    selectedProvince ? 'border-[var(--luv-ocean)] bg-[var(--luv-ocean)] text-white' : 'border-[var(--luv-line)] bg-white text-[var(--luv-ocean)] hover:bg-[#EAF3F1]',
                  )}
                >
                  <MapPin className='size-4' />
                </button>
              </PopoverTrigger>
              <PopoverContent align='end' className='w-[min(88vw,18rem)] p-2'>
                <p className='px-2 pb-1 pt-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground'>Províncias</p>
                <ul className='max-h-72 overflow-y-auto'>
                  <li>
                    <button
                      type='button'
                      onClick={() => { setV({ ...v, city: undefined }); setProvincesOpen(false); }}
                      className='flex h-11 w-full items-center justify-between rounded-lg px-3 text-left text-sm font-semibold transition hover:bg-muted'
                    >
                      Todo o país{!v.city && <Check className='size-4 text-[var(--luv-ocean)]' />}
                    </button>
                  </li>
                  {MOZAMBIQUE_PROVINCES.map((province) => (
                    <li key={province}>
                      <button
                        type='button'
                        onClick={() => { setV({ ...v, city: province }); setProvincesOpen(false); }}
                        className='flex h-11 w-full items-center justify-between rounded-lg px-3 text-left text-sm font-semibold transition hover:bg-muted'
                      >
                        {province}{selectedProvince === province && <Check className='size-4 text-[var(--luv-ocean)]' />}
                      </button>
                    </li>
                  ))}
                </ul>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        <div className='col-span-2 flex flex-col gap-1 rounded-xl bg-[#F7F8F4] px-3.5 py-2.5 md:col-span-1 md:border-l md:bg-transparent md:py-0 md:pl-4'>
          <span className={label}><CalendarDays className='luv-icon' />Datas</span>
          <div className='flex items-center gap-1.5'>
            <Popover open={checkinOpen} onOpenChange={setCheckinOpen}>
              <PopoverTrigger asChild>
                <button type='button' aria-label={'Entrada: ' + displayDate(v.checkin)} className='inline-flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-transparent px-2 py-2 text-left transition hover:border-border hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'>
                  <CalendarDays className='luv-icon shrink-0 text-muted-foreground' />
                  <span className='min-w-0'><span className='block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground'>Entrada</span><span className='block truncate text-xs font-bold sm:text-sm'>{displayDate(v.checkin)}</span></span>
                </button>
              </PopoverTrigger>
              <PopoverContent align='start' className='w-auto p-2'>
                <Calendar mode='single' selected={checkinDate} onSelect={(date) => {
                  if (!date) return;
                  const next = toISODate(date);
                  setV((current) => ({ ...current, checkin: next, checkout: current.checkout && current.checkout <= next ? undefined : current.checkout }));
                  setCheckinOpen(false);
                }} disabled={{ before: todayDate }} captionLayout='dropdown' startMonth={todayDate} endMonth={new Date(todayDate.getFullYear() + 5, 11, 1)} />
              </PopoverContent>
            </Popover>
            <span className='shrink-0 text-muted-foreground'>–</span>
            <Popover open={checkoutOpen} onOpenChange={setCheckoutOpen}>
              <PopoverTrigger asChild>
                <button type='button' aria-label={'Saída: ' + displayDate(v.checkout)} className='inline-flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-transparent px-2 py-2 text-left transition hover:border-border hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'>
                  <CalendarDays className='luv-icon shrink-0 text-muted-foreground' />
                  <span className='min-w-0'><span className='block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground'>Saída</span><span className='block truncate text-xs font-bold sm:text-sm'>{displayDate(v.checkout)}</span></span>
                </button>
              </PopoverTrigger>
              <PopoverContent align='end' className='w-auto p-2'>
                <Calendar mode='single' selected={checkoutDate} onSelect={(date) => {
                  if (!date) return;
                  setV((current) => ({ ...current, checkout: toISODate(date) }));
                  setCheckoutOpen(false);
                }} disabled={{ before: checkoutMin }} captionLayout='dropdown' startMonth={checkinDate ?? todayDate} endMonth={new Date(Math.max(todayDate.getFullYear(), checkinDate?.getFullYear() ?? todayDate.getFullYear()) + 5, 11, 1)} />
              </PopoverContent>
            </Popover>
          </div>
        </div>

        <label className='col-span-2 flex flex-col gap-1 rounded-xl bg-[#F7F8F4] px-3.5 py-2.5 md:col-span-1 md:border-l md:bg-transparent md:py-0 md:pl-4'>
          <span className={label}><Users className='luv-icon' />Hóspedes</span>
          <input type='number' min={1} max={20} className={input} value={v.guests} onChange={(e) => setV({ ...v, guests: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })} />
        </label>

        <Button type='submit' size='lg' className='col-span-2 h-12 rounded-full bg-[var(--luv-ocean)] text-base font-extrabold text-white shadow-lift hover:bg-[var(--luv-ocean-deep)] md:col-span-1 md:px-7'>
          <Search className='luv-icon' />Buscar
        </Button>
      </form>

      {recents.length > 0 && (
        <div className='mt-3 flex flex-wrap items-center gap-2 px-1'>
          <span className='inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground'><History className='luv-icon' />Recentes</span>
          {recents.map((r) => (
            <button key={JSON.stringify(r)} type='button' onClick={() => applyRecent(r)} className='inline-flex h-9 max-w-full items-center rounded-full border bg-card px-3.5 text-sm font-medium shadow-soft transition hover:bg-muted'>
              <span className='truncate'>{describeSearch(r)}</span>
            </button>
          ))}
          <button type='button' onClick={clearRecentSearches} className='text-xs font-semibold text-muted-foreground underline-offset-4 hover:underline'>Limpar</button>
        </div>
      )}
    </div>
  );
}

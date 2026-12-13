import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { CalendarDays, History, MapPin, Minus, Plus, Search, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { addRecentSearch, clearRecentSearches, describeSearch, useRecentSearches, type RecentSearch } from '@/lib/recent-searches';
import { formatMZN } from '@/lib/format';

export type SearchValues = {
  city?: string | undefined;
  checkin?: string | undefined;
  checkout?: string | undefined;
  guests?: number | undefined;
  maxPrice?: number | undefined;
};

const label = 'flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--luv-ocean)]';
const input = 'w-full bg-transparent text-[15px] font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground';
const PRICE_STEP = 500;
const MAX_NIGHTLY_PRICE = 100000;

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

export function SearchBar({ initial }: { initial: SearchValues }) {
  const navigate = useNavigate();
  const [v, setV] = useState<SearchValues & { guests: number }>({ ...initial, guests: initial.guests ?? 2 });
  // Campo visual preparado para o filtro de preço mínimo, cuja lógica será ligada noutra tarefa.
  const [minPriceDraft, setMinPriceDraft] = useState('');
  const [checkinOpen, setCheckinOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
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

  function changePrice(direction: -1 | 1) {
    setV((current) => {
      const currentPrice = current.maxPrice ?? 0;
      const nextPrice = direction > 0
        ? Math.min(MAX_NIGHTLY_PRICE, currentPrice + PRICE_STEP)
        : currentPrice === 0 ? 0 : Math.max(0, currentPrice - PRICE_STEP);
      return { ...current, maxPrice: nextPrice || undefined };
    });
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
        className='luv-card grid grid-cols-2 gap-2.5 border-0 p-3 shadow-lift md:grid-cols-[1.2fr_1.35fr_0.62fr_1.35fr_auto] md:items-center md:gap-3 md:p-4'
      >
        <label className='col-span-2 flex flex-col gap-1 rounded-xl bg-[#F7F8F4] px-3.5 py-2.5 md:col-span-1 md:bg-transparent md:p-0'>
          <span className={label}><MapPin className='luv-icon' />Destino</span>
          <input className={input} placeholder='Cidade ou província' value={v.city ?? ''} onChange={(e) => setV({ ...v, city: e.target.value })} />
        </label>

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

        <label className='flex flex-col gap-1 rounded-xl bg-[#F7F8F4] px-3.5 py-2.5 md:border-l md:bg-transparent md:py-0 md:pl-4'>
          <span className={label}><Users className='luv-icon' />Hóspedes</span>
          <input type='number' min={1} max={20} className={input} value={v.guests} onChange={(e) => setV({ ...v, guests: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })} />
        </label>

        <div className='col-span-2 flex min-w-0 flex-col gap-2 rounded-xl bg-[#F7F8F4] px-3.5 py-2.5 md:col-span-1 md:border-l md:bg-transparent md:py-0 md:pl-4'>
          <span className={label}>Preço por noite · MZN</span>
          <div className='grid grid-cols-2 gap-2'>
            <label className='min-w-0'>
              <span className='mb-1 block text-[10px] font-semibold text-[var(--luv-muted)]'>Mínimo</span>
              <input type='number' min={0} max={MAX_NIGHTLY_PRICE} inputMode='numeric' aria-label='Preço mínimo por noite em meticais' placeholder='Sem mínimo' value={minPriceDraft} onChange={(event) => setMinPriceDraft(event.target.value)} className='luv-field w-full' data-visual-only='min-price' />
            </label>
            <div className='min-w-0'>
              <span className='mb-1 block text-[10px] font-semibold text-[var(--luv-muted)]'>Máximo</span>
              <div className='flex h-11 min-w-0 items-center justify-between gap-1 rounded-[0.85rem] border border-[var(--luv-line)] bg-white px-1.5'>
                <button type='button' aria-label='Diminuir preço máximo' disabled={!v.maxPrice} onClick={() => changePrice(-1)} className='grid size-8 shrink-0 place-items-center rounded-full text-[var(--luv-ocean)] transition hover:bg-[#EAF3F1] disabled:cursor-not-allowed disabled:opacity-35'><Minus className='luv-icon' /></button>
                <span className='min-w-0 flex-1 truncate text-center text-[11px] font-extrabold text-[var(--luv-ink)]'>{v.maxPrice ? formatMZN(v.maxPrice) : 'Sem limite'}</span>
                <button type='button' aria-label='Aumentar preço máximo' disabled={(v.maxPrice ?? 0) >= MAX_NIGHTLY_PRICE} onClick={() => changePrice(1)} className='grid size-8 shrink-0 place-items-center rounded-full text-[var(--luv-ocean)] transition hover:bg-[#EAF3F1] disabled:cursor-not-allowed disabled:opacity-35'><Plus className='luv-icon' /></button>
              </div>
            </div>
          </div>
        </div>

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

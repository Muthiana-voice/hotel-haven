import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { CalendarDays, History, MapPin, Search, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { addRecentSearch, clearRecentSearches, describeSearch, useRecentSearches, type RecentSearch } from '@/lib/recent-searches';

export type SearchValues = { city?: string | undefined; checkin?: string | undefined; checkout?: string | undefined; guests?: number | undefined };

const label = 'flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-primary';
const input = 'w-full bg-transparent text-[15px] font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground';

function localToday(): string {
  const now = new Date();
  return toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
}

function parseLocalDate(value?: string): Date | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const [year, month, day] = value.split('-').map(Number);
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
  const [v, setV] = useState({ ...initial, guests: initial.guests ?? 2 });
  const [checkinOpen, setCheckinOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const recents = useRecentSearches();
  const today = localToday();
  const todayDate = parseLocalDate(today) ?? new Date();
  const checkinDate = parseLocalDate(v.checkin);
  const checkoutDate = parseLocalDate(v.checkout);
  const checkoutMin = checkinDate ? new Date(checkinDate.getFullYear(), checkinDate.getMonth(), checkinDate.getDate() + 1) : todayDate;

  function go(values: SearchValues) {
    void navigate({ to: '/', search: { ...values, city: values.city?.trim() || undefined, guests: values.guests ?? 2 } });
    addRecentSearch({ city: values.city, checkin: values.checkin, checkout: values.checkout, guests: values.guests ?? 2 });
    setTimeout(() => document.getElementById('hoteis')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function applyRecent(r: RecentSearch) {
    const stale = !!r.checkin && r.checkin < today;
    const next: SearchValues = stale ? { city: r.city, guests: r.guests } : { city: r.city, checkin: r.checkin, checkout: r.checkout, guests: r.guests };
    setV(next);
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
        className='grid grid-cols-2 gap-2 rounded-[28px] border border-white/60 bg-card p-3 shadow-lift md:grid-cols-[1.5fr_1.3fr_0.7fr_auto] md:items-center md:gap-3 md:rounded-full md:py-2.5 md:pl-7 md:pr-2.5'
      >
        <label className='col-span-2 flex flex-col gap-1 rounded-2xl bg-secondary px-4 py-2.5 md:col-span-1 md:bg-transparent md:p-0'>
          <span className={label}><MapPin className='size-3.5' />Destino</span>
          <input className={input} placeholder='Para onde vai? Província ou cidade' value={v.city ?? ''} onChange={(e) => setV({ ...v, city: e.target.value })} />
        </label>
        <div className='col-span-2 flex flex-col gap-1 rounded-2xl bg-secondary px-4 py-2.5 md:col-span-1 md:border-l md:bg-transparent md:py-0 md:pl-4'>
          <span className={label}><CalendarDays className='size-3.5' />Datas</span>
          <div className='flex items-center gap-1.5'>
            <Popover open={checkinOpen} onOpenChange={setCheckinOpen}>
              <PopoverTrigger asChild>
                <button type='button' aria-label={'Entrada: ' + displayDate(v.checkin)} className='inline-flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-transparent px-2 py-2 text-left transition hover:border-border hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'>
                  <CalendarDays className='size-4 shrink-0 text-muted-foreground' />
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
                  <CalendarDays className='size-4 shrink-0 text-muted-foreground' />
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
        <label className='flex flex-col gap-1 rounded-2xl bg-secondary px-4 py-2.5 md:border-l md:bg-transparent md:py-0 md:pl-4'>
          <span className={label}><Users className='size-3.5' />Hóspedes</span>
          <input type='number' min={1} max={20} className={input} value={v.guests ?? 2} onChange={(e) => setV({ ...v, guests: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })} />
        </label>
        <Button type='submit' size='lg' className='h-full min-h-12 rounded-2xl text-base font-extrabold shadow-lift md:rounded-full md:px-9'><Search />Buscar</Button>
      </form>

      {recents.length > 0 && (
        <div className='mt-3 flex flex-wrap items-center gap-2 px-1'>
          <span className='inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground'><History className='size-4' />Recentes</span>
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

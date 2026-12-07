import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { CalendarDays, History, MapPin, Search, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { addRecentSearch, clearRecentSearches, describeSearch, useRecentSearches, type RecentSearch } from '@/lib/recent-searches';

export type SearchValues = { city?: string | undefined; checkin?: string | undefined; checkout?: string | undefined; guests?: number | undefined };

const label = 'flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-primary';
const input = 'w-full bg-transparent text-[15px] font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground';

// Data de hoje no fuso do utilizador (não em UTC), para não bloquear o próprio dia.
function localToday(): string {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function SearchBar({ initial }: { initial: SearchValues }) {
  const navigate = useNavigate();
  const [v, setV] = useState(initial);
  const recents = useRecentSearches();
  const today = localToday();

  function go(values: SearchValues) {
    void navigate({ to: '/', search: { ...values, city: values.city?.trim() || undefined } });
    addRecentSearch({ city: values.city, checkin: values.checkin, checkout: values.checkout, guests: values.guests });
    // Leva a pessoa aos resultados, sobretudo no telemóvel.
    setTimeout(() => document.getElementById('hoteis')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function applyRecent(r: RecentSearch) {
    // Datas que já passaram não se repetem: fica só o destino e os hóspedes.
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
          if (v.checkin && v.checkin < today) { toast.error('A data de entrada não pode ser no passado.'); return; }
          if (v.checkin && v.checkout && v.checkout <= v.checkin) { toast.error('A saída tem de ser depois da entrada.'); return; }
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
            <input type='date' aria-label='Check-in' min={today} className={input} value={v.checkin ?? ''} onChange={(e) => setV({ ...v, checkin: e.target.value || undefined })} />
            <span className='text-muted-foreground'>–</span>
            <input type='date' aria-label='Check-out' min={v.checkin || today} className={input} value={v.checkout ?? ''} onChange={(e) => setV({ ...v, checkout: e.target.value || undefined })} />
          </div>
        </div>
        <label className='flex flex-col gap-1 rounded-2xl bg-secondary px-4 py-2.5 md:border-l md:bg-transparent md:py-0 md:pl-4'>
          <span className={label}><Users className='size-3.5' />Hóspedes</span>
          <input type='number' min={1} max={20} className={input} value={v.guests ?? 2} onChange={(e) => setV({ ...v, guests: Number(e.target.value) || 1 })} />
        </label>
        <Button type='submit' size='lg' className='h-full min-h-12 rounded-2xl text-base font-extrabold shadow-lift md:rounded-full md:px-9'><Search />Buscar</Button>
      </form>

      {recents.length > 0 && (
        <div className='mt-3 flex flex-wrap items-center gap-2 px-1'>
          <span className='inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground'><History className='size-4' />Recentes</span>
          {recents.map((r) => (
            <button
              key={JSON.stringify(r)}
              type='button'
              onClick={() => applyRecent(r)}
              className='inline-flex h-9 max-w-full items-center rounded-full border bg-card px-3.5 text-sm font-medium shadow-soft transition hover:bg-muted'
            >
              <span className='truncate'>{describeSearch(r)}</span>
            </button>
          ))}
          <button type='button' onClick={clearRecentSearches} className='text-xs font-semibold text-muted-foreground underline-offset-4 hover:underline'>Limpar</button>
        </div>
      )}
    </div>
  );
}

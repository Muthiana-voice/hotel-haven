import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { CalendarDays, ChevronDown, History, MapPin, Search, Users, Wallet, X } from 'lucide-react';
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
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
};

const label = 'flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--luv-ocean)]';
const input = 'w-full bg-transparent text-[15px] font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground';
const MAX_NIGHTLY_PRICE = 100000;
const MAX_GUESTS = 20;
const DEFAULT_GUESTS = 2;
const PRICE_PRESETS: { label: string; min?: number; max?: number }[] = [
  { label: 'Até 3.000', max: 3000 },
  { label: '3.000 a 8.000', min: 3000, max: 8000 },
  { label: 'Mais de 8.000', min: 8000 },
];

function toPrice(text: string): number | undefined {
  const value = Number(text.replace(/[^\d]/g, ''));
  return Number.isFinite(value) && value > 0 ? Math.min(MAX_NIGHTLY_PRICE, value) : undefined;
}

/** Texto do campo de hóspedes para um número válido (1 a 20). Campo vazio ou inválido volta ao valor por omissão. */
function normalizeGuests(text: string): number {
  const value = parseInt(text, 10);
  if (!Number.isFinite(value) || value < 1) return DEFAULT_GUESTS;
  return Math.min(MAX_GUESTS, value);
}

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
  const [city, setCity] = useState(initial.city ?? '');
  const [checkin, setCheckin] = useState(initial.checkin);
  const [checkout, setCheckout] = useState(initial.checkout);
  // Texto do campo: assim dá para apagar tudo e escrever qualquer número de hóspedes.
  const [guestsText, setGuestsText] = useState(String(initial.guests ?? DEFAULT_GUESTS));
  const [minText, setMinText] = useState(initial.minPrice ? String(initial.minPrice) : '');
  const [maxText, setMaxText] = useState(initial.maxPrice ? String(initial.maxPrice) : '');
  const [panel, setPanel] = useState<'dates' | 'price' | null>(null);
  const [checkinOpen, setCheckinOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const recents = useRecentSearches();

  useEffect(() => {
    setCity(initial.city ?? '');
    setCheckin(initial.checkin);
    setCheckout(initial.checkout);
    setGuestsText(String(initial.guests ?? DEFAULT_GUESTS));
    setMinText(initial.minPrice ? String(initial.minPrice) : '');
    setMaxText(initial.maxPrice ? String(initial.maxPrice) : '');
  }, [initial.city, initial.checkin, initial.checkout, initial.guests, initial.minPrice, initial.maxPrice]);

  const today = localToday();
  const todayDate = parseLocalDate(today) ?? new Date();
  const checkinDate = parseLocalDate(checkin);
  const checkoutDate = parseLocalDate(checkout);
  const checkoutMin = checkinDate ? new Date(checkinDate.getFullYear(), checkinDate.getMonth(), checkinDate.getDate() + 1) : todayDate;

  // Cada parte da pesquisa (destino, datas e hóspedes, preço) funciona sozinha: ao aplicar uma,
  // as outras ficam como estavam e nenhuma é obrigatória para a seguinte.
  function apply(change: SearchValues) {
    const merged: SearchValues = { ...initial, ...change };
    const next: SearchValues = {
      city: merged.city?.trim() || undefined,
      checkin: merged.checkin,
      checkout: merged.checkout,
      guests: merged.guests,
      minPrice: merged.minPrice && merged.minPrice > 0 ? merged.minPrice : undefined,
      maxPrice: merged.maxPrice && merged.maxPrice > 0 ? merged.maxPrice : undefined,
    };
    void navigate({ to: '/', search: next });
    addRecentSearch({ city: next.city, checkin: next.checkin, checkout: next.checkout, guests: next.guests, maxPrice: next.maxPrice } satisfies RecentSearch);
    setPanel(null);
    setTimeout(() => document.getElementById('hoteis')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function applyDates() {
    const start = parseLocalDate(checkin);
    const end = parseLocalDate(checkout);
    if ((checkin && !start) || (checkout && !end)) { toast.error('Seleccione datas válidas.'); return; }
    if (!!checkin !== !!checkout) { toast.error('Seleccione as datas de entrada e de saída.'); return; }
    if (start && checkin! < today) { toast.error('A data de entrada não pode ser no passado.'); return; }
    if (start && end && end <= start) { toast.error('A saída tem de ser depois da entrada.'); return; }
    const guests = normalizeGuests(guestsText);
    setGuestsText(String(guests));
    apply({ checkin, checkout, guests });
  }

  function applyPrice(min = toPrice(minText), max = toPrice(maxText)) {
    if (min && max && min > max) { toast.error('O preço mínimo é maior do que o máximo.'); return; }
    setMinText(min ? String(min) : '');
    setMaxText(max ? String(max) : '');
    apply({ minPrice: min, maxPrice: max });
  }

  function applyRecent(r: RecentSearch) {
    const stale = !!r.checkin && r.checkin < today;
    const next: SearchValues = stale
      ? { city: r.city, checkin: undefined, checkout: undefined, guests: r.guests, minPrice: undefined, maxPrice: r.maxPrice }
      : { city: r.city, checkin: r.checkin, checkout: r.checkout, guests: r.guests, minPrice: undefined, maxPrice: r.maxPrice };
    apply(next);
  }

  const datesSummary = initial.checkin && initial.checkout
    ? displayDate(initial.checkin) + ' – ' + displayDate(initial.checkout) + ' · ' + (initial.guests ?? DEFAULT_GUESTS) + ' hósp.'
    : 'Datas e hóspedes';
  const priceSummary = initial.minPrice && initial.maxPrice
    ? formatMZN(initial.minPrice) + ' a ' + formatMZN(initial.maxPrice)
    : initial.maxPrice ? 'Até ' + formatMZN(initial.maxPrice) : initial.minPrice ? 'Desde ' + formatMZN(initial.minPrice) : 'Quanto quer pagar?';
  const toggle = (active: boolean, set: boolean) =>
    'inline-flex h-10 min-w-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition ' +
    (set || active ? 'border-[var(--luv-ocean)] bg-[#EAF3F1] text-[var(--luv-ocean-deep)]' : 'border-[var(--luv-line)] bg-white text-[var(--luv-ink)] hover:bg-[#F7F8F4]');

  return (
    <div>
      <div className='luv-card space-y-3 border-0 p-3 shadow-lift md:p-4'>
        {/* Destino: pesquisa só o destino, sem datas, hóspedes nem preço. */}
        <form
          onSubmit={(e) => { e.preventDefault(); apply({ city }); }}
          className='flex items-center gap-2'
          role='search'
          aria-label='Pesquisar destino'
        >
          <label className='flex min-w-0 flex-1 flex-col gap-0.5 rounded-xl bg-[#F7F8F4] px-3.5 py-2'>
            <span className={label}><MapPin className='luv-icon' />Destino</span>
            <span className='flex items-center gap-1'>
              <input className={input} placeholder='Província, cidade ou bairro' value={city} onChange={(e) => setCity(e.target.value)} enterKeyHint='search' />
              {city && (
                <button type='button' aria-label='Limpar destino' onClick={() => { setCity(''); if (initial.city) apply({ city: undefined }); }} className='grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted'>
                  <X className='size-4' />
                </button>
              )}
            </span>
          </label>
          <Button type='submit' size='lg' aria-label='Buscar destino' className='h-14 shrink-0 rounded-full bg-[var(--luv-ocean)] px-5 text-base font-extrabold text-white shadow-lift hover:bg-[var(--luv-ocean-deep)] md:px-7'>
            <Search className='luv-icon' /><span className='hidden sm:inline'>Buscar</span>
          </Button>
        </form>

        <div className='flex flex-wrap items-center gap-2'>
          <button type='button' aria-expanded={panel === 'dates'} onClick={() => setPanel(panel === 'dates' ? null : 'dates')} className={toggle(panel === 'dates', !!initial.checkin)}>
            <CalendarDays className='luv-icon shrink-0' /><span className='truncate'>{datesSummary}</span><ChevronDown className={'luv-icon shrink-0 transition ' + (panel === 'dates' ? 'rotate-180' : '')} />
          </button>
          <button type='button' aria-expanded={panel === 'price'} onClick={() => setPanel(panel === 'price' ? null : 'price')} className={toggle(panel === 'price', !!initial.maxPrice || !!initial.minPrice)}>
            <Wallet className='luv-icon shrink-0' /><span className='truncate'>{priceSummary}</span><ChevronDown className={'luv-icon shrink-0 transition ' + (panel === 'price' ? 'rotate-180' : '')} />
          </button>
        </div>

        {panel === 'dates' && (
          <section aria-label='Datas e hóspedes' className='grid gap-3 rounded-2xl border border-[var(--luv-line)] bg-[#FBFBF8] p-3 sm:grid-cols-[1fr_1fr_8rem_auto] sm:items-end'>
            <Popover open={checkinOpen} onOpenChange={setCheckinOpen}>
              <PopoverTrigger asChild>
                <button type='button' aria-label={'Entrada: ' + displayDate(checkin)} className='flex flex-col gap-0.5 rounded-xl border border-[var(--luv-line)] bg-white px-3.5 py-2 text-left'>
                  <span className={label}><CalendarDays className='luv-icon' />Entrada</span>
                  <span className='text-[15px] font-semibold'>{displayDate(checkin)}</span>
                </button>
              </PopoverTrigger>
              <PopoverContent align='start' className='w-auto p-2'>
                <Calendar mode='single' selected={checkinDate} onSelect={(date) => {
                  if (!date) return;
                  const next = toISODate(date);
                  setCheckin(next);
                  if (checkout && checkout <= next) setCheckout(undefined);
                  setCheckinOpen(false);
                }} disabled={{ before: todayDate }} captionLayout='dropdown' startMonth={todayDate} endMonth={new Date(todayDate.getFullYear() + 5, 11, 1)} />
              </PopoverContent>
            </Popover>
            <Popover open={checkoutOpen} onOpenChange={setCheckoutOpen}>
              <PopoverTrigger asChild>
                <button type='button' aria-label={'Saída: ' + displayDate(checkout)} className='flex flex-col gap-0.5 rounded-xl border border-[var(--luv-line)] bg-white px-3.5 py-2 text-left'>
                  <span className={label}><CalendarDays className='luv-icon' />Saída</span>
                  <span className='text-[15px] font-semibold'>{displayDate(checkout)}</span>
                </button>
              </PopoverTrigger>
              <PopoverContent align='start' className='w-auto p-2'>
                <Calendar mode='single' selected={checkoutDate} onSelect={(date) => {
                  if (!date) return;
                  setCheckout(toISODate(date));
                  setCheckoutOpen(false);
                }} disabled={{ before: checkoutMin }} captionLayout='dropdown' startMonth={checkinDate ?? todayDate} endMonth={new Date(Math.max(todayDate.getFullYear(), checkinDate?.getFullYear() ?? todayDate.getFullYear()) + 5, 11, 1)} />
              </PopoverContent>
            </Popover>
            <label className='flex flex-col gap-0.5 rounded-xl border border-[var(--luv-line)] bg-white px-3.5 py-2'>
              <span className={label}><Users className='luv-icon' />Hóspedes</span>
              {/* Campo de texto numérico: dá para apagar tudo e escrever o número que quiser (1 a 20). */}
              <input
                type='text'
                inputMode='numeric'
                pattern='[0-9]*'
                maxLength={2}
                aria-label='Número de hóspedes'
                placeholder={String(DEFAULT_GUESTS)}
                className={input}
                value={guestsText}
                onChange={(e) => setGuestsText(e.target.value.replace(/[^\d]/g, ''))}
                onFocus={(e) => e.currentTarget.select()}
                onBlur={() => setGuestsText(String(normalizeGuests(guestsText)))}
              />
            </label>
            <Button type='button' onClick={applyDates} className='h-12 rounded-full bg-[var(--luv-ocean)] font-extrabold text-white hover:bg-[var(--luv-ocean-deep)]'>Aplicar</Button>
          </section>
        )}

        {panel === 'price' && (
          <section aria-label='Preço' className='space-y-3 rounded-2xl border border-[var(--luv-line)] bg-[#FBFBF8] p-3'>
            <p className='text-sm font-extrabold'>Até quanto quer pagar por noite?</p>
            <div className='grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end'>
              <label className='block'>
                <span className='mb-1 block text-[11px] font-semibold text-[var(--luv-muted)]'>Máximo (MZN)</span>
                <input inputMode='numeric' placeholder='Sem limite' aria-label='Preço máximo por noite em meticais' value={maxText} onChange={(e) => setMaxText(e.target.value)} className='luv-field w-full' />
              </label>
              <label className='block'>
                <span className='mb-1 block text-[11px] font-semibold text-[var(--luv-muted)]'>Mínimo (opcional)</span>
                <input inputMode='numeric' placeholder='Sem mínimo' aria-label='Preço mínimo por noite em meticais' value={minText} onChange={(e) => setMinText(e.target.value)} className='luv-field w-full' />
              </label>
              <Button type='button' onClick={() => applyPrice()} className='h-12 rounded-full bg-[var(--luv-ocean)] font-extrabold text-white hover:bg-[var(--luv-ocean-deep)]'>Aplicar</Button>
            </div>
            <div className='flex flex-wrap gap-2'>
              {PRICE_PRESETS.map((preset) => (
                <button key={preset.label} type='button' onClick={() => applyPrice(preset.min, preset.max)} className='inline-flex h-9 items-center rounded-full border border-[var(--luv-line)] bg-white px-3.5 text-sm font-semibold hover:bg-[#F7F8F4]'>{preset.label}</button>
              ))}
              {(initial.minPrice || initial.maxPrice) && (
                <button type='button' onClick={() => applyPrice(undefined, undefined)} className='text-sm font-semibold text-primary underline'>Limpar preço</button>
              )}
            </div>
          </section>
        )}
      </div>

      {recents.length > 0 && (
        <div className='mt-3 hidden flex-wrap items-center gap-2 px-1 sm:flex'>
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

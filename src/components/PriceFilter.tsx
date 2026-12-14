import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatMZN } from '@/lib/format';
import { cn } from '@/lib/utils';

const PRESETS = [2000, 3500, 5000, 8000, 12000];
const MIN_PRICE = 500;
const MAX_PRICE = 100000;

type Props = {
  value?: number | undefined;
  summary?: string;
  active?: boolean;
  className?: string;
  onChange: (maxPrice: number | undefined) => void;
};

// Filtro de preço separado da barra de pesquisa (destino, datas, hóspedes).
export function PriceFilter({ value, summary, active, className, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value ? String(value) : '');

  useEffect(() => {
    setDraft(value ? String(value) : '');
  }, [value]);

  function apply(next: number | undefined) {
    onChange(next);
    setOpen(false);
  }

  function applyDraft() {
    const parsed = Number(draft);
    if (!draft || !Number.isFinite(parsed) || parsed <= 0) { apply(undefined); return; }
    apply(Math.min(MAX_PRICE, Math.max(MIN_PRICE, Math.round(parsed))));
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type='button' aria-pressed={!!active} className={className}>
          Preço{active && summary ? ' · ' + summary : ''}
        </button>
      </PopoverTrigger>
      <PopoverContent align='start' className='w-[min(92vw,22rem)] space-y-4 p-4'>
        <div>
          <p className='font-display text-base font-extrabold tracking-tight'>Até quanto quer pagar?</p>
          <p className='mt-0.5 text-xs text-muted-foreground'>Preço por noite, em meticais (MZN).</p>
        </div>
        <div className='flex flex-wrap gap-2'>
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type='button'
              onClick={() => apply(preset)}
              className={cn(
                'inline-flex h-10 items-center gap-1 rounded-full border px-3.5 text-sm font-semibold transition',
                value === preset ? 'border-[var(--luv-ocean)] bg-[var(--luv-ocean)] text-white' : 'border-[var(--luv-line)] bg-white hover:bg-[#F7F8F4]',
              )}
            >
              {value === preset && <Check className='size-4' />}Até {formatMZN(preset)}
            </button>
          ))}
          <button
            type='button'
            onClick={() => apply(undefined)}
            className={cn(
              'inline-flex h-10 items-center rounded-full border px-3.5 text-sm font-semibold transition',
              !value ? 'border-[var(--luv-ocean)] bg-[#EAF3F1] text-[var(--luv-ocean-deep)]' : 'border-[var(--luv-line)] bg-white hover:bg-[#F7F8F4]',
            )}
          >
            Sem limite
          </button>
        </div>
        <div className='flex items-end gap-2'>
          <label className='min-w-0 flex-1'>
            <span className='mb-1 block text-[11px] font-semibold text-muted-foreground'>Outro valor</span>
            <input
              type='number'
              min={MIN_PRICE}
              max={MAX_PRICE}
              inputMode='numeric'
              placeholder='Ex.: 4500'
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); applyDraft(); } }}
              className='luv-field w-full'
            />
          </label>
          <button type='button' onClick={applyDraft} className='h-11 rounded-full bg-[var(--luv-ocean)] px-5 text-sm font-extrabold text-white transition hover:bg-[var(--luv-ocean-deep)]'>
            Aplicar
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

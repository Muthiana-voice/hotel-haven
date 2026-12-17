import { useMemo } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { zodValidator } from '@tanstack/zod-adapter';
import { HotelsMapView } from '@/components/HotelsMapView';
import { hotelsQuery } from '@/lib/hotels';
import { toHotelView } from '@/lib/hotel-utils';

const searchSchema = z.object({ hotel: z.string().optional() });

export const Route = createFileRoute('/mapa')({
  validateSearch: zodValidator(searchSchema),
  loader: ({ context }) => context.queryClient.ensureQueryData(hotelsQuery()),
  head: () => ({
    meta: [
      { title: 'Mapa de hotéis — LUV CONECT' },
      { name: 'description', content: 'Veja no mapa os hotéis disponíveis em Moçambique, com preços em MZN.' },
    ],
  }),
  errorComponent: ({ error }) => <p role='alert' className='p-8 text-destructive'>{error instanceof Error ? error.message : String(error)}</p>,
  component: MapPage,
});

function MapPage() {
  const { hotel } = Route.useSearch();
  const { data } = useSuspenseQuery(hotelsQuery());
  const hotels = useMemo(() => data.map((h) => toHotelView(h, null)), [data]);
  const mappedCount = hotels.filter((h) =>
    h.latitude != null && h.longitude != null &&
    Number.isFinite(h.latitude) && Number.isFinite(h.longitude) &&
    h.latitude >= -90 && h.latitude <= 90 && h.longitude >= -180 && h.longitude <= 180
  ).length;

  return (
    <main className='luv-content-page mx-auto max-w-[1440px] space-y-5 px-4 py-6 pb-28 sm:px-6 md:py-8 md:pb-10'>
      <header className='relative isolate overflow-hidden rounded-[2rem] border bg-hero px-5 py-6 shadow-soft sm:px-8 sm:py-8'>
        <div className='absolute -right-10 -top-20 size-64 rounded-full bg-primary/10 blur-3xl' />
        <div className='relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between'>
          <div>
            <p className='text-[11px] font-extrabold uppercase tracking-[0.16em] text-primary'>Descubra onde ficar</p>
            <h1 className='mt-2 font-display text-3xl font-extrabold tracking-tight sm:text-4xl'>Mapa de hotéis</h1>
            <p className='mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base'>Explore os alojamentos em Moçambique. Seleccione um preço para consultar o hotel e use “A minha localização” no mapa para centrar a sua posição actual.</p>
          </div>
          <span className='inline-flex h-10 w-fit items-center rounded-full border bg-card/85 px-4 text-xs font-bold text-foreground shadow-sm'>{mappedCount} alojamento(s) com localização</span>
        </div>
      </header>
      <section className='overflow-hidden rounded-[1.75rem] border bg-card p-2 shadow-soft sm:p-3'>
        <HotelsMapView hotels={hotels} focusId={hotel ?? null} className='h-[72dvh] min-h-[480px] max-h-[780px] rounded-2xl' />
      </section>
    </main>
  );
}

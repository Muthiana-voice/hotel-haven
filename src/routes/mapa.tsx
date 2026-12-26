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
      { name: 'description', content: 'Descubra hotéis em Moçambique através de um mapa interactivo.' },
    ],
  }),
  errorComponent: ({ error }) => <p role='alert' className='p-8 text-destructive'>{error instanceof Error ? error.message : String(error)}</p>,
  component: MapPage,
});

function MapPage() {
  const { hotel } = Route.useSearch();
  const { data } = useSuspenseQuery(hotelsQuery());
  const hotels = useMemo(() => data.map((item) => toHotelView(item, null)), [data]);

  return (
    <main className='luv-map-page relative -mx-4 -mt-6 h-[calc(100dvh-4.75rem)] min-h-[560px] overflow-hidden sm:-mx-6 md:-mx-8 md:-mt-8 md:h-[calc(100dvh-5rem)]'>
      <HotelsMapView hotels={hotels} focusId={hotel ?? null} className='h-full min-h-0 w-full' />
    </main>
  );
}

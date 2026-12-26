import { useEffect, useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { zodValidator } from '@tanstack/zod-adapter';
import { HotelsMapView } from '@/components/HotelsMapView';
import { hotelsQuery } from '@/lib/hotels';
import { toHotelView } from '@/lib/hotel-utils';
import { MOZAMBIQUE_PROVINCES } from '@/lib/provinces';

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
  const all = useMemo(() => data.map((item) => toHotelView(item, null)), [data]);
  // Abre na cidade de Maputo (ou na província do hotel pedido); '' mostra todo o país.
  const [province, setProvince] = useState<string>(() => all.find((h) => h.id === hotel)?.province ?? 'Maputo Cidade');
  useEffect(() => {
    const target = all.find((h) => h.id === hotel)?.province;
    if (target) setProvince(target);
  }, [hotel, all]);
  const hotels = useMemo(() => (province ? all.filter((h) => h.province === province) : all), [all, province]);

  return (
    <main className='luv-map-page relative -mx-4 -mt-6 h-[calc(100dvh-9.5rem)] min-h-[420px] overflow-hidden sm:-mx-6 md:-mx-8 md:-mt-8 md:h-[calc(100dvh-5rem)]'>
      <HotelsMapView key={province} hotels={hotels} focusId={hotel ?? null} className='h-full min-h-0 w-full' />
      <select aria-label='Escolher a zona do mapa' value={province} onChange={(e) => setProvince(e.target.value)} className='absolute left-3 top-4 z-[1000] h-11 rounded-full border border-white/80 bg-white/95 px-4 text-sm font-bold text-neutral-900 shadow-xl'>
        {MOZAMBIQUE_PROVINCES.map((name) => <option key={name} value={name}>{name}</option>)}
        <option value=''>Todo o país</option>
      </select>
    </main>
  );
}

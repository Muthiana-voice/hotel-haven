import { createFileRoute, Outlet, useParams } from '@tanstack/react-router';
import { HotelReviews } from '@/components/HotelReviews';

// Moldura das páginas de hotel: acrescenta as avaliações por baixo de /hotel/$id.
export const Route = createFileRoute('/hotel')({ component: HotelLayout });

function HotelLayout() {
  const { id } = useParams({ strict: false });
  return (
    <>
      <Outlet />
      {id && <HotelReviews key={id} hotelId={id} />}
    </>
  );
}

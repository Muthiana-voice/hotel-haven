import { createFileRoute, Outlet, useParams } from '@tanstack/react-router';
import { HotelReviews } from '@/components/HotelReviews';

// Moldura das páginas de hotel: acrescenta as avaliações por baixo de /hotel/$id.
export const Route = createFileRoute('/hotel')({ component: HotelLayout });

function HotelLayout() {
  const { id } = useParams({ strict: false });
  return (
    <>
      <Outlet />
      {id && (
        <button type="button" onClick={() => { const top = document.getElementById('avaliacoes')?.getBoundingClientRect().top ?? 0; window.scrollTo({ top: window.scrollY + top - 80, behavior: 'smooth' }); }} className="fixed bottom-24 right-4 z-30 rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground shadow-lift">
          ★ Avaliar
        </button>
      )}
      {id && <HotelReviews key={id} hotelId={id} />}
    </>
  );
}

import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, Loader2, MapPin, Navigation, Route as RouteIcon, Star, Users, X } from "lucide-react";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-adapter";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ImagePlaceholder } from "@/components/ImagePlaceholder";
import { CompareToggle } from "@/components/CompareToggle";
import { HotelMap } from "@/components/HotelMap";
import { RouteError } from "@/components/RouteError";
import { BookingDialog, type BookingRoom } from "@/components/BookingDialog";
import { hotelQuery } from "@/lib/hotels";
import { availableRoomsQuery, formatDatePt, validStay } from "@/lib/availability";
import { formatMZN, formatRating } from "@/lib/format";
import { joinAddress } from "@/lib/hotel-utils";
import { useMemo, useState } from "react";
import { fetchDrivingRoute, getCurrentPosition, type RouteResult } from "@/lib/route";

const searchSchema = z.object({
  city: z.string().optional(),
  checkin: z.string().optional(),
  checkout: z.string().optional(),
  guests: z.coerce.number().int().min(1).optional(),
});

export const Route = createFileRoute("/hotel/$id")({
  validateSearch: zodValidator(searchSchema),
  loader: async ({ context, params }) => {
    const hotel = await context.queryClient.ensureQueryData(hotelQuery(params.id));
    if (!hotel) throw notFound();
    return { name: hotel.name, description: hotel.description };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `${loaderData.name} — LUV CONECT` : "Hotel — LUV CONECT" },
      { name: "description", content: loaderData?.description ?? "Detalhes do hotel e quartos disponíveis." },
      { property: "og:title", content: loaderData ? `${loaderData.name} — LUV CONECT` : "Hotel — LUV CONECT" },
      { property: "og:description", content: loaderData?.description ?? "Detalhes do hotel e quartos disponíveis." },
    ],
  }),
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
  notFoundComponent: () => (
    <div className="p-8">
      <p>Hotel não encontrado.</p>
      <Link to="/" search={{}} className="text-primary underline">Voltar</Link>
    </div>
  ),
  component: HotelPage,
});

function HotelPage() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const { data: hotel } = useSuspenseQuery(hotelQuery(id));
  const [me, setMe] = useState<[number, number] | null>(null);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [booking, setBooking] = useState<BookingRoom | null>(null);
  // Se a pesquisa trouxe datas válidas, vê quais quartos têm vaga (só afecta a apresentação;
  // a reserva é sempre validada no servidor).
  const stay = validStay(search.checkin, search.checkout);
  const availability = useQuery({ ...availableRoomsQuery(stay?.checkIn ?? "", stay?.checkOut ?? "", search.guests ?? 1), enabled: !!stay });
  const mapHotels = useMemo(() => hotel ? [{
    id: hotel.id, name: hotel.name, city: hotel.city, address: hotel.address,
    latitude: hotel.latitude, longitude: hotel.longitude,
  }] : [], [hotel]);
  if (!hotel) return null;

  async function traceRoute() {
    if (hotel?.latitude == null || hotel.longitude == null) return;
    setLoadingRoute(true);
    try {
      const pos = await getCurrentPosition();
      setMe(pos);
      setRoute(await fetchDrivingRoute(pos, [hotel.latitude, hotel.longitude]));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível traçar a rota.");
    } finally {
      setLoadingRoute(false);
    }
  }
  const guests = search.guests ?? 1;
  const rooms = [...(hotel.rooms ?? [])].sort((a, b) => Number(a.price_per_night) - Number(b.price_per_night));

  return (
    <main className="mx-auto max-w-6xl px-4 pb-28 pt-6">
      <Link to="/" search={search} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Voltar aos resultados
      </Link>

      {(!hotel.approved || hotel.paused) && (
        <p role="status" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Pré-visualização: {hotel.paused ? "este hotel está pausado" : "este hotel ainda aguarda aprovação"} e não aparece aos visitantes.
        </p>
      )}

      <ImagePlaceholder src={hotel.image_url} alt={hotel.name} width={1400} eager className="mt-4 aspect-[21/9] w-full rounded-2xl" />

      <div className="mt-8 grid gap-8 lg:grid-cols-[2fr_1fr]">
        <div>
          <h1 className="font-display text-3xl font-semibold md:text-4xl">{hotel.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1"><Star className="size-4 fill-accent text-accent" />{formatRating(hotel.rating)}</span>
            <span className="inline-flex items-center gap-1"><MapPin className="size-4" />{joinAddress([hotel.address, hotel.city, hotel.province])}</span>
          </div>
          {hotel.description && <p className="mt-6 leading-relaxed text-foreground/80">{hotel.description}</p>}
        </div>
        <div className="min-w-0">
          {hotel.latitude != null && hotel.longitude != null ? (
            <div className="space-y-3">
              <HotelMap singleHotel className="h-[320px] sm:h-[380px]" hotels={mapHotels} userLocation={me} route={route?.points ?? null} />
              {route && (
                <div className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-sm">
                  <div>
                    <div className="font-semibold">{route.distanceKm.toFixed(1)} km · {Math.round(route.durationMin)} min</div>
                    <div className="text-xs text-muted-foreground">Rota de carro a partir da sua localização</div>
                  </div>
                  <Button variant="ghost" size="icon" aria-label="Limpar rota" onClick={() => { setRoute(null); setMe(null); }}><X /></Button>
                </div>
              )}
              <Button className="min-h-11 w-full rounded-xl" onClick={traceRoute} disabled={loadingRoute}>
                {loadingRoute ? <Loader2 className="animate-spin" /> : <RouteIcon />}
                {route ? "Atualizar rota" : "Traçar rota no mapa"}
              </Button>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${hotel.latitude},${hotel.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 text-sm font-medium text-primary hover:underline"
              >
                <Navigation className="size-4" /> Abrir no Google Maps <ExternalLink className="size-3.5" />
              </a>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
              A localização deste hotel ainda não está disponível no mapa.
            </p>
          )}
        </div>
      </div>

      <section className="mt-12">
        <h2 className="mb-4 font-display text-2xl font-semibold">Quartos disponíveis</h2>
        {stay && (
          <p className="mb-4 text-sm text-muted-foreground" aria-live="polite">
            {availability.isPending ? "A verificar disponibilidade…" : `Disponibilidade de ${formatDatePt(stay.checkIn)} a ${formatDatePt(stay.checkOut)}.`}
          </p>
        )}
        {rooms.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">Nenhum quarto cadastrado.</p>
        ) : (
          <div className="space-y-4">
            {rooms.map((r) => {
              const fits = r.capacity >= guests;
              // Só marca como indisponível quando a resposta chegou e o quarto não vem na lista de vagas.
              const free = !stay || !availability.data || availability.data.roomIds.includes(r.id);
              return (
                <article key={r.id} className="grid gap-4 overflow-hidden rounded-2xl border bg-card sm:grid-cols-[220px_1fr_auto]">
                  <ImagePlaceholder src={r.images?.[0]} alt={r.name} width={500} className="aspect-[4/3] w-full sm:aspect-auto sm:h-full" />
                  <div className="space-y-2 p-4 sm:pl-0">
                    <h3 className="font-semibold">{r.name}</h3>
                    {r.description && <p className="text-sm text-muted-foreground">{r.description}</p>}
                    <p className="inline-flex items-center gap-1 text-sm"><Users className="size-4" />Até {r.capacity} hóspedes</p>
                    <div className="flex flex-wrap gap-1.5">
                      {r.amenities?.map((a) => <Badge key={a} variant="secondary">{a}</Badge>)}
                    </div>
                    <CompareToggle item={{ key: `room-${r.id}`, kind: "room", hotelId: hotel.id, name: r.name, subtitle: hotel.name, price: Number(r.price_per_night), capacity: r.capacity, amenities: r.amenities }} />
                  </div>
                  <div className="flex flex-col items-start justify-between gap-3 border-t p-4 sm:items-end sm:border-l sm:border-t-0">
                    <div className="sm:text-right">
                      <div className="text-2xl font-semibold text-primary">{formatMZN(Number(r.price_per_night))}</div>
                      <div className="text-xs text-muted-foreground">por noite</div>
                    </div>
                    {!free && fits && <Badge variant="destructive">Indisponível nestas datas</Badge>}
                    <Button
                      disabled={!fits || !free}
                      onClick={() => setBooking({ id: r.id, name: r.name, capacity: r.capacity, price_per_night: r.price_per_night })}
                    >
                      {!fits ? `Só aceita até ${r.capacity} hóspedes` : !free ? "Sem vaga nestas datas" : "Reservar este quarto"}
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <BookingDialog
        open={booking !== null}
        onOpenChange={(open) => { if (!open) setBooking(null); }}
        hotelName={hotel.name}
        room={booking}
        defaults={{ checkin: search.checkin, checkout: search.checkout, guests: search.guests }}
      />
    </main>
  );
}

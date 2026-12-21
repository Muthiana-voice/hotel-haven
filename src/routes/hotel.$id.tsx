import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronDown,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Route as RouteIcon,
  ShieldCheck,
  Star,
  Users,
  X,
} from "lucide-react";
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
    <div className="mx-auto max-w-lg p-12 text-center">
      <p className="font-semibold text-foreground">Hotel não encontrado.</p>
      <Link to="/" search={{}} className="mt-2 inline-block text-sm font-medium text-primary underline">
        Voltar à página inicial
      </Link>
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
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);

  // Se a pesquisa trouxe datas válidas, vê quais quartos têm vaga (só afecta a apresentação;
  // a reserva é sempre validada no servidor).
  const stay = validStay(search.checkin, search.checkout);
  const availability = useQuery({
    ...availableRoomsQuery(stay?.checkIn ?? "", stay?.checkOut ?? "", search.guests ?? 1),
    enabled: !!stay,
  });
  const availabilityChecking = !!stay && (availability.isPending || availability.isFetching);
  const availabilityFailed =
    !!stay &&
    (availability.isError ||
      (!availability.isPending && !availability.isFetching && !availability.data));
  const availabilityConfirmed =
    !!stay && !availabilityChecking && !availabilityFailed && !!availability.data;

  const mapHotels = useMemo(
    () =>
      hotel
        ? [
            {
              id: hotel.id,
              name: hotel.name,
              city: hotel.city,
              address: hotel.address,
              latitude: hotel.latitude,
              longitude: hotel.longitude,
            },
          ]
        : [],
    [hotel],
  );

  // Todos os hooks ficam antes do "return" antecipado (regra dos hooks do React).
  const rooms = useMemo(
    () => [...(hotel?.rooms ?? [])].sort((a, b) => Number(a.price_per_night) - Number(b.price_per_night)),
    [hotel],
  );

  // Fotos do hotel e dos quartos, sem repetições (no máximo 5 miniaturas).
  const galleryThumbnails = useMemo(() => {
    const list: string[] = [];
    if (hotel?.image_url) list.push(hotel.image_url);
    for (const r of rooms) {
      for (const img of r.images ?? []) {
        if (img && !list.includes(img) && list.length < 5) list.push(img);
      }
    }
    return list;
  }, [hotel?.image_url, rooms]);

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
  // O preço anunciado respeita a capacidade pedida e, havendo datas, só considera
  // quartos cuja disponibilidade foi confirmada pelo servidor.
  const priceRooms = rooms.filter(
    (room) =>
      room.capacity >= guests &&
      (!stay || (availabilityConfirmed && availability.data?.roomIds.includes(room.id))),
  );
  const cheapestRoom = priceRooms[0];
  const lowestPrice = cheapestRoom ? Number(cheapestRoom.price_per_night) : null;
  const mainImage = selectedPhoto ?? hotel.image_url;

  function scrollToRooms() {
    document.getElementById("quartos")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <main className="hotel-detail-page mx-auto w-full max-w-[1440px] px-4 pb-32 pt-5 sm:px-6 lg:px-8">
      {/* Navegação de regresso */}
      <div className="mb-4 flex items-center justify-between">
        <Link
          to="/"
          search={search}
          className="inline-flex items-center gap-1.5 rounded-full border bg-card/80 px-3.5 py-1.5 text-xs font-semibold text-muted-foreground shadow-soft transition hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" /> Voltar aos resultados
        </Link>
      </div>

      {(!hotel.approved || hotel.paused) && (
        <div role="status" className="mb-6 rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-sm text-amber-950 shadow-soft">
          <p className="font-semibold">Modo de pré-visualização</p>
          <p className="text-xs text-amber-900/80">
            {hotel.paused ? "Este hotel está pausado" : "Este hotel aguarda aprovação"} e não está visível para os visitantes públicos.
          </p>
        </div>
      )}

      {/* Galeria de fotos */}
      <section className="space-y-3">
        <div className="relative overflow-hidden rounded-[2rem] border border-white/70 bg-muted/40 shadow-lift">
          <ImagePlaceholder
            src={mainImage}
            alt={hotel.name}
            width={1400}
            eager
            className="aspect-[16/9] w-full object-cover transition-all duration-300 md:aspect-[2.15/1]"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between text-white">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-black/40 px-3 py-1 text-xs font-semibold backdrop-blur-md">
              <Star className="size-3.5 fill-amber-400 text-amber-400" />
              <span>{formatRating(hotel.rating)}</span>
              <span className="text-white/70">· Nota de 0 a 5</span>
            </div>
            {lowestPrice != null ? (
              <div className="hidden rounded-2xl bg-black/50 px-3.5 py-1.5 text-right backdrop-blur-md sm:block">
                <span className="text-[11px] text-white/80">A partir de</span>
                <p className="text-lg font-extrabold text-white">{formatMZN(lowestPrice)}<span className="text-xs font-normal"> / noite</span></p>
              </div>
            ) : stay ? (
              <div className="hidden rounded-2xl bg-black/50 px-3.5 py-1.5 text-right backdrop-blur-md sm:block">
                <span className="text-[11px] text-white/80">
                  {availabilityChecking
                    ? "A verificar tarifa…"
                    : availabilityFailed
                      ? "Tarifa por confirmar"
                      : "Sem quartos para estas condições"}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        {galleryThumbnails.length > 1 && (
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {galleryThumbnails.map((img, idx) => (
              <button
                key={img}
                type="button"
                aria-label={`Ver foto ${idx + 1}`}
                aria-pressed={mainImage === img}
                onClick={() => setSelectedPhoto(img)}
                className={`relative shrink-0 overflow-hidden rounded-2xl border transition ${
                  mainImage === img ? "ring-2 ring-primary ring-offset-2" : "opacity-75 hover:opacity-100"
                }`}
              >
                <ImagePlaceholder src={img} alt={`Foto ${idx + 1}`} width={140} className="size-16 object-cover sm:size-20" />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Resumo e mapa */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4 rounded-[1.75rem] border bg-card p-5 shadow-soft sm:p-7">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
              {hotel.name}
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1 font-medium text-foreground">
                <MapPin className="size-4 text-primary" />
                {joinAddress([hotel.address, hotel.city, hotel.province])}
              </span>
              {hotel.approved && (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <ShieldCheck className="size-3.5 text-emerald-600" /> Hotel aprovado
                </span>
              )}
            </div>
          </div>

          {hotel.description && (
            <p className="border-t pt-4 text-sm leading-relaxed text-muted-foreground">{hotel.description}</p>
          )}

          <div className="flex flex-wrap gap-2 pt-2">
            <Button onClick={scrollToRooms} className="h-10 rounded-full font-semibold shadow-soft">
              Ver quartos e tarifas
              <ChevronDown className="ml-1.5 size-4" />
            </Button>
          </div>
        </div>

        <div className="space-y-3 rounded-[1.75rem] border bg-card p-5 shadow-soft sm:p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">Localização no mapa</h3>
            {hotel.city && <span className="text-xs text-muted-foreground">{hotel.city}</span>}
          </div>

          {hotel.latitude != null && hotel.longitude != null ? (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-2xl border shadow-inner">
                <HotelMap
                  singleHotel
                  className="h-[220px] sm:h-[260px]"
                  hotels={mapHotels}
                  userLocation={me}
                  route={route?.points ?? null}
                />
              </div>

              {route && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border bg-muted/40 px-3.5 py-2.5 text-xs">
                  <div>
                    <span className="font-bold text-foreground">{route.distanceKm.toFixed(1)} km</span>
                    <span className="text-muted-foreground"> ({Math.round(route.durationMin)} min de carro)</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 rounded-full"
                    aria-label="Limpar rota"
                    onClick={() => {
                      setRoute(null);
                      setMe(null);
                    }}
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <Button variant="outline" className="h-10 w-full rounded-full text-xs font-semibold" onClick={traceRoute} disabled={loadingRoute}>
                  {loadingRoute ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <RouteIcon className="mr-1.5 size-3.5" />}
                  {route ? "Atualizar rota no mapa" : "Traçar rota da minha localização"}
                </Button>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${hotel.latitude},${hotel.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 text-xs font-medium text-primary hover:underline"
                >
                  <Navigation className="size-3.5" /> Abrir no Google Maps <ExternalLink className="size-3" />
                </a>
              </div>
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed bg-muted/30 p-6 text-center text-xs text-muted-foreground">
              A localização geográfica deste hotel ainda não está registada.
            </p>
          )}
        </div>
      </div>

      {/* Quartos e reservas — cartões inspirados na referência, com identidade LUV CONECT */}
      <section id="quartos" className="mt-10 scroll-mt-24">
        <div className="mb-5 flex flex-col gap-4 border-b border-border/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-primary">Escolha a sua estadia</p>
            <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">Quartos e reservas</h2>
            <p className="mt-1 text-sm text-muted-foreground">Compare as opções e escolha o quarto ideal para si.</p>
          </div>
          {stay && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full border bg-card px-3 py-2 font-semibold text-foreground">{formatDatePt(stay.checkIn)} — {formatDatePt(stay.checkOut)}</span>
              <span className="rounded-full border bg-card px-3 py-2 font-semibold text-foreground">{guests} {guests === 1 ? "hóspede" : "hóspedes"}</span>
            </div>
          )}
        </div>

        <div className="mb-5 grid gap-3 rounded-2xl border border-primary/15 bg-gradient-to-r from-primary/[0.08] via-card to-secondary/60 p-4 sm:grid-cols-[1.15fr_1fr_1fr] sm:items-center sm:px-5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><ShieldCheck className="size-5" /></span>
            <div><p className="text-sm font-extrabold text-foreground">Reserve com confiança</p><p className="text-xs text-muted-foreground">Pedido acompanhado na sua conta</p></div>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><span className="size-2 rounded-full bg-emerald-500" /> Disponibilidade verificada antes do envio</div>
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><span className="size-2 rounded-full bg-emerald-500" /> Preços apresentados em meticais (MZN)</div>
        </div>

        {stay && availabilityChecking && (
          <div role="status" className="mb-4 flex items-center gap-2 rounded-xl border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> A confirmar quais quartos estão disponíveis para as datas seleccionadas…
          </div>
        )}
        {stay && availabilityFailed && (
          <div role="alert" className="mb-4 flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between">
            <p>Não foi possível confirmar a disponibilidade. Por segurança, os pedidos de reserva ficam temporariamente desactivados até a verificação terminar.</p>
            <Button type="button" variant="outline" className="shrink-0 rounded-full border-amber-400 bg-white" disabled={availability.isFetching} onClick={() => void availability.refetch()}>
              {availability.isFetching ? "A verificar…" : "Tentar novamente"}
            </Button>
          </div>
        )}

        {rooms.length === 0 ? (
          <div className="rounded-3xl border border-dashed bg-card p-12 text-center text-sm text-muted-foreground shadow-soft">Nenhum quarto registado de momento para este hotel.</div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {rooms.map((r) => {
              const fits = r.capacity >= guests;
              const free = !stay || (availabilityConfirmed && !!availability.data?.roomIds.includes(r.id));
              const unavailable = !!stay && availabilityConfirmed && !free;
              const nights = stay ? Math.max(0, Math.round((new Date(stay.checkOut + "T00:00:00").getTime() - new Date(stay.checkIn + "T00:00:00").getTime()) / 86400000)) : 0;
              const roomTotal = nights > 0 ? nights * Number(r.price_per_night) : null;
              const hotelLimit = (hotel as typeof hotel & { availability_until?: string | null }).availability_until ?? null;
              const roomLimit = (r as typeof r & { availability_until?: string | null }).availability_until ?? null;
              const effectiveLimit = [hotelLimit, roomLimit].filter((value): value is string => !!value).sort()[0] ?? null;

              return (
                <article key={r.id} className="group flex min-w-0 flex-col overflow-hidden rounded-[1.65rem] border border-border/80 bg-card shadow-soft transition duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lift">
                  <div className="relative overflow-hidden bg-muted">
                    <ImagePlaceholder src={r.images?.[0]} alt={r.name} width={700} className="aspect-[16/10] w-full object-cover transition duration-500 group-hover:scale-[1.035]" />
                    <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/55 to-transparent" />
                    <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
                      <span className="rounded-full border border-white/30 bg-black/45 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-md">{r.capacity} {r.capacity === 1 ? "hóspede" : "hóspedes"}</span>
                      {unavailable ? (
                        <Badge variant="destructive" className="rounded-full">Sem disponibilidade</Badge>
                      ) : stay && availabilityConfirmed && free ? (
                        <span className="rounded-full bg-emerald-500/95 px-3 py-1 text-[11px] font-bold text-white">Disponível</span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-4 sm:p-5">
                    <div className="flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-display text-lg font-extrabold leading-snug text-foreground">{r.name}</h3>
                        <span className="mt-0.5 shrink-0 rounded-full bg-secondary px-2.5 py-1 text-[10px] font-bold text-secondary-foreground">Quarto</span>
                      </div>
                      {r.description && <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{r.description}</p>}
                      <div className="mt-3 flex items-center gap-2 text-xs font-medium text-muted-foreground">
                        <Users className="size-4 text-primary" /> Até {r.capacity} {r.capacity === 1 ? "hóspede" : "hóspedes"}
                      </div>
                      {effectiveLimit && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">Disponibilidade limitada até {formatDatePt(effectiveLimit)}.</p>}
                      {r.amenities && r.amenities.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {r.amenities.slice(0, 4).map((amenity: string) => (
                            <Badge key={amenity} variant="outline" className="rounded-full border-border/80 px-2.5 py-1 text-[10px] font-medium">{amenity}</Badge>
                          ))}
                          {r.amenities.length > 4 && <span className="self-center text-[10px] text-muted-foreground">+{r.amenities.length - 4} comodidades</span>}
                        </div>
                      )}
                    </div>

                    <div className="mt-5 border-t border-border/70 pt-4">
                      <div className="flex items-end justify-between gap-3">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Preço por noite</p>
                          <p className="font-display text-2xl font-extrabold leading-tight text-primary">{formatMZN(Number(r.price_per_night))}</p>
                        </div>
                        {roomTotal !== null && (
                          <div className="text-right">
                            <p className="text-[10px] text-muted-foreground">Total · {nights} {nights === 1 ? "noite" : "noites"}</p>
                            <p className="text-sm font-extrabold text-foreground">{formatMZN(roomTotal)}</p>
                          </div>
                        )}
                      </div>
                      <p className="mt-1 text-[10px] text-muted-foreground">Valor estimado; confirmação final após validação.</p>
                      <Button
                        className="mt-4 h-11 w-full rounded-full font-bold shadow-soft"
                        disabled={!fits || (!!stay && !availabilityConfirmed) || (!!stay && !free)}
                        onClick={() => setBooking({ id: r.id, name: r.name, capacity: r.capacity, price_per_night: r.price_per_night })}
                      >
                        {!fits ? `Capacidade máxima: ${r.capacity}` : !stay ? "Seleccionar quarto" : availabilityChecking ? "A verificar…" : availabilityFailed ? "Por confirmar" : !free ? "Sem vaga para estas datas" : "Seleccionar quarto"}
                      </Button>
                      <div className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-muted-foreground"><ShieldCheck className="size-3.5 text-emerald-600" /> Pedido sujeito à confirmação do hotel</div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Barra fixa no telemóvel (a barra de navegação de baixo fica escondida nesta página) */}
      {lowestPrice != null && (
        <aside aria-label="Reserva rápida" className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-card/95 p-3.5 shadow-lift backdrop-blur-xl sm:hidden">
          <div className="mx-auto flex max-w-md items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">A partir de</span>
              <p className="font-display text-lg font-extrabold leading-tight text-primary">
                {formatMZN(lowestPrice)}
                <span className="text-[11px] font-normal text-muted-foreground"> / noite</span>
              </p>
            </div>
            <Button className="h-11 rounded-full px-6 font-bold shadow-soft" onClick={scrollToRooms}>
              Escolher quarto
            </Button>
          </div>
        </aside>
      )}

      <BookingDialog
        open={booking !== null}
        onOpenChange={(open) => {
          if (!open) setBooking(null);
        }}
        hotelName={hotel.name}
        room={booking}
        defaults={{ checkin: search.checkin, checkout: search.checkout, guests: search.guests }}
      />
    </main>
  );
}

import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, DoorOpen, LogOut, Wrench } from "lucide-react";

type Room = { id: string; name: string };
type Booking = {
  id: string;
  room_id?: string | null;
  guest_name: string;
  check_in: string;
  check_out: string;
  status: string;
};
type RoomBlock = {
  id: string;
  room_id: string;
  check_in: string;
  check_out: string;
  block_type: "offline_reservation" | "maintenance" | "other";
  guest_name: string | null;
};

type Props = { rooms: Room[]; bookings: Booking[]; roomBlocks: RoomBlock[] };

type CellState = "free" | "pending" | "occupied" | "offline" | "maintenance" | "blocked";

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (date: Date) => date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
const monthLabel = (date: Date) => date.toLocaleDateString("pt-MZ", { month: "long", year: "numeric" });
const sameDay = (a: string, b: string) => a === b;
const overlapsDay = (start: string, end: string, day: string) => start <= day && day < end;

function stateFor(roomId: string, day: string, bookings: Booking[], blocks: RoomBlock[]): CellState {
  const block = blocks.find((item) => item.room_id === roomId && overlapsDay(item.check_in, item.check_out, day));
  if (block?.block_type === "maintenance") return "maintenance";
  if (block?.block_type === "offline_reservation") return "offline";
  if (block) return "blocked";

  const booking = bookings.find((item) =>
    item.room_id === roomId &&
    (item.status === "confirmed" || item.status === "pending") &&
    overlapsDay(item.check_in, item.check_out, day)
  );
  if (booking?.status === "confirmed") return "occupied";
  if (booking?.status === "pending") return "pending";
  return "free";
}

const STATE_STYLE: Record<CellState, string> = {
  free: "bg-emerald-100 border-emerald-200",
  pending: "bg-amber-100 border-amber-200",
  occupied: "bg-sky-200 border-sky-300",
  offline: "bg-violet-200 border-violet-300",
  maintenance: "bg-rose-200 border-rose-300",
  blocked: "bg-slate-200 border-slate-300",
};

const STATE_LABEL: Record<CellState, string> = {
  free: "Livre",
  pending: "Pedido pendente",
  occupied: "Reserva confirmada",
  offline: "Reserva presencial",
  maintenance: "Manutenção",
  blocked: "Bloqueado",
};

export function HotelOperationsCalendar({ rooms, bookings, roomBlocks }: Props) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const today = iso(new Date());
  const days = useMemo(() => {
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return Array.from({ length: count }, (_, index) => new Date(month.getFullYear(), month.getMonth(), index + 1));
  }, [month]);

  const arrivals = bookings.filter((booking) => booking.status === "confirmed" && sameDay(booking.check_in, today));
  const departures = bookings.filter((booking) => booking.status === "confirmed" && sameDay(booking.check_out, today));
  const todayCounts = rooms.reduce((counts, room) => {
    const state = stateFor(room.id, today, bookings, roomBlocks);
    counts[state] = (counts[state] ?? 0) + 1;
    return counts;
  }, {} as Partial<Record<CellState, number>>);

  return (
    <section id="operations" className="scroll-mt-24 overflow-hidden rounded-3xl border bg-card shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-gradient-to-br from-primary/[0.08] via-card to-card p-5 sm:p-7">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">Operações · Alojamento</p>
          <h2 className="mt-1 flex items-center gap-2 text-xl font-extrabold"><CalendarDays className="size-5 text-primary" />Calendário de ocupação</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Consulte a disponibilidade de cada quarto e antecipe entradas, saídas e períodos de manutenção.</p>
        </div>
        <div className="flex items-center gap-2 rounded-full border bg-background p-1">
          <button type="button" aria-label="Mês anterior" onClick={() => setMonth((value) => new Date(value.getFullYear(), value.getMonth() - 1, 1))} className="grid size-9 place-items-center rounded-full hover:bg-muted"><ChevronLeft className="size-4" /></button>
          <span className="min-w-32 text-center text-sm font-bold capitalize">{monthLabel(month)}</span>
          <button type="button" aria-label="Mês seguinte" onClick={() => setMonth((value) => new Date(value.getFullYear(), value.getMonth() + 1, 1))} className="grid size-9 place-items-center rounded-full hover:bg-muted"><ChevronRight className="size-4" /></button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 border-b p-4 sm:grid-cols-4">
        <div className="rounded-2xl border bg-emerald-50/70 p-3"><p className="text-[11px] font-semibold text-emerald-800">Quartos livres hoje</p><p className="mt-1 text-2xl font-extrabold text-emerald-900">{todayCounts.free ?? 0}</p></div>
        <div className="rounded-2xl border bg-sky-50/70 p-3"><p className="text-[11px] font-semibold text-sky-800">Ocupados hoje</p><p className="mt-1 text-2xl font-extrabold text-sky-900">{todayCounts.occupied ?? 0}</p></div>
        <div className="rounded-2xl border bg-amber-50/70 p-3"><p className="text-[11px] font-semibold text-amber-800">Pedidos pendentes</p><p className="mt-1 text-2xl font-extrabold text-amber-900">{todayCounts.pending ?? 0}</p></div>
        <div className="rounded-2xl border bg-rose-50/70 p-3"><p className="text-[11px] font-semibold text-rose-800">Em manutenção</p><p className="mt-1 text-2xl font-extrabold text-rose-900">{todayCounts.maintenance ?? 0}</p></div>
      </div>

      <div className="p-4 sm:p-6">
        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-2 text-[11px] font-semibold text-muted-foreground">
          {(["free", "pending", "occupied", "offline", "maintenance", "blocked"] as CellState[]).map((state) => (
            <span key={state} className="inline-flex items-center gap-1.5"><span className={"size-3 rounded border " + STATE_STYLE[state]} />{STATE_LABEL[state]}</span>
          ))}
        </div>
        {rooms.length === 0 ? (
          <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">Adicione quartos ao hotel para começar a acompanhar a ocupação.</div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border">
            <div className="min-w-max">
              <div className="sticky top-0 z-10 flex border-b bg-muted/70">
                <div className="sticky left-0 z-20 flex w-44 shrink-0 items-center border-r bg-muted/95 px-3 py-3 text-xs font-bold">Quarto</div>
                {days.map((day) => (
                  <div key={iso(day)} className={"flex w-11 shrink-0 flex-col items-center justify-center border-r py-2 text-[10px] " + (iso(day) === today ? "bg-primary/10 font-extrabold text-primary" : "text-muted-foreground")}>
                    <span>{day.toLocaleDateString("pt-MZ", { weekday: "short" }).slice(0, 2)}</span><span className="text-xs font-bold">{day.getDate()}</span>
                  </div>
                ))}
              </div>
              {rooms.map((room) => (
                <div key={room.id} className="flex border-b last:border-b-0">
                  <div className="sticky left-0 z-[1] flex w-44 shrink-0 items-center border-r bg-background px-3 py-3 text-xs font-bold">{room.name}</div>
                  {days.map((day) => {
                    const date = iso(day);
                    const state = stateFor(room.id, date, bookings, roomBlocks);
                    return <div key={date} className="flex w-11 shrink-0 items-center justify-center border-r p-1"><span title={STATE_LABEL[state] + " · " + date} aria-label={STATE_LABEL[state] + " · " + date} className={"h-7 w-full rounded-md border " + STATE_STYLE[state]} /></div>;
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          <div className="rounded-2xl border p-4">
            <h3 className="flex items-center gap-2 font-bold"><DoorOpen className="size-4 text-primary" />Entradas previstas hoje</h3>
            {arrivals.length ? <ul className="mt-3 space-y-2">{arrivals.map((booking) => <li key={booking.id} className="flex justify-between gap-3 text-sm"><span className="min-w-0 truncate">{booking.guest_name}</span><span className="shrink-0 text-xs text-muted-foreground">{rooms.find((room) => room.id === booking.room_id)?.name ?? "Quarto"}</span></li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">Sem entradas confirmadas para hoje.</p>}
          </div>
          <div className="rounded-2xl border p-4">
            <h3 className="flex items-center gap-2 font-bold"><LogOut className="size-4 text-primary" />Saídas previstas hoje</h3>
            {departures.length ? <ul className="mt-3 space-y-2">{departures.map((booking) => <li key={booking.id} className="flex justify-between gap-3 text-sm"><span className="min-w-0 truncate">{booking.guest_name}</span><span className="shrink-0 text-xs text-muted-foreground">{rooms.find((room) => room.id === booking.room_id)?.name ?? "Quarto"}</span></li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">Sem saídas confirmadas para hoje.</p>}
          </div>
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">As entradas e saídas são previsões calculadas a partir das reservas confirmadas. O registo formal de check-in/check-out e o estado de limpeza serão módulos próprios numa fase seguinte.</p>
      </div>
    </section>
  );
}

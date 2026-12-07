import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, Marker, LeafletMouseEvent } from "leaflet";
import { Loader2, LocateFixed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { getCurrentLocation } from "@/lib/route";

type Props = { latitude: number; longitude: number; onChange: (latitude: number, longitude: number) => void };

export function LocationPickerMap({ latitude, longitude, onChange }: Props) {
  const elementRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const initialCoordinatesRef = useRef<[number, number]>([latitude, longitude]);
  const changeRef = useRef(onChange);
  const [locating, setLocating] = useState(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);

  useEffect(() => { changeRef.current = onChange; }, [onChange]);

  useEffect(() => {
    let cancelled = false;
    let map: LeafletMap | null = null;
    void import("leaflet").then((L) => {
      if (cancelled || !elementRef.current) return;
      map = L.map(elementRef.current).setView(initialCoordinatesRef.current, 15);
      mapRef.current = map;
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors", maxZoom: 19,
      }).addTo(map);
      markerRef.current = L.marker(initialCoordinatesRef.current, { draggable: true }).addTo(map);
      map.on("click", (event: LeafletMouseEvent) => {
        const { lat, lng } = event.latlng;
        markerRef.current?.setLatLng([lat, lng]);
        changeRef.current(lat, lng);
      });
      markerRef.current.on("dragend", () => {
        const point = markerRef.current?.getLatLng();
        if (point) changeRef.current(point.lat, point.lng);
      });
    });
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (map && Number.isFinite(latitude) && Number.isFinite(longitude)) {
      markerRef.current?.setLatLng([latitude, longitude]);
      map.setView([latitude, longitude], Math.max(map.getZoom(), 16));
    }
  }, [latitude, longitude]);

  async function useGps() {
    setLocating(true);
    try {
      const current = await getCurrentLocation();
      const [lat, lng] = current.position;
      markerRef.current?.setLatLng([lat, lng]);
      mapRef.current?.flyTo([lat, lng], 17, { duration: 0.7 });
      setAccuracy(current.accuracy);
      changeRef.current(lat, lng);
      if (!current.accuracy) {
        toast.warning("Coordenadas captadas, mas o dispositivo não indicou a margem de precisão.");
      } else if (current.accuracy > 300) {
        toast.warning("GPS com margem de ±" + Math.round(current.accuracy) + " m. Tente novamente num local aberto.");
      } else {
        toast.success("Coordenadas do hotel captadas. Precisão indicada: ±" + Math.round(current.accuracy) + " m.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível obter a localização.");
    } finally {
      setLocating(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Arraste o marcador ou clique no ponto exacto. Use o GPS quando estiver no próprio hotel.</p>
        <Button type="button" variant="outline" size="sm" className="h-10 rounded-full" onClick={() => void useGps()} disabled={locating}>
          {locating ? <Loader2 className="size-4 animate-spin" /> : <LocateFixed className="size-4" />}
          {locating ? "A obter GPS…" : "Usar GPS deste local"}
        </Button>
      </div>
      <div ref={elementRef} className="h-72 w-full overflow-hidden rounded-xl border" aria-label="Seleccione a localização do hotel no mapa" />
      {accuracy !== null && (
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {accuracy > 0 ? "Precisão comunicada pelo dispositivo: ±" + Math.round(accuracy) + " m." : "Precisão não indicada pelo dispositivo."}
          {" "}As coordenadas só são guardadas quando carregar em Guardar hotel.
        </p>
      )}
      <p className="text-[11px] text-muted-foreground">
        Coordenadas: {Number.isFinite(latitude) ? latitude.toFixed(6) : "—"}, {Number.isFinite(longitude) ? longitude.toFixed(6) : "—"}
      </p>
    </div>
  );
}

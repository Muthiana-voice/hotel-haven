import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, Marker, LeafletMouseEvent } from "leaflet";
import { ClipboardPaste, Loader2, LocateFixed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { getCurrentLocation } from "@/lib/route";
import { GOOGLE_LOCATION_MESSAGE, parseGoogleMapsLocation } from "@/lib/google-maps-location";

type Props = { latitude: number; longitude: number; onChange: (latitude: number, longitude: number) => void };

export function LocationPickerMap({ latitude, longitude, onChange }: Props) {
  const elementRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const initialCoordinatesRef = useRef<[number, number]>([latitude, longitude]);
  const changeRef = useRef(onChange);
  const [locating, setLocating] = useState(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [captured, setCaptured] = useState(false);
  const [pasted, setPasted] = useState("");
  const [pasteMessage, setPasteMessage] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);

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

  // O texto colado só serve para ler dois números (latitude e longitude); não é guardado.
  function applyPastedLocation() {
    const result = parseGoogleMapsLocation(pasted);
    if (!result.ok) {
      setPasteMessage({ tone: "error", text: GOOGLE_LOCATION_MESSAGE[result.reason] });
      return;
    }
    const { lat, lng, inMozambique } = result.location;
    markerRef.current?.setLatLng([lat, lng]);
    mapRef.current?.flyTo([lat, lng], 17, { duration: 0.7 });
    changeRef.current(lat, lng);
    setPasted("");
    setPasteMessage(inMozambique
      ? { tone: "ok", text: "Localização lida: " + lat.toFixed(6) + ", " + lng.toFixed(6) + ". Confirme o marcador no mapa e guarde o hotel." }
      : { tone: "warn", text: "Estas coordenadas ficam fora de Moçambique. Confirme que copiou o hotel certo antes de guardar." });
  }

  async function captureGps() {
    setLocating(true);
    try {
      const current = await getCurrentLocation();
      const [lat, lng] = current.position;
      markerRef.current?.setLatLng([lat, lng]);
      mapRef.current?.flyTo([lat, lng], 17, { duration: 0.7 });
      setAccuracy(current.accuracy);
      setCaptured(true);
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
        <p className="text-xs text-muted-foreground">Esteja no próprio hotel, de preferência com o telemóvel e ao ar livre. Também pode arrastar o marcador.</p>
        <Button type="button" className="h-12 w-full rounded-full font-bold" onClick={() => void captureGps()} disabled={locating}>
          {locating ? <Loader2 className="size-4 animate-spin" /> : <LocateFixed className="size-4" />}
          {locating ? "A obter a localização…" : "Colocar a localização do hotel"}
        </Button>
      </div>
      {captured && (
        <div className="space-y-2 rounded-xl border border-primary/40 bg-primary/5 p-3">
          <p className="text-sm" aria-live="polite">
            Localização encontrada{accuracy ? ", precisão de ±" + Math.round(accuracy) + " m" : ""}. Confirme o marcador no mapa.
            {accuracy && accuracy > 100 ? " O sinal está fraco: tente ao ar livre antes de guardar." : ""}
          </p>
          <Button type="button" className="h-12 w-full rounded-full font-bold" onClick={() => elementRef.current?.closest("form")?.requestSubmit()}>
            Usar esta localização
          </Button>
          <p className="text-xs text-muted-foreground">Guarda o hotel com o ponto marcado.</p>
        </div>
      )}
      <details className="rounded-xl border bg-muted/20 p-3 text-sm">
        <summary className="flex cursor-pointer items-center gap-2 font-medium"><ClipboardPaste className="size-4" />Colar a localização do Google Maps</summary>
        <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-xs text-muted-foreground">
          <li>No Google Maps, encontre o ponto exacto do hotel.</li>
          <li>Carregue em Partilhar, depois em Incorporar um mapa e em Copiar HTML.</li>
          <li>Cole aqui o código e carregue em Ler localização colada.</li>
        </ol>
        <p className="mt-1 text-xs text-muted-foreground">Também serve o link completo da barra de endereço ou as coordenadas copiadas com o botão direito no mapa.</p>
        <textarea
          value={pasted}
          onChange={(event) => setPasted(event.target.value)}
          rows={3}
          spellCheck={false}
          placeholder="<iframe src=&quot;https://www.google.com/maps/embed?...&quot;></iframe>"
          aria-label="Código ou link do Google Maps"
          className="mt-2 w-full rounded-xl border bg-background p-2.5 font-mono text-xs"
        />
        <Button type="button" variant="outline" size="sm" className="mt-2 h-10 rounded-full" onClick={applyPastedLocation} disabled={!pasted.trim()}>
          Ler localização colada
        </Button>
        {pasteMessage && (
          <p role={pasteMessage.tone === "error" ? "alert" : "status"} className={"mt-2 text-xs font-medium " + (pasteMessage.tone === "ok" ? "text-emerald-700" : pasteMessage.tone === "warn" ? "text-amber-700" : "text-destructive")}>
            {pasteMessage.text}
          </p>
        )}
      </details>
      <div ref={elementRef} className="h-72 w-full overflow-hidden rounded-xl border" aria-label="Seleccione a localização do hotel no mapa" />
      <p className="text-[11px] text-muted-foreground">
        Coordenadas: {Number.isFinite(latitude) ? latitude.toFixed(6) : "—"}, {Number.isFinite(longitude) ? longitude.toFixed(6) : "—"}
      </p>
    </div>
  );
}

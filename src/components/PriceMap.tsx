import { useEffect, useRef, useState } from 'react';
import type { HotelView } from '@/lib/hotel-utils';

type Props = {
  hotels: HotelView[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  userLocation: [number, number] | null;
  userAccuracy?: number | null;
  focusUser?: boolean;
  className?: string;
};

function validHotel(hotel: HotelView): hotel is HotelView & { latitude: number; longitude: number } {
  return hotel.latitude != null && hotel.longitude != null &&
    Number.isFinite(hotel.latitude) && Number.isFinite(hotel.longitude) &&
    hotel.latitude >= -90 && hotel.latitude <= 90 &&
    hotel.longitude >= -180 && hotel.longitude <= 180;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}

export function PriceMap({ hotels, selectedId, onSelect, userLocation, userAccuracy = null, focusUser = false, className = '' }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const leafletRef = useRef<any>(null);
  const markersRef = useRef<any>(null);
  const overlayRef = useRef<any>(null);
  const fittedRef = useRef('');
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    (async () => {
      const L = await import('leaflet');
      const container = containerRef.current;
      if (cancelled || !container) return;
      leafletRef.current = L;
      const map = L.map(container, { center: [-18.7, 35.5], zoom: 5, scrollWheelZoom: false, zoomControl: false });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors', maxZoom: 19,
      }).addTo(map);
      markersRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      observer = new ResizeObserver(() => map.invalidateSize());
      observer.observe(container);
      setReady(true);
    })();
    return () => {
      cancelled = true;
      observer?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      markersRef.current = null;
      overlayRef.current = null;
    };
  }, []);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = markersRef.current;
    if (!ready || !L || !map || !layer) return;
    const renderMarkers = () => {
      layer.clearLayers();
      hotels.filter(validHotel).forEach((hotel) => {
        const selected = hotel.id === selectedId;
        const photo = hotel.image_url
          ? '<img src="' + escapeHtml(hotel.image_url) + '" alt="" style="display:block;width:100%;height:100%;object-fit:cover" />'
          : '<span class="hotel-photo-fallback">' + escapeHtml(hotel.name.slice(0, 1).toUpperCase()) + '</span>';
        const size = selected ? 72 : 56;
        const icon = L.divIcon({
          className: 'hotel-photo-pin-wrapper',
          html: '<span class="hotel-photo-pin' + (selected ? ' is-selected' : '') + '" style="display:block;width:' + size + 'px;height:' + size + 'px">' + photo + '</span>',
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });
        L.marker([hotel.latitude, hotel.longitude], { icon, zIndexOffset: selected ? 1000 : 0, title: hotel.name, keyboard: true })
          .on('click', () => onSelectRef.current(hotel.id)).addTo(layer);
      });
    };
    renderMarkers();
    const key = hotels.filter(validHotel).map((hotel) => hotel.id + ':' + hotel.latitude + ':' + hotel.longitude).join(',');
    if (fittedRef.current !== key) {
      fittedRef.current = key;
      const points = hotels.filter(validHotel).map((hotel) => [hotel.latitude, hotel.longitude] as [number, number]);
      if (points.length === 1) map.setView(points[0], 14);
      else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { paddingTopLeft: [48, 100], paddingBottomRight: [72, 270], maxZoom: 14 });
      else map.setView([-18.7, 35.5], 5);
    }
    // O pino escolhido não pode ficar escondido atrás do cartão do hotel.
    const chosen = hotels.filter(validHotel).find((hotel) => hotel.id === selectedId);
    if (chosen) map.panInside([chosen.latitude, chosen.longitude], { paddingTopLeft: [48, 100], paddingBottomRight: [72, 290] });
  }, [ready, hotels, selectedId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const zoomIn = () => map.zoomIn();
    const zoomOut = () => map.zoomOut();
    window.addEventListener('luv-map-zoom-in', zoomIn);
    window.addEventListener('luv-map-zoom-out', zoomOut);
    return () => {
      window.removeEventListener('luv-map-zoom-in', zoomIn);
      window.removeEventListener('luv-map-zoom-out', zoomOut);
    };
  }, [ready]);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!ready || !L || !map) return;
    overlayRef.current?.remove();
    overlayRef.current = null;
    if (!userLocation) return;
    const group = L.layerGroup().addTo(map);
    overlayRef.current = group;
    if (focusUser) {
      const accuracy = userAccuracy && userAccuracy > 0 ? userAccuracy : null;
      map.flyTo(userLocation, accuracy === null ? 15 : accuracy <= 50 ? 17 : accuracy <= 150 ? 16 : 15, { duration: 0.7 });
      if (accuracy !== null) L.circle(userLocation, { radius: accuracy, color: '#3158D8', weight: 1.5, opacity: 0.8, fillColor: '#4F72E8', fillOpacity: 0.14 }).addTo(group);
    }
    L.circleMarker(userLocation, { radius: 8, color: '#ffffff', weight: 3, fillColor: '#7049D8', fillOpacity: 1 })
      .addTo(group).bindTooltip('Está aqui', { permanent: true, direction: 'bottom', offset: [0, 8], className: 'price-user-label' });
  }, [ready, userLocation, userAccuracy, focusUser]);

  return <div ref={containerRef} className={'price-map ' + className} role='region' aria-label='Mapa interactivo dos hotéis' />;
}

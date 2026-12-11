import { useEffect, useRef, useState } from 'react';
import { formatMZNCompact } from '@/lib/format';
import type { HotelView } from '@/lib/hotel-utils';

type Props = {
  hotels: HotelView[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  userLocation: [number, number] | null;
  userAccuracy?: number | null;
  focusUser?: boolean;
  route: [number, number][] | null;
  className?: string;
};

function validHotel(hotel: HotelView): hotel is HotelView & { latitude: number; longitude: number } {
  return hotel.latitude != null && hotel.longitude != null &&
    Number.isFinite(hotel.latitude) && Number.isFinite(hotel.longitude) &&
    hotel.latitude >= -90 && hotel.latitude <= 90 &&
    hotel.longitude >= -180 && hotel.longitude <= 180;
}

/** Leaflet com base cartográfica clara, etiquetas de preço e agrupamento por proximidade. */
export function PriceMap({ hotels, selectedId, onSelect, userLocation, userAccuracy = null, focusUser = false, route, className = '' }: Props) {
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
      L.control.zoom({ position: 'bottomright' }).addTo(map);
      L.control.scale({ position: 'bottomleft', metric: true, imperial: false, maxWidth: 120 }).addTo(map);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        subdomains: 'abcd',
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
        maxZoom: 20,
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

  // Reagrupa marcadores em cada nível de zoom: etiquetas próximas transformam-se num cluster.
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = markersRef.current;
    if (!ready || !L || !map || !layer) return;

    const renderMarkers = () => {
      layer.clearLayers();
      const remaining = hotels.filter(validHotel).map((hotel) => ({ hotel, point: map.project([hotel.latitude, hotel.longitude], map.getZoom()) }));
      const groups: Array<typeof remaining> = [];
      while (remaining.length) {
        const first = remaining.shift();
        if (!first) continue;
        const group = [first];
        for (let i = remaining.length - 1; i >= 0; i--) {
          const candidate = remaining[i];
          if (candidate && first.point.distanceTo(candidate.point) < 58) group.push(...remaining.splice(i, 1));
        }
        groups.push(group);
      }

      groups.forEach((group) => {
        const firstItem = group[0];
        if (!firstItem) return;
        if (group.length > 1) {
          const lat = group.reduce((sum, item) => sum + item.hotel.latitude, 0) / group.length;
          const lng = group.reduce((sum, item) => sum + item.hotel.longitude, 0) / group.length;
          const icon = L.divIcon({
            className: 'hotel-cluster-wrapper',
            html: '<span class="hotel-cluster">' + group.length + '</span>',
            iconSize: [42, 42],
            iconAnchor: [21, 21],
          });
          L.marker([lat, lng], { icon, keyboard: true, title: group.length + ' hotéis próximos' })
            .on('click', () => {
              const bounds = L.latLngBounds(group.map((item) => [item.hotel.latitude, item.hotel.longitude] as [number, number]));
              if (bounds.getNorthEast().equals(bounds.getSouthWest())) map.setView([lat, lng], Math.min(map.getZoom() + 2, 18));
              else map.fitBounds(bounds, { padding: [48, 48], maxZoom: Math.min(map.getZoom() + 3, 17) });
            })
            .addTo(layer);
          return;
        }

        const hotel = firstItem.hotel;
        const selected = hotel.id === selectedId;
        const icon = L.divIcon({
          className: 'price-pin-wrapper',
          html: '<span class="price-pin' + (selected ? ' is-selected' : '') + '">' + formatMZNCompact(hotel.minPrice) + '</span>',
          iconSize: [76, 32],
          iconAnchor: [38, 16],
        });
        L.marker([hotel.latitude, hotel.longitude], { icon, zIndexOffset: selected ? 1000 : 0, title: hotel.name })
          .on('click', () => onSelectRef.current(hotel.id))
          .addTo(layer);
      });
    };

    renderMarkers();
    map.on('zoomend moveend', renderMarkers);
    const key = hotels.filter(validHotel).map((hotel) => hotel.id + ':' + hotel.latitude + ':' + hotel.longitude).join(',');
    if (fittedRef.current !== key) {
      fittedRef.current = key;
      const points = hotels.filter(validHotel).map((hotel) => [hotel.latitude, hotel.longitude] as [number, number]);
      if (points.length === 1) map.setView(points[0], 13);
      else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 13 });
      else map.setView([-18.7, 35.5], 5);
    }
    return () => { map.off('zoomend moveend', renderMarkers); };
  }, [ready, hotels, selectedId]);

  // A posição é mostrada sempre; só desloca o enquadramento quando a pessoa pede "Perto de mim".
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!ready || !L || !map) return;
    if (overlayRef.current) {
      overlayRef.current.remove();
      overlayRef.current = null;
    }
    if (!userLocation && !route) return;
    const group = L.layerGroup().addTo(map);
    overlayRef.current = group;
    if (route && route.length > 1) {
      const line = L.polyline(route, { color: '#3158D8', weight: 5, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }).addTo(group);
      map.fitBounds(line.getBounds(), { padding: [48, 48] });
    } else if (userLocation && focusUser) {
      const accuracy = userAccuracy && userAccuracy > 0 ? userAccuracy : null;
      const zoom = accuracy === null ? 15 : accuracy <= 50 ? 17 : accuracy <= 150 ? 16 : 15;
      map.flyTo(userLocation, zoom, { duration: 0.7 });
      if (accuracy !== null) {
        L.circle(userLocation, { radius: accuracy, color: '#3158D8', weight: 1.5, opacity: 0.8, fillColor: '#4F72E8', fillOpacity: 0.14 }).addTo(group);
      }
    }
    if (userLocation) {
      L.circleMarker(userLocation, { radius: 8, color: '#ffffff', weight: 3, fillColor: '#7049D8', fillOpacity: 1 })
        .addTo(group)
        .bindTooltip('A sua localização', { permanent: true, direction: 'bottom', offset: [0, 8], className: 'price-user-label' });
    }
  }, [ready, userLocation, userAccuracy, focusUser, route]);

  return <div ref={containerRef} className={'price-map ' + className} role='region' aria-label='Mapa dos hotéis' />;
}

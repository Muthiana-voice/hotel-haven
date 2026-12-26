type Target = { name: string; city?: string | null; province?: string | null; address?: string | null; latitude: number | null; longitude: number | null };

/** Ligação de direcções do Google Maps (não precisa de chave de API). */
export function directionsUrl(h: Target): string {
  // Sem morada, as coordenadas são apenas aproximadas: o Google Maps procura o hotel pelo nome.
  const destination = h.address && h.latitude != null && h.longitude != null
    ? `${h.latitude},${h.longitude}`
    : [h.name, h.address, h.city || h.province, 'Moçambique'].filter(Boolean).join(', ');
  return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(destination);
}

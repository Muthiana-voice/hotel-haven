type Target = { name: string; city?: string | null; province?: string | null; address?: string | null; latitude: number | null; longitude: number | null };

/** Ligação de direcções do Google Maps (não precisa de chave de API). */
export function directionsUrl(h: Target): string {
  // Mais de 4 casas decimais: ponto definido pelo hotel (GPS, mapa ou Google Maps). O resto é aproximado,
  // e nesse caso o Google Maps procura o hotel pelo nome.
  const decimals = (n: number) => String(n).split('.')[1]?.length ?? 0;
  const destination = h.latitude != null && h.longitude != null && Math.max(decimals(h.latitude), decimals(h.longitude)) > 4
    ? `${h.latitude},${h.longitude}`
    : [h.name, h.address, h.city || h.province, 'Moçambique'].filter(Boolean).join(', ');
  return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(destination);
}

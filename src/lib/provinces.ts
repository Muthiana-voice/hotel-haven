export const MOZAMBIQUE_PROVINCES = [
  'Maputo Cidade',
  'Maputo Província',
  'Gaza',
  'Inhambane',
  'Sofala',
  'Manica',
  'Tete',
  'Zambézia',
  'Nampula',
  'Cabo Delgado',
  'Niassa',
] as const;

const PROVINCIAL_CAPITALS: Record<(typeof MOZAMBIQUE_PROVINCES)[number], [number, number]> = {
  'Maputo Cidade': [-25.9692, 32.5732],
  'Maputo Província': [-25.9622, 32.4589],
  Gaza: [-25.0519, 33.6442],
  Inhambane: [-23.865, 35.3833],
  Sofala: [-19.8436, 34.8389],
  Manica: [-19.1164, 33.4833],
  Tete: [-16.1564, 33.5867],
  Zambézia: [-17.8786, 36.8883],
  Nampula: [-15.1165, 39.2666],
  'Cabo Delgado': [-12.974, 40.5178],
  Niassa: [-13.3128, 35.2406],
};

function haversineKm(a: [number, number], b: [number, number]): number {
  const radians = Math.PI / 180;
  const dLat = (b[0] - a[0]) * radians;
  const dLng = (b[1] - a[1]) * radians;
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(a[0] * radians) * Math.cos(b[0] * radians) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** Devolve a província cuja capital fica mais próxima da posição do browser. */
export function nearestProvince(position: [number, number]): (typeof MOZAMBIQUE_PROVINCES)[number] {
  return MOZAMBIQUE_PROVINCES.reduce((nearest, province) =>
    haversineKm(position, PROVINCIAL_CAPITALS[province]) <
    haversineKm(position, PROVINCIAL_CAPITALS[nearest]) ? province : nearest,
  MOZAMBIQUE_PROVINCES[0]);
}

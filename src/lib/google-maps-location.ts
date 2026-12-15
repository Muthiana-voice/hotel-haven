// Lê as coordenadas de um código "Incorporar um mapa" (iframe) ou de um link do Google Maps.
// Por segurança, o texto colado NUNCA é guardado nem mostrado como HTML: só se extraem dois números
// (latitude e longitude), depois de confirmar que o endereço é mesmo do Google Maps.

export type GoogleLocation = { lat: number; lng: number; inMozambique: boolean };
export type GoogleLocationFailure = 'vazio' | 'curto' | 'dominio' | 'sem-coordenadas';
export type GoogleLocationResult = { ok: true; location: GoogleLocation } | { ok: false; reason: GoogleLocationFailure };

const MOZAMBIQUE = { minLat: -27.2, maxLat: -10.2, minLng: 30.1, maxLng: 41 };
const GOOGLE_HOST = /^(?:www\.|maps\.)?google\.(?:com|co\.mz)$/i;
const SHORT_HOST = /^(?:maps\.app\.goo\.gl|goo\.gl)$/i;
const N = '(-?\\d+(?:\\.\\d+)?)';

export const GOOGLE_LOCATION_MESSAGE: Record<GoogleLocationFailure, string> = {
  vazio: 'Cole primeiro o código ou o link do Google Maps.',
  curto: 'Este é um link curto do Google Maps e o site não o consegue ler. Use Partilhar → Incorporar um mapa → Copiar HTML, ou cole o link completo da barra de endereço.',
  dominio: 'Só são aceites códigos e links do Google Maps.',
  'sem-coordenadas': 'Não encontrei coordenadas neste texto. Use Partilhar → Incorporar um mapa → Copiar HTML.',
};

const decodeEntities = (text: string) =>
  text.replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#0*39;/g, "'").replace(/&#x0*3d;/gi, '=');

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function build(lat: number, lng: number): GoogleLocationResult {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) {
    return { ok: false, reason: 'sem-coordenadas' };
  }
  const inMozambique = lat >= MOZAMBIQUE.minLat && lat <= MOZAMBIQUE.maxLat && lng >= MOZAMBIQUE.minLng && lng <= MOZAMBIQUE.maxLng;
  return { ok: true, location: { lat, lng, inMozambique } };
}

export function parseGoogleMapsLocation(input: string): GoogleLocationResult {
  const text = input.trim();
  if (!text) return { ok: false, reason: 'vazio' };

  // Coordenadas simples, como as que o Google Maps copia ao clicar com o botão direito no mapa.
  const plain = text.match(new RegExp('^' + N + '\\s*[,; ]\\s*' + N + '$'));
  if (plain) return build(Number(plain[1]), Number(plain[2]));

  let candidate = text;
  if (/<iframe/i.test(text)) {
    const src = text.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    candidate = decodeEntities(src?.[1] ?? src?.[2] ?? '');
  } else {
    candidate = text.match(/https?:\/\/\S+/i)?.[0] ?? text;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, reason: 'dominio' };
  }
  if (url.protocol !== 'https:') return { ok: false, reason: 'dominio' };
  if (SHORT_HOST.test(url.hostname)) return { ok: false, reason: 'curto' };
  if (!GOOGLE_HOST.test(url.hostname)) return { ok: false, reason: 'dominio' };

  const href = safeDecode(url.href);
  // 1) Marcador exacto do lugar (!3d latitude, !4d longitude).
  const pin = href.match(new RegExp('!3d' + N + '!4d' + N));
  if (pin) return build(Number(pin[1]), Number(pin[2]));
  // 2) Código "Incorporar um mapa" (!2d longitude, !3d latitude).
  const embed = href.match(new RegExp('!2d' + N + '!3d' + N));
  if (embed) return build(Number(embed[2]), Number(embed[1]));
  // 3) Centro do mapa na barra de endereço (@latitude,longitude).
  const center = href.match(new RegExp('@' + N + ',' + N));
  if (center) return build(Number(center[1]), Number(center[2]));
  // 4) Parâmetros q, ll, query, destination ou center.
  const query = href.match(new RegExp('[?&](?:q|ll|query|destination|center)=' + N + ',\\s*' + N));
  if (query) return build(Number(query[1]), Number(query[2]));

  return { ok: false, reason: 'sem-coordenadas' };
}

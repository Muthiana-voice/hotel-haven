export type RouteResult = { points: [number, number][]; distanceKm: number; durationMin: number };
export type CurrentLocation = { position: [number, number]; accuracy: number };

/** Percurso de carro no servidor público OSRM. Os pontos são [latitude, longitude]. */
export async function fetchDrivingRoute(from: [number, number], to: [number, number]): Promise<RouteResult> {
  const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Não foi possível calcular a rota.");
  const json = await res.json();
  const r = json.routes?.[0];
  if (!r) throw new Error("Nenhuma rota encontrada até este hotel.");
  return {
    points: (r.geometry.coordinates as [number, number][]).map(([lng, lat]) => [lat, lng]),
    distanceKm: r.distance / 1000,
    durationMin: r.duration / 60,
  };
}

/**
 * Solicita uma leitura nova ao dispositivo, sem reutilizar uma posição em cache.
 * A precisão é a estimativa horizontal comunicada pelo navegador/GPS, em metros.
 */
export function getCurrentLocation(): Promise<CurrentLocation> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Este navegador não disponibiliza o serviço de localização."));
      return;
    }
    if (typeof window !== "undefined" && !window.isSecureContext) {
      reject(new Error("A localização precisa exige uma ligação segura (HTTPS)."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (result) => {
        const latitude = result.coords.latitude;
        const longitude = result.coords.longitude;
        const accuracy = result.coords.accuracy;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
            latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
          reject(new Error("O dispositivo devolveu coordenadas inválidas. Tente novamente."));
          return;
        }
        resolve({
          position: [latitude, longitude],
          accuracy: Number.isFinite(accuracy) && accuracy > 0 ? accuracy : 0,
        });
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          reject(new Error("A localização está bloqueada. Autorize a localização para este site nas definições do navegador."));
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          reject(new Error("O dispositivo não conseguiu determinar a localização. Active o GPS e tente novamente."));
        } else {
          reject(new Error("A localização demorou demasiado. Tente novamente num local com melhor sinal GPS."));
        }
      },
      { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 },
    );
  });
}

/** Compatibilidade com os ecrãs que só precisam das coordenadas para calcular uma rota. */
export async function getCurrentPosition(): Promise<[number, number]> {
  const location = await getCurrentLocation();
  return location.position;
}

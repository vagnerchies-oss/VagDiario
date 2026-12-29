import { isValidLatLng } from './mapsUrl';

export interface NominatimResult {
  displayName: string;
  latitude: number;
  longitude: number;
}

const REQUEST_TIMEOUT_MS = 10_000;

export async function searchPlaceCoordinates(query: string): Promise<NominatimResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(trimmed)}`;
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error('Falha ao buscar localização no OpenStreetMap.');
    }

    const items: unknown = await response.json();
    if (!Array.isArray(items)) {
      return [];
    }

    const results: NominatimResult[] = [];
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (typeof rec.display_name !== 'string') continue;
      const latitude = Number.parseFloat(String(rec.lat));
      const longitude = Number.parseFloat(String(rec.lon));
      if (!isValidLatLng(latitude, longitude)) continue;
      results.push({
        displayName: rec.display_name,
        latitude,
        longitude,
      });
    }
    return results;
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

export async function getCurrentGpsCoordinates(): Promise<{
  latitude: number;
  longitude: number;
}> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('GPS não disponível neste dispositivo.');
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
        });
      },
      (err) => {
        if (err.code === 1) {
          reject(new Error('Permissão de localização (GPS) negada no aparelho.'));
        } else {
          reject(new Error('Não foi possível obter o sinal de GPS no momento.'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10_000,
        maximumAge: 60_000,
      },
    );
  });
}

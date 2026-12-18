export interface NominatimResult {
  displayName: string;
  latitude: number;
  longitude: number;
}

export async function searchPlaceCoordinates(query: string): Promise<NominatimResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(trimmed)}`;
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error('Falha ao buscar localização no OpenStreetMap.');
  }

  const items = (await response.json()) as Array<{
    display_name: string;
    lat: string;
    lon: string;
  }>;

  return items.map((item) => ({
    displayName: item.display_name,
    latitude: Number.parseFloat(item.lat),
    longitude: Number.parseFloat(item.lon),
  }));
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

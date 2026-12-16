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

export interface Coordinates {
  latitude: number;
  longitude: number;
}

/**
 * Extracts latitude and longitude from common Google Maps URLs,
 * such as:
 * - https://www.google.com/maps/@-23.55052,-46.633308,15z
 * - https://www.google.com/maps/place/.../@-22.909938,-47.062633,17z
 * - https://maps.google.com/?q=-23.5505,-46.6333
 * - https://www.google.com/maps/search/?api=1&query=-23.5505,-46.6333
 * - !3d-23.5505!4d-46.6333
 */
export function extractCoordsFromGoogleMapsUrl(url: string): Coordinates | null {
  const trimmed = url.trim();
  if (!trimmed) return null;

  const patterns = [
    /@(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/,
    /[?&](?:q|query|ll)=(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/,
    /!3d(-?\d{1,3}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/,
  ];

  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (match) {
      const latitude = Number.parseFloat(match[1]);
      const longitude = Number.parseFloat(match[2]);
      if (isValidLatLng(latitude, longitude)) {
        return { latitude, longitude };
      }
    }
  }

  return null;
}

export function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function buildGoogleMapsLink(lat: number, lng: number): string {
  if (!isValidLatLng(lat, lng)) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(String(lat))},${encodeURIComponent(String(lng))}`;
}

export function sanitizeHttpUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

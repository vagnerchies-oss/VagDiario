import { describe, expect, it } from 'vitest';
import { extractCoordsFromGoogleMapsUrl, sanitizeHttpUrl } from '../mapsUrl';

describe('mapsUrl', () => {
  it('extracts coordinates from @lat,lng format', () => {
    const coords = extractCoordsFromGoogleMapsUrl(
      'https://www.google.com/maps/place/Outback/@-22.909938,-47.062633,17z',
    );
    expect(coords).toEqual({ latitude: -22.909938, longitude: -47.062633 });
  });

  it('extracts coordinates from query parameter format', () => {
    const coords = extractCoordsFromGoogleMapsUrl(
      'https://maps.google.com/?q=-23.5505,-46.6333',
    );
    expect(coords).toEqual({ latitude: -23.5505, longitude: -46.6333 });
  });

  it('returns null for URLs without coordinates', () => {
    expect(extractCoordsFromGoogleMapsUrl('https://maps.app.goo.gl/xyz123')).toBeNull();
  });

  it('allows only http and https URLs in sanitizeHttpUrl', () => {
    expect(sanitizeHttpUrl('https://maps.google.com/?q=1,2')).toBe('https://maps.google.com/?q=1,2');
    expect(sanitizeHttpUrl('javascript:alert(1)')).toBeUndefined();
    expect(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>')).toBeUndefined();
  });
});

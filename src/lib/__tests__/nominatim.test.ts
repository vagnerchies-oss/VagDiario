import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCurrentGpsCoordinates } from '../nominatim';

describe('getCurrentGpsCoordinates', () => {
  const originalGeolocation = navigator.geolocation;

  afterEach(() => {
    Object.defineProperty(navigator, 'geolocation', {
      value: originalGeolocation,
      configurable: true,
    });
  });

  it('returns rounded GPS coordinates when geolocation succeeds', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition: vi.fn((success: PositionCallback) =>
          success({
            coords: {
              latitude: -29.16801234,
              longitude: -51.17945678,
            },
          } as GeolocationPosition),
        ),
      },
      configurable: true,
    });

    const coords = await getCurrentGpsCoordinates();
    expect(coords).toEqual({
      latitude: -29.168012,
      longitude: -51.179457,
    });
  });

  it('throws clear error when permission is denied', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition: vi.fn((_success: PositionCallback, error: PositionErrorCallback) =>
          error({ code: 1 } as GeolocationPositionError),
        ),
      },
      configurable: true,
    });

    await expect(getCurrentGpsCoordinates()).rejects.toThrow(
      'Permissão de localização (GPS) negada no aparelho.',
    );
  });
});

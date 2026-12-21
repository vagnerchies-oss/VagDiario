import { describe, expect, it } from 'vitest';
import type { Place, VaultData } from '../../types/diary';
import { buildPlaceVisitSummaries } from '../exporters';
import { bumpPlacesLastUsed, findPlaceIdByTag } from '../placeUsage';

function makePlace(id: string, name: string, createdAt: string, lastUsedAt?: string): Place {
  return {
    id,
    name,
    type: 'restaurant',
    createdAt,
    updatedAt: createdAt,
    lastUsedAt,
  };
}

describe('placeUsage & sorting', () => {
  it('orders places from most recently used to oldest in summaries', () => {
    const vault: VaultData = {
      version: 1,
      updatedAt: '2026-12-21T12:00:00Z',
      places: {
        p1: makePlace('p1', 'Parque', '2026-12-01T10:00:00Z', '2026-12-10T10:00:00Z'),
        p2: makePlace('p2', 'CTG Trilha Serrana', '2026-12-02T10:00:00Z', '2026-12-21T09:00:00Z'),
        p3: makePlace('p3', 'Academia', '2026-12-05T10:00:00Z'),
      },
      days: {},
    };

    const summaries = buildPlaceVisitSummaries(vault);
    expect(summaries.map((s) => s.place.id)).toEqual(['p2', 'p1', 'p3']);
  });

  it('updates place order when a tag is used again', () => {
    const initialPlaces: Record<string, Place> = {
      p1: makePlace('p1', 'Parque', '2026-12-01T10:00:00Z', '2026-12-10T10:00:00Z'),
      p2: makePlace('p2', 'CTG Trilha Serrana', '2026-12-02T10:00:00Z', '2026-12-21T09:00:00Z'),
    };

    const matchedId = findPlaceIdByTag(initialPlaces, '@Parque');
    expect(matchedId).toBe('p1');

    const updatedPlaces = bumpPlacesLastUsed(
      initialPlaces,
      matchedId ? [matchedId] : [],
      '2026-12-21T12:30:00Z',
    );

    const summaries = buildPlaceVisitSummaries({
      version: 1,
      updatedAt: '2026-12-21T12:30:00Z',
      places: updatedPlaces,
      days: {},
    });

    expect(summaries.map((s) => s.place.id)).toEqual(['p1', 'p2']);
  });
});
